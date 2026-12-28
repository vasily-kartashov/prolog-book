// Web worker around one Scryer Prolog machine. The protocol is in ../README.md.
import init, {MachineBuilder} from './pkg/scryer_prolog.js';

let machine, query, id, dead;
let out = '', panic = '';

const quote = s => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r\n?/g, '\n')
  .replace(/\n/g, '\\n').replace(/\t/g, '\\t') + "'";
const reply = message => postMessage({id, ...message});

function output(text, kind) {
  if (kind === 'panic') { panic = text; return; }
  if (kind === 'warn' && out && !out.endsWith('\n')) out += '\n';
  out += text;
}

function close() {
  const q = query;
  query = undefined;
  if (q) q.drop();
}

const WARNING = /% Warning: (.*)/g;
const warnings = text => [...new Set(Array.from(text.matchAll(WARNING), m => m[1]))].map(text => {
  const line = /\bat line (\d+)/.exec(text);
  return {text, line: line ? +line[1] : null};
});

// Text between \x01kind| and \x02 is written by the driver in toplevel.pl.
const MARK = /\x01(\w+)(!?)\|([\s\S]*?)\x02/;

const HALTED = 'the query ended without an answer, probably by halt/0';

function answer() {
  query.next();
  const m = MARK.exec(out);
  if (!m) throw new Error(HALTED);
  const last = m[1] === 'final';
  const before = out.slice(0, m.index);
  out = out.slice(m.index + m[0].length);
  if (last) close();
  reply({type: 'answer', text: m[3].trim(), last, out: before, exception: m[2] === '!'});
}

// The parser counts the line that ends the clause, the lexer does not.
function syntaxLine(error) {
  const m = /^error\(syntax_error\((\w+)\),.*:(\d+)\)\.$/s.exec(error);
  return m ? +m[2] + (m[1] === 'incomplete_reduction' ? 0 : 1) : 0;
}

const handlers = {
  async boot(m) {
    const t0 = performance.now();
    await init({module_or_path: m.wasm});
    const t1 = performance.now();
    const builder = new MachineBuilder();
    builder.withOutput(output);
    machine = builder.build();
    reply({type: 'booted', compile: t1 - t0, machine: performance.now() - t1});
  },
  load(m) {
    const t = performance.now();
    close();
    out = '';
    // Without a final newline, errors at the end get the line before.
    machine.setCellSource(m.text.replace(/^\uFEFF/, '').replace(/\n?$/, '\n'));
    query = machine.runQuery(`'$toplevel':'$load'(${quote(m.path)}).`);
    query.next();
    close();
    let error = null;
    const text = out.replace(MARK, (_, kind, bang, e) => { error = e.trim(); return e; });
    out = '';
    const line = error === null ? null : Math.max(machine.clauseLine(), syntaxLine(error));
    reply({type: 'loaded', out: text, ok: error === null, error, line, warnings: warnings(text),
      ms: performance.now() - t});
  },
  ask(m) {
    close();
    out = '';
    query = machine.runQuery(`'$toplevel':'$ask'(${quote(m.text)}).`);
    answer();
  },
  next() {
    if (query) answer();
    else reply({type: 'error', error: 'no open query'});
  },
};

function reason(e) {
  if (e.message === HALTED) return 'halt';
  if (e instanceof RangeError || /call stack|recursion|out of bounds/i.test(e.message)
    || /growing the stack/.test(panic)) return 'stack';
  return panic || !(e instanceof WebAssembly.RuntimeError) ? 'engine' : 'memory';
}

onmessage = async ({data}) => {
  id = data.id;
  if (!dead) {
    try {
      const handler = Object.hasOwn(handlers, data.type) && handlers[data.type];
      if (!handler) reply({type: 'error', error: 'unknown message type'});
      else if (!machine && data.type !== 'boot') reply({type: 'error', error: 'not booted'});
      else await handler(data);
      return;
    } catch (e) {
      // The machine may be damaged after any escape from WebAssembly.
      dead = {type: 'crash', restart: true, reason: reason(e), error: String(e), detail: panic, out};
      query = undefined;
    }
  }
  reply(dead);
};
