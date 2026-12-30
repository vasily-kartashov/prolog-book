// One Prolog engine for the page. Every question reloads the program text if it was edited.
(() => {
const url = URL.createObjectURL(new Blob([ENGINE.worker], {type: 'text/javascript'}));
const wasm = WebAssembly.compile(Uint8Array.from(atob(ENGINE.wasm), c => c.charCodeAt(0)));
let worker, seq = 0, waiting = new Map(), loaded = null, active = null, tooled = false;
function call(msg) {
  return new Promise(done => { const id = ++seq; waiting.set(id, done); worker.postMessage({...msg, id}); });
}
async function start() {
  if (worker) return;
  worker = new Worker(url); loaded = null; tooled = false;
  worker.onmessage = e => { const f = waiting.get(e.data.id); waiting.delete(e.data.id);
    // Memory can also run out as a Prolog error; the reader sees one message for both.
    f?.(e.data.type === 'answer' && /resource_error\(memory/.test(e.data.text) ? {type: 'crash', reason: 'memory'} : e.data); };
  await call({type: 'boot', wasm: await wasm});
}
function stop() {
  worker?.terminate(); worker = null;
  for (const f of waiting.values()) f({type: 'stopped'});
  waiting.clear();
}
let queue = Promise.resolve();
const serial = f => (queue = queue.then(f, f));
// A program may build on others on the page: data-uses lists their ids.
const programs = new Map();
function sourceOf(ids) {
  const seen = new Set(), parts = [];
  (function add(list) { for (const id of list) if (!seen.has(id)) { seen.add(id); const p = programs.get(id); add(p.uses); parts.push(p); } })(ids);
  return parts;
}
const usesOf = e => (e.dataset.uses || '').split(' ').filter(Boolean);
const joined = parts => parts.map(p => p.area.value.trimEnd()).join('\n') + '\n';
// The engine reports a variable used once; the reader sees it under the program that has it.
function warn(parts, out) {
  const names = new Map(parts.map(p => [p, new Set()]));
  for (const m of out.matchAll(/[Ss]ingleton variables? ([^\n]*?) at line (\d+)/g)) {
    let line = +m[2];
    for (const p of parts) {
      const n = p.area.value.trimEnd().split('\n').length;
      if (line <= n) { m[1].split(/,\s*/).forEach(x => names.get(p).add(x)); break; }
      line -= n;
    }
  }
  for (const [p, set] of names) {
    const all = [...set];
    p.warn.textContent = !all.length ? '' : `Внимание: ${all.length > 1 ? all.slice(0, -1).join(', ') + ' и ' + all.at(-1) + ' встречаются' : all[0] + ' встречается'} в записи только один раз. Нет ли здесь описки?`;
  }
}
// Reading the libraries takes seconds on a slow machine; asked() says that the question itself has begun.
let reading = false, patience = 10;   // seconds a check may take: more where the libraries were slow to read
async function ask(text, parts, asked) {
  const src = joined(parts);
  if (loaded !== src && loaded !== null) stop();   // a changed program gets a fresh engine
  await start();
  if (loaded !== src) {
    reading = true; const began = Date.now();
    const r = await call({type: 'load', path: 'page.pl', text: src}); reading = false;
    if (r.type !== 'loaded') return r;
    patience = Math.min(40, Math.max(10, Math.round((Date.now() - began) / 250)));
    warn(parts, r.out);
    if (!r.ok) return {type: 'program-error', text: r.error};
    loaded = src;
  }
  asked?.();
  return call({type: 'ask', text});
}
// The search log and the matching steps: see tools.js.
async function askTools(goal) {
  await start();
  if (!tooled) { const r = await call({type: 'load', path: 'tools.pl', text: TOOLS}); if (!r.ok) return r; tooled = true; }
  return call({type: 'ask', text: goal});
}
const quoted = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, ' ') + '"';
const spaced = s => s.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/).map((x, i) => i % 2 ? x : x.replace(/,(?=\S)/g, ', ').replace(/;(?=\S)/g, ' ; ').replace(/([\w)\]])=(?=[\w(\["'])/g, '$1 = ').replace(/ & /g, ', ')).join('');
const clean = s => s.trim().replace(/\.$/, '');
function explain(t, running) {
  let m;
  if (m = t.match(/existence_error\(procedure,\(?(.*?)\)?\/(\d+)\)/)) return `Отношение ${m[1]} с числом мест ${m[2]} в программе не встречается. Проверьте, нет ли опечатки и столько ли в скобках мест.`;
  if (m = t.match(/permission_error\(modify,static_procedure,\(?(.*?)\)?\/(\d+)\)/)) return running ? `Менять ${m[1]} с числом мест ${m[2]} во время работы не разрешено. Если это ваше отношение, предупредите о нём в программе строкой :- dynamic(${m[1]}/${m[2]}).` : `Имя ${m[1]} с числом мест ${m[2]} в Прологе уже занято. Назовите своё отношение иначе.`;
  if (/syntax_error/.test(t)) return 'Пролог-машина не смогла прочитать запись. Проверьте скобки, запятые и точку в конце.';
  return '';
}
// After a crash the engine is started again; the reader learns why it gave up.
const broken = r => r.reason === 'stack' || r.reason === 'memory'
  ? 'У Пролог-машины кончилась память: поиск зашёл слишком далеко и, скорее всего, не кончится никогда. Пролог-машина перезапущена, ваши программы на месте.'
  : r.reason === 'halt' ? 'Программа завершила работу. Пролог-машина перезапущена.' : 'Произошла ошибка. Пролог-машина перезапущена. Попробуйте ещё раз.';
const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

function queryCell(initial, parts, {check} = {}) {
  const cell = el('div', 'cell query-cell'), row = el('div', 'ask'), area = el('textarea'), bar = el('div', 'bar');
  const go = el('button', 'main', 'Спросить'), more = el('button', '', 'Ещё'), halt = el('button', '', 'Стоп');
  const out = el('pre', 'out'), say = el('p', 'say');
  area.rows = 1; area.value = initial; area.spellcheck = false; area.autocapitalize = 'off'; area.setAttribute('aria-label', 'Запрос');
  if (!initial) area.placeholder = 'ваш вопрос';
  out.setAttribute('aria-live', 'polite'); say.setAttribute('role', 'status');
  more.hidden = halt.hidden = true;
  row.append(area); bar.append(go, more, halt); cell.append(row, bar, out, say);
  area.addEventListener('input', () => grow(area)); requestAnimationFrame(() => grow(area));
  area.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go.click(); } });
  let n = 0;
  async function waitFor(p) {
    go.disabled = more.disabled = true;
    const began = Date.now(), notes = ['Пролог-машина читает программу и библиотеки.', 'Пролог-машина всё ещё ищет.'];
    const slow = setInterval(() => {
      const past = Date.now() - began, search = !reading || past > 20000;
      if (past > 1200) { halt.hidden = !search; say.className = 'say'; say.textContent = notes[+search]; }
    }, 300);
    const r = await p; clearInterval(slow);
    go.disabled = more.disabled = false; halt.hidden = true; if (notes.includes(say.textContent)) say.textContent = '';
    return r;
  }
  function show(r) {
    if (r.type !== 'answer') {
      more.hidden = true; say.className = 'say bad';
      if (r.type === 'stopped') { say.textContent = 'Остановлено. Можно спросить что-нибудь другое.'; return; }
      if (r.type === 'program-error') { out.textContent = r.text; say.textContent = 'Ошибка в самой программе, до запроса дело не дошло. ' + explain(r.text); return; }
      stop(); say.textContent = broken(r); return;
    }
    // What the program printed stands on its own lines before the answer.
    const printed = (r.out || '').replace(/\n$/, '');
    out.textContent += (n ? '\n' : '') + (printed ? printed + '\n' : '') + (n ? ';  ' : '   ') + clean(r.text) + (r.last ? '.' : ''); n++;
    more.hidden = r.last;
    const hint = explain(r.text, true); if (hint) { say.className = 'say bad'; say.textContent = hint; }
  }
  async function run() {
    const q = area.value.trim().replace(/^\?-\s*/, '');
    out.textContent = ''; say.textContent = ''; more.hidden = true; n = 0;
    if (active && active !== cell) active.dispatchEvent(new Event('retire'));
    active = cell;
    if (!q) { say.className = 'say bad'; say.textContent = 'Сначала напишите вопрос.'; return; }
    if (!q.endsWith('.')) { say.className = 'say bad'; say.textContent = 'В конце вопроса не хватает точки.'; return; }
    const r = await waitFor(serial(() => ask(q, parts()))); show(r);
    if (check && r.type === 'answer') {
      const all = [clean(r.text)]; let last = r.last;
      while (!last && all.length < 30) { const x = await waitFor(serial(() => call({type: 'next'}))); show(x); if (x.type !== 'answer') return; all.push(clean(x.text)); last = x.last; }
      if (!last) {
        say.className = 'say bad'; say.textContent = 'Уже тридцать ответов. Проверьте, все ли условия вы указали.';
        return;
      }
      await waitFor(check(q, all, say, parts()));
    }
  }
  go.onclick = run;
  more.onclick = async () => show(await waitFor(serial(() => call({type: 'next'}))));
  halt.onclick = stop;
  cell.addEventListener('retire', () => { more.hidden = true; });
  cell.run = run; return cell;
}
// An answer is compared by its values only: the reader may name variables freely.
const values = a => a.split(/,\s*(?=[\p{Lu}_][\p{L}\p{M}\p{N}_]* = )/u).map(x => x.split(' = ')[1]).sort().join(' ');
// Re-run on independent facts without changing the reader's editors or visible answer.
// Compare sets, allowing different variable names and a different order of goals.
async function challenge({facts, shape, solution}, goal, parts) {
  const retry = 'Не удалось закончить проверку. Попробуйте ещё раз.';
  if (shape === 'equality') {
    // Check the two terms before executing the equality. Each blank must stay
    // a distinct variable. Either side of the equality may be written first.
    const blanks = solution.match(/\b[A-Z]\w*/g);
    const [left, right] = solution.slice(0, -1).replace(/\b[A-Z]\w*/g, '_').split(' = ');
    const pattern = `((${goal}) = (${left} = ${right}) ; (${goal}) = (${right} = ${left}))`;
    const test = `once((${pattern}, term_variables((${goal}), [${blanks.map(() => '_')}]))).`;
    const r = await ask(test, parts);
    if (r.type !== 'answer') return retry;
    return clean(r.text) === 'false' || /error\(/.test(r.text)
      ? 'Сверьте обе записи хода с условием. Откуда и куда пошла ладья?' : '';
  }
  if (facts) {
    for (const fact of facts.match(/[^.]+\./g)) {
      const r = await ask(fact.trim(), parts);
      if (r.type !== 'answer') return retry;
      if (clean(r.text) !== 'true') return 'Проверьте, указали ли вы и комнату Нины, и её ключ.';
    }
  }
  const trial = parts.find(p => p.trial)?.trial;
  if (!trial) return retry;
  const sample = [{area: {value: trial}, warn: {}}];
  const expected = await collect(solution.slice(0, -1), sample);
  if (!expected.all?.length) return retry;
  const actual = await collect(goal, sample);
  const key = rows => JSON.stringify([...new Set(rows.map(values))].sort());
  if (!actual.all || key(actual.all) !== key(expected.all))
    return 'На других данных запрос дал неверный ответ. Оставьте неизвестные значения переменными, чтобы их нашла Пролог-машина.';
  return '';
}
function checker(box) {
  const want = box.dataset.expect.split('|').map(x => x.split(' ').sort().join(' ')).sort();
  return async (q, answers, say, parts) => {
    if (say.textContent) return;
    const fail = t => { say.className = 'say bad'; say.textContent = t; };
    const forbid = box.dataset.forbid;
    if (forbid && new RegExp('\\b' + forbid + '\\b').test(q)) return fail(`Ответ нашёлся, но слово ${forbid} вы подсказали сами. Пусть его найдёт Пролог-машина.`);
    if (!answers.some(a => a.includes(' = '))) return fail(answers[0] === 'true' ? 'Так Пролог-машина только подтверждает то, что вы уже знаете. Поставьте на неизвестное место переменную.' : 'Ничего не нашлось. Попробуйте перечитать вопрос по-русски.');
    const got = [...new Set(answers.filter(a => a.includes(' = ')).map(values))].sort();
    const extra = got.filter(x => !want.includes(x)), miss = want.filter(x => !got.includes(x));
    if (!extra.length && !miss.length) {
      const message = await serial(() => challenge(box.dataset, q.slice(0, -1), parts));
      if (message) return fail(message);
      say.className = 'say good'; say.textContent = 'Верно.';
    }
    else if (extra.length) fail(`Пока не то: среди ответов есть лишний, ${answers.find(a => values(a) === extra[0])}.`);
    else fail(`Не хватает ответов: ${miss.length}. Все ли сведения учтены?`);
  };
}
function programCell(id, original, uses, label, name = '', shown = false) {
  const cell = el('div', 'cell program-cell'), area = el('textarea'), bar = el('div', 'bar'), warn = el('p', 'warn');
  const back = el('button', '', 'Вернуть как было'), about = el('span', '', label); back.hidden = true;
  if (!shown) uses.forEach((u, i) => { const a = el('a', '', `«${programs.get(u).name}»`); a.href = '#' + u; about.append(i ? ', ' : ' Сюда же входит ', a); });
  if (!shown && uses.length) about.append('.');
  area.value = original; area.spellcheck = false; area.autocapitalize = 'off'; area.setAttribute('aria-label', 'Программа, её можно править');
  area.oninput = () => { grow(area); back.hidden = area.value === original; warn.textContent = ''; };
  back.onclick = () => { area.value = original; area.dispatchEvent(new Event('input')); };
  bar.append(about, back); cell.append(area, bar, warn); cell.id = id; programs.set(id, {id, uses, area, warn, name});
  return {cell, bar, area};
}
// The programs an exercise starts from, shown above its editor so that nobody has to scroll back.
// The text follows the program in the chapter. In an editable panel the change goes the other way too.
function given(parts, direct, box, editable) {
  const panel = el('div', 'given'), above = box.previousElementSibling;
  for (const p of parts) {
    const fold = el('details'), text = el(editable ? 'textarea' : 'pre');
    const put = () => { if (!editable) text.textContent = p.area.value.trimEnd(); else if (text.value !== p.area.value) text.value = p.area.value; if (editable) grow(text); };
    if (editable) { text.spellcheck = false; text.autocapitalize = 'off'; text.setAttribute('aria-label', 'Программа, её можно править'); text.oninput = () => { p.area.value = text.value; p.area.dispatchEvent(new Event('input')); }; }
    else text.tabIndex = 0;
    // Counters and other helpers, and a program that stands right above, start folded.
    fold.open = (editable || !panel.querySelector("details[open]")) && direct.includes(p.id) && !/inference_(count|limit)/.test(p.area.value) && !(above && (above === p.area.parentNode || above.contains(p.area)));
    fold.append(el('summary', '', 'Дано: ' + (p.name ? `«${p.name}»` : 'программа')), text); fold.ontoggle = put;
    p.area.addEventListener('input', put); put(); panel.append(fold);
  }
  return panel;
}
// «Проверить» asks the reader's rule several questions and shows the first that goes wrong.
const show = a => a.length ? a.join(' ; ') : 'false';
function ordered(q, answer) {
  const got = new Map(answer.split(/,\s*(?=[A-Z_]\w* = |dif:)/).map(x => x.split(' = ')));
  const names = [...new Set(q.match(/\b[A-Z]\w*/g) || [])];
  return names.length && names.every(n => got.get(n)) && got.size === names.length ? names.map(n => got.get(n)).join(' ') : answer;
}
async function collect(q, parts, asked) {
  const all = []; let r = await ask(q + '.', parts, asked);
  for (;;) {
    if (r.type !== 'answer') return r;
    const t = clean(r.text); if (/error\(/.test(t)) return {type: 'raised', text: t};
    if (t !== 'false') all.push(t);
    if (r.last || all.length >= 40) return {all};
    r = await call({type: 'next'});
  }
}
async function verify(checks, parts, say) {
  const fail = t => { say.className = 'say bad'; say.textContent = t; };
  const added = () => extraFacts ? extraFacts.trim().split('\n').length > 3 ? ' Для этого проверка добавила к программе несколько своих записей.' : ` Проверка добавила к программе: ${extraFacts.trim().replace(/\n/g, ' ')}` : '';
  say.className = 'say'; say.textContent = 'Проверяю…';
  let extraFacts = '';   // a line starting with + adds a fact the reader has not seen
  for (const line of checks) {
    if (line.startsWith('+')) { extraFacts += line.slice(1).trim() + '\n'; continue; }
    const [q, want] = line.split(' => ');
    let late = false, clock; const limit = ms => { clearTimeout(clock); clock = setTimeout(() => { late = true; stop(); }, ms); };
    limit(60000);   // reading the program; the time for the question starts afterwards
    const r = await serial(() => collect(q, extraFacts ? [...parts, {area: {value: extraFacts}, warn: {}}] : parts, () => limit(patience * 1000))); clearTimeout(clock);
    if (late) return fail(`На вопросе «${q}» программа не остановилась за ${patience} ${plural(patience, 'секунду', 'секунды', 'секунд')}.`);
    if (r.type === 'program-error') return fail('Программу не удалось прочитать. ' + (explain(r.text) || r.text));
    if (r.type === 'raised') return fail(`Вопрос «${q}» закончился ошибкой. ` + (explain(r.text, true) || r.text));
    if (!r.all) { stop(); return fail(broken(r)); }
    if (want === 'yes') { if (!r.all.includes('true')) return fail(`На вопрос «${q}» должно быть true, а получилось ${show(r.all)}.` + added()); continue; }
    if (want === 'no') { if (r.all.length) return fail(`На вопрос «${q}» должно быть false, а получилось ${show(r.all)}.` + added()); continue; }
    if (want === 'one' || want === 'many') {
      const n = new Set(r.all).size;
      if (want === 'one' ? n !== 1 : n < 2) return fail(`На вопрос «${q}» ${want === 'one' ? 'должен быть ровно один ответ' : 'должно быть несколько разных ответов'}, а получилось: ${show(r.all)}.` + added());
      continue;
    }
    const need = want.split(' ; ').map(x => x.trim()), got = [...new Set(r.all.map(a => ordered(q, a)))];
    const extra = r.all.find(a => !need.includes(ordered(q, a))), miss = need.filter(x => !got.includes(x));
    if (extra === 'true') return fail(`На вопрос «${q}» ответ пришёл, но пустые места в нём остались пустыми.` + added());
    if (extra) return fail(`На вопрос «${q}» приходит лишний ответ: ${extra}.` + added());
    if (miss.length) return fail(r.all.length ? `На вопрос «${q}» приходят не все ответы, пропало: ${miss.length}.` + added() : `На вопрос «${q}» ответов нет, а они должны быть.` + added());
  }
  say.className = 'say good'; say.textContent = 'Верно.';
}
const plural = (n, one, few, many) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? few : many;
function row(cls, ...cells) { const li = el('li', cls); for (const [c, t] of cells) if (t) li.append(el(c === 'code' ? 'code' : 'span', c === 'code' ? '' : c, t)); return li; }
const kept = s => s ? 'отложено: ' + s.split(' ').map(x => { const [k, n] = x.split(':'); return `шаг ${k} (ещё ${n})`; }).join(', ') : '';
function logRow(f) {
  const t = f.map(spaced), used = {builtin: 'выполнено', either: 'берём одну из половин «или»', called: 'дописываем места в конец цели', inside: 'выполняем цель в скобках', cut: 'выбрасываем закладки', nocut: 'выбрасывать нечего'};
  switch (f[0]) {
    case 'step': return row('', ['no', f[1]], ['code', t[3]], ['how', used[f[4]] || (f[4].includes(' :- ') ? 'по правилу ' : 'подошёл факт ')], ['code', used[f[4]] ? '' : t[4]], ['got', t[5]], ['rest', t[6] && 'осталось: ' + t[6]], ['kept', kept(f[7])]);
    case 'fail': return row('dead', ['no', f[1]], ['code', t[3]], ['how', f[4] ? 'не выполнено' : 'ничего не подходит'], ['kept', kept(f[6])]);
    case 'back': return row('back', ['how', `Возвращаемся к шагу ${f[1]} и забываем всё, что узнали начиная с него.`]);
    case 'answer': return row('answer', ['how', 'Ответ: '], ['code', t[2] || 'true'], ['kept', kept(f[3])]);
    case 'unknown': return row('dead', ['no', f[1]], ['code', t[3]], ['how', 'такого отношения в программе нет']);
    case 'cannot': return row('dead', ['no', f[1]], ['code', t[3]], ['how', 'этого журнал показывать не умеет, задайте вопрос в поле под программой']);
    case 'limit': return row('back', ['how', 'Дальше журнал не ведётся: шагов слишком много.']);
  }
}
function matchRow(f) {
  const t = f.map(spaced), pair = `${t[1]} = ${t[2]}`, rest = ['rest', t[4] && 'осталось: ' + t[4]];
  switch (f[0]) {
    case 'open': return row('', ['code', pair], ['how', 'имена и число мест совпали, сравниваем места по порядку'], rest);
    case 'bind': return row('', ['code', pair], ['how', 'заполняем пустое место'], ['got', t[3]], rest);
    case 'same': return row('', ['code', pair], ['how', 'уже одно и то же'], rest);
    case 'name': return row('dead', ['code', pair], ['how', 'это разное, сделать одинаковым нельзя']);
    case 'arity': return row('dead', ['code', pair], ['how', 'имя одно, но число мест разное, сделать одинаковым нельзя']);
    case 'loop': return row('dead', ['code', pair], ['how', 'пришлось бы вложить запись в саму себя']);
    case 'done': return row('answer', ['how', 'Сошлось. '], ['code', t[1]]);
  }
}
// The same events as a tree: a node is what remains to be reached, a branch is one record that fits.
function logTree(events) {
  const top = el('ul', 'tree'), nodes = new Map([['0', top]]);
  for (const f of events) {
    if (f[0] === 'step') {
      const li = el('li'), sub = el('ul'); li.append(el('span', 'no', f[1]), el('code', '', spaced(f[3])));
      if (f[5]) li.append(el('span', 'got', spaced(f[5]))); li.append(sub); nodes.get(f[2]).append(li); nodes.set(f[8], sub);
    } else if (['fail', 'unknown', 'cannot'].includes(f[0])) { const li = el('li', 'dead'); li.append(el('span', 'no', f[1]), el('code', '', spaced(f[3])), el('span', 'how', f[0] === 'cannot' ? 'этого журнал не умеет' : 'тупик')); nodes.get(f[2]).append(li); }
    else if (f[0] === 'answer') { const li = el('li', 'answer'); li.append(el('span', 'how', 'Ответ: '), el('code', '', spaced(f[2]) || 'true')); nodes.get(f[1]).append(li); }
  }
  return top;
}
function stepsCell(initial, goal, toRow, {tree = false, label}) {
  const cell = el('div', 'cell steps-cell'), ask = el('div', 'ask'), area = el('textarea'), bar = el('div', 'bar'), list = el('ol', 'steps'), view = el('div'), say = el('p', 'say');
  const next = el('button', 'main', 'Шаг'), all = el('button', '', 'До конца'), again = el('button', '', 'Сначала'), turn = el('button', '', 'Деревом');
  if (!tree) { ask.classList.add('plain'); }
  area.rows = 1; area.value = initial; area.spellcheck = false; area.autocapitalize = 'off'; area.setAttribute('aria-label', label);
  say.setAttribute('role', 'status'); turn.hidden = again.hidden = true; ask.append(area); view.append(list); bar.append(next, all, again); if (tree) bar.append(turn); cell.append(ask, bar, view, say);
  let events = null, shown = 0, asTree = false;
  const last = f => ['end', 'done', 'limit', 'unknown', 'cannot', 'name', 'arity', 'loop'].includes(f[0]);
  function draw() {
    const part = events ? events.slice(0, shown) : [];
    if (asTree) view.replaceChildren(logTree(part));
    else { list.replaceChildren(...part.map(toRow).filter(Boolean)); view.replaceChildren(list); }
    const over = events && shown >= events.length; next.disabled = all.disabled = !!over; again.hidden = !shown; turn.hidden = !shown;
    const n = part.filter(f => f[0] === 'step' || f[0] === 'fail').length;
    say.className = 'say'; say.textContent = over && tree && part.at(-1)[0] === 'end' ? `Больше ничего не отложено, поиск окончен. ${n} ${plural(n, 'шаг', 'шага', 'шагов')}.` : '';
  }
  function reset() { events = null; shown = 0; asTree = false; turn.textContent = 'Деревом'; draw(); }
  async function fetchAll() {
    if (events) return true;
    const q = area.value.trim().replace(/^\?-\s*/, ''), bad = t => { say.className = 'say bad'; say.textContent = t; return false; };
    if (!q.endsWith('.')) return bad('В конце не хватает точки.');
    next.disabled = all.disabled = true; if (active) active.dispatchEvent(new Event('retire'));
    let late = false; const clock = setTimeout(() => { late = true; stop(); }, 15000);
    const r = await serial(() => askTools(goal(q))); clearTimeout(clock); next.disabled = all.disabled = false;
    if (late) return bad('Слишком долго, остановлено.');
    if (r.type !== 'answer') { stop(); return bad(broken(r)); }
    if (/error\(/.test(r.text) || clean(r.text) === 'false') return bad(explain(r.text) || 'Эту запись разобрать не удалось. Проверьте скобки, запятые и точку в конце.');
    events = r.out.split('\n').filter(Boolean).map(l => l.split('\t')); return true;
  }
  next.onclick = async () => { if (await fetchAll()) { shown++; if (events[shown]?.[0] === 'end') shown++; draw(); } };
  all.onclick = async () => { if (await fetchAll()) { shown = events.length; draw(); } };
  again.onclick = reset; turn.onclick = () => { asTree = !asTree; turn.textContent = asTree ? 'Журналом' : 'Деревом'; draw(); };
  area.addEventListener('input', () => { grow(area); reset(); }); requestAnimationFrame(() => grow(area));
  cell.reset = reset; return cell;
}
let nearest = null;
for (const e of document.querySelectorAll('pre.program, pre.query, pre.log, pre.match, .exercise')) {
  if (e.matches('pre.program')) {
    nearest = e.id; e.replaceWith(programCell(e.id, e.textContent.trimEnd(), usesOf(e), `Программа${e.getAttribute('name') || e.dataset.name ? ` «${e.getAttribute('name') || e.dataset.name}»` : ''}. Её можно править.`, e.getAttribute('name') || e.dataset.name).cell);
    programs.get(nearest).trial = e.dataset.trial;
  } else if (e.matches('pre.query')) {
    const id = e.getAttribute('for') || e.dataset.for || nearest;
    e.replaceWith(queryCell(e.textContent.match(/\?-\s*([\s\S]*?\.)\s*\n/)[1], () => sourceOf([id])));
  } else if (e.matches('pre.log')) {
    const id = e.getAttribute('for') || e.dataset.for || nearest, cell = stepsCell(e.textContent.trim().replace(/^\?-\s*/, ''), q => `log_show(${quoted(joined(sourceOf([id])))}, ${quoted(q)}, 400).`, logRow, {tree: true, label: 'Запрос для журнала'});
    for (const p of sourceOf([id])) p.area.addEventListener('input', () => cell.reset());
    e.replaceWith(cell);
  } else if (e.matches('pre.match')) {
    e.replaceWith(stepsCell(e.textContent.trim().replace(/^\?-\s*/, ''), q => `match_show(${quoted(q)}).`, matchRow, {label: 'Две записи, соединённые знаком ='}));
  } else if (e.dataset.expect) {
    const id = nearest, own = usesOf(e);
    const ids = own.length ? own : [id];
    e.querySelector('p').after(given(sourceOf(ids), ids, e, true), queryCell('', () => sourceOf(ids), {check: checker(e)}));
  } else {
    const pre = e.querySelector('pre.answer-cell'), id = e.id + '-rule', checks = e.querySelector('.checks').textContent.trim().split('\n');
    const {cell, bar} = programCell(id, pre.textContent.trimEnd() + (pre.textContent.trimEnd().endsWith(':-') ? '\n    ' : ''), usesOf(e), 'Ваша программа.', '', true);
    const go = el('button', 'main', 'Проверить'), say = el('p', 'say'); say.setAttribute('role', 'status'); cell.classList.add('rule-cell');
    go.onclick = async () => { go.disabled = true; if (active) active.dispatchEvent(new Event('retire')); await verify(checks, sourceOf([id]), say); go.disabled = false; };
    cell.querySelector('textarea').addEventListener('input', () => { say.textContent = ''; });
    bar.prepend(go); cell.append(say); pre.replaceWith(cell);
    // given="…" names programs that are only read; ask="no" is for answers found on paper
    const ids = [...usesOf(e), ...(e.dataset.given || '').split(' ').filter(Boolean)];
    if (ids.length) cell.before(given(sourceOf(ids), ids, e));
    if (e.dataset.ask !== 'no') cell.after(queryCell('', () => sourceOf([id])));
  }
}
document.querySelectorAll('.program-cell textarea').forEach(grow);
document.fonts?.ready.then(() => document.querySelectorAll('textarea').forEach(grow));
addEventListener('resize', () => document.querySelectorAll('textarea').forEach(grow));
serial(start);
})();
