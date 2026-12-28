// Cases shared by smoke.mjs (Node) and browser.html. `e` has load(text, path),
// ask(text), next(), all(text, max) and restart(); `check(name, got, want)`.
globalThis.runCases = async (e, check) => {
  const texts = async (q, max) => (await e.all(q, max)).map(r => r.text ?? r.type).join(' ; ');
  const lines = r => r.warnings.map(w => w.line).join();
  let r;

  // 1. Clauses that are not together
  r = await e.load('red(rose).\nblue(sky).\nred(brick).\nblue(sea).\nred(blood).\n');
  check('split static clauses are kept', await texts('red(X).'), 'X = rose ; X = brick ; X = blood');
  check('both predicates', await texts('blue(X).'), 'X = sky ; X = sea');
  check('one warning per predicate', lines(r), '3,4');
  r = await e.load(':- dynamic(red/1).\nred(rose).\nblue(sky).\nred(brick).\n');
  check('split dynamic clauses are kept', await texts('red(X).'), 'X = rose ; X = brick');
  check('reload replaces the old text', await texts('blue(X).'), 'X = sky');
  r = await e.load(':- discontiguous(red/1).\nred(rose).\nblue(sky).\nred(brick).\n');
  check('declared discontiguous: no warning', r.warnings.length + ' ' + await texts('red(X).'), '0 X = rose ; X = brick');
  r = await e.load('t --> "a".\nu.\nt --> "b", t.\n');
  check('split grammar rules', await texts('phrase(t, "bba").', 1), 'true');
  let mixed = '';
  for (let i = 1; i <= 500; i++) mixed += `odd(${2 * i - 1}).\neven(${2 * i}).\n`;
  await e.load(`:- use_module(library(lists)).\n${mixed}`, 'mixed.pl');
  check('many splits', await texts('findall(X, (odd(X) ; even(X)), [_,_,_|Xs]), length(Xs, 997), X = done.', 1),
    'X = done, Xs = [7,9,11,13,15,17,19,21,23,25,27,29,31,33,35,37,39,41,43,...|...]');

  // 2. Warnings and errors
  r = await e.load('u.\n', 'other.pl');
  check('overwriting from another text', r.warnings[0].text,
    'overwriting u/0 at line 1 because it was already defined or imported');
  r = await e.load('% comment\n\nfirst(X,\n      Y) :- second(X).\nsecond(_).\n/* two\n   lines */ third(Z).\n');
  check('singleton lines', lines(r), '3,7');
  check('singleton text', r.warnings[0].text, 'singleton variables Y at line 3 of a.pl');
  r = await e.load('ok.\n\nbad(1, .\n');
  check('syntax error line', [r.ok, r.line, r.error].join(' '),
    'false 3 error(syntax_error(incomplete_reduction),read_term/3:3).');
  r = await e.load('ok.\n\nbad("text).\n');
  check('unclosed string line', r.ok + ' ' + r.line, 'false 3');
  r = await e.load('ok.\nwrite(1).\n\nlater.\n');
  check('other error line', r.ok + ' ' + r.line, 'false 2');
  r = await e.ask('X = "it\'s \\"fine\\"", write(\'a\\nb\').');
  check('quotes and output', JSON.stringify([r.text, r.out]), JSON.stringify(['X = "it\\\'s \\"fine\\""', 'a\nb']));
  r = await e.ask('missing(1).');
  check('exception flag', [r.exception, r.last, r.text].join(' '),
    'true true error(existence_error(procedure,missing/1),missing/1).');

  // 3. Modules
  r = await e.load(':- module(shapes, [area/2, op(700, xfx, ===>)]).\narea(square(A), S) :- times(A, A, S).\n'
    + 'times(A, B, C) :- C is A*B.\n', 'shapes.pl');
  check('module loads', r.ok + ' ' + r.warnings.length, 'true 0');
  check('export is visible', await texts('area(square(3), S).'), 'S = 9');
  check('exported operator', await texts('X = (a ===> b).'), 'X = (a===>b)');
  check('private predicate', (await e.ask('times(1,2,X).')).exception, true);
  await e.load(':- use_module(library(shapes)).\ndouble(X, D) :- area(square(X), S), D is 2*S.\n', 'user.pl');
  check('import into another text', await texts('double(3, D).'), 'D = 18');
  await e.load(':- module(shapes, [area/2]).\narea(square(_), 0).\n', 'shapes.pl');
  check('reloaded module', await texts('area(square(3), S).'), 'S = 0');

  // 4. Life cycle
  await e.load(':- use_module(library(lists)).\nleft(X) :- left(X), true.\nfill(L) :- fill([L,L,L,L|L]).\n');
  check('first answer', (await e.ask('member(X, [1,2,3]).')).last, false);
  r = await e.load('extra.\n', 'extra.pl');
  check('load closes an open query', r.type + ' ' + r.ok, 'loaded true');
  check('next without a query', (await e.next()).type, 'error');
  check('lazy answers', await texts('append(X, Y, [a]).'), 'X = [], Y = "a" ; X = "a", Y = []');
  check('memory exhaustion is an exception', await texts('fill([]).'), 'throw(resource_error(memory)).');
  check('and the engine lives', await texts('extra.'), 'true');
  r = await e.ask('left(1).');
  check('runaway recursion', [r.type, r.restart, r.reason].join(' '), 'crash true stack');
  r = await e.ask('true.');
  check('a dead worker says so', [r.type, r.restart, r.reason].join(' '), 'crash true stack');
  await e.restart();
  r = await e.ask('halt.');
  check('halt', [r.type, r.restart, r.reason].join(' '), 'crash true halt');
  await e.restart();

  // 5. Tabling
  const tabling = `:- use_module(library(tabling)).
:- use_module(library(lists)).
:- dynamic(size/1).
:- table path/2.
path(X, Y) :- path(X, Z), edge(Z, Y).
path(X, Y) :- edge(X, Y).
edge(X, Y) :- size(N), ( X < N -> Y is X + 1 ; Y = 1 ).
:- table fib/2.
fib(0, 0).
fib(1, 1).
fib(N, F) :- N > 1, A is N-1, B is N-2, fib(A, FA), fib(B, FB), F is FA+FB.
count(N, C) :- retractall(size(_)), assertz(size(N)), findall(Y, path(1, Y), Ys), length(Ys, C).
`;
  const fib = n => { let a = 0n, b = 1n; while (n--) [a, b] = [b, a + b]; return a; };
  for (const n of [20, 50, 100, 200, 300]) {
    await e.restart();
    r = await e.load(tabling);
    if (n === 20) check('tabling loads without warnings', r.ok + ' ' + r.warnings.length, 'true 0');
    let t = performance.now();
    check(`cycle of ${n}`, await texts(`count(${n}, C).`), `C = ${n}`, performance.now() - t);
    t = performance.now();
    check(`fib(${n})`, await texts(`fib(${n}, F).`, 1), `F = ${fib(n)}`, performance.now() - t);
  }

  // 6. Tables stay right over many separate queries
  await e.load(':- use_module(library(tabling)).\n:- table same/2.\nsame(X, X).\n');
  let same = '';
  for (let i = 1; i <= 24; i++) same += await texts(`same(${i}, X).`) + '\n';
  check('24 queries to one table', same, Array.from({length: 24}, (_, i) => `X = ${i + 1} ; false\n`).join(''));
};

// Wraps a Worker (or something like one) in promises.
globalThis.makeClient = async (spawn, module) => {
  let worker, n = 0;
  const waiting = new Map();
  const call = m => new Promise(resolve => { waiting.set(++n, resolve); worker.postMessage({...m, id: n}); });
  const e = {
    load: (text, path = 'a.pl') => call({type: 'load', path, text}),
    ask: text => call({type: 'ask', text}),
    next: () => call({type: 'next'}),
    async all(text, max = 20) {
      const answers = [await e.ask(text)];
      while (answers.length < max && answers.at(-1).last === false) answers.push(await e.next());
      return answers;
    },
    async restart() {
      worker?.terminate();
      worker = spawn(m => { waiting.get(m.id)(m); waiting.delete(m.id); });
      return call({type: 'boot', wasm: module});
    },
    stop: () => worker.terminate(),
  };
  await e.restart();
  return e;
};
