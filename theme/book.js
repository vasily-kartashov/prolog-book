// One Prolog engine for the page. Every question reloads the program text if it was edited.
(() => {
const url = URL.createObjectURL(new Blob([ENGINE.worker], {type: 'text/javascript'}));
const wasm = WebAssembly.compile(Uint8Array.from(atob(ENGINE.wasm), c => c.charCodeAt(0)));
let worker, seq = 0, waiting = new Map(), loaded = null, active = null;
function call(msg) {
  return new Promise(done => { const id = ++seq; waiting.set(id, done); worker.postMessage({...msg, id}); });
}
async function start() {
  if (worker) return;
  worker = new Worker(url); loaded = null;
  worker.onmessage = e => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data); };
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
  for (const p of parts) p.warn.textContent = '';
  for (const m of out.matchAll(/[Ss]ingleton variables? ([^\n]*?) at line (\d+)/g)) {
    let line = +m[2];
    for (const p of parts) {
      const n = p.area.value.trimEnd().split('\n').length;
      if (line <= n) { p.warn.textContent += (p.warn.textContent ? ' ' : '') + `Внимание: ${m[1]} встречается в правиле только один раз. Нет ли здесь описки?`; break; }
      line -= n;
    }
  }
}
async function ask(text, parts) {
  const src = joined(parts);
  if (loaded !== src && loaded !== null) stop();   // a changed program gets a fresh engine
  await start();
  if (loaded !== src) {
    const r = await call({type: 'load', path: 'page.pl', text: src});
    if (r.type !== 'loaded') return r;
    warn(parts, r.out);
    if (!r.ok) return {type: 'program-error', text: r.error};
    loaded = src;
  }
  return call({type: 'ask', text});
}
const clean = s => s.trim().replace(/\.$/, '');
function explain(t) {
  let m;
  if (m = t.match(/existence_error\(procedure,([^)]*?)\/(\d+)\)/)) return `Связь ${m[1]} с числом мест ${m[2]} в программе не встречается. Проверьте, нет ли опечатки.`;
  if (/syntax_error/.test(t)) return 'Пролог не смог прочитать запись. Проверьте скобки, запятые и точку в конце.';
  return '';
}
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
    const slow = setTimeout(() => { halt.hidden = false; say.className = 'say'; say.textContent = 'Пролог всё ещё ищет.'; }, 1200);
    const r = await p; clearTimeout(slow);
    go.disabled = more.disabled = false; halt.hidden = true; if (say.textContent === 'Пролог всё ещё ищет.') say.textContent = '';
    return r;
  }
  function show(r) {
    if (r.type !== 'answer') {
      more.hidden = true; say.className = 'say bad';
      if (r.type === 'stopped') { say.textContent = 'Остановлено. Можно спросить что-нибудь другое.'; return; }
      if (r.type === 'program-error') { out.textContent = r.text; say.textContent = 'Ошибка в самой программе, до запроса дело не дошло. ' + explain(r.text); return; }
      stop(); say.textContent = 'Пролог не справился и запущен заново. Попробуйте ещё раз.'; return;
    }
    out.textContent += (n ? '\n;  ' : '   ') + clean(r.text) + (r.last ? '.' : ''); n++;
    more.hidden = r.last;
    const hint = explain(r.text); if (hint) { say.className = 'say bad'; say.textContent = hint; }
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
      check(q, all, say);
    }
  }
  go.onclick = run;
  more.onclick = async () => show(await waitFor(serial(() => call({type: 'next'}))));
  halt.onclick = stop;
  cell.addEventListener('retire', () => { more.hidden = true; });
  cell.run = run; return cell;
}
// An answer is compared by its values only: the reader may name variables freely.
const values = a => a.split(/,\s*(?=[A-Z_]\w* = )/).map(x => x.split(' = ')[1]).sort().join(' ');
function checker(box) {
  const want = box.dataset.expect.split('|').map(x => x.split(' ').sort().join(' ')).sort();
  return (q, answers, say) => {
    if (say.textContent) return;
    const fail = t => { say.className = 'say bad'; say.textContent = t; };
    const forbid = box.dataset.forbid;
    if (forbid && new RegExp('\\b' + forbid + '\\b').test(q)) return fail(`Ответ нашёлся, но слово ${forbid} вы подсказали сами. Пусть его найдёт машина.`);
    if (!answers.some(a => a.includes(' = '))) return fail(answers[0] === 'true' ? 'Так машина только подтверждает то, что вы уже знаете. Поставьте на неизвестное место переменную.' : 'Ничего не нашлось. Попробуйте перечитать вопрос по-русски.');
    const got = [...new Set(answers.filter(a => a.includes(' = ')).map(values))].sort();
    const extra = got.filter(x => !want.includes(x)), miss = want.filter(x => !got.includes(x));
    if (!extra.length && !miss.length) { say.className = 'say good'; say.textContent = 'Верно.'; }
    else if (extra.length) fail(`Пока не то: среди ответов есть лишний, ${answers.find(a => values(a) === extra[0])}.`);
    else fail(`Не хватает ответов: ${miss.length}. Все ли сведения учтены?`);
  };
}
function programCell(id, original, uses, label, name = '') {
  const cell = el('div', 'cell program-cell'), area = el('textarea'), bar = el('div', 'bar'), warn = el('p', 'warn');
  const back = el('button', '', 'Вернуть как было'), about = el('span', '', label); back.hidden = true;
  uses.forEach((u, i) => { const a = el('a', '', `«${programs.get(u).name}»`); a.href = '#' + u; about.append(i ? ', ' : ' Сюда же входит ', a); });
  if (uses.length) about.append('.');
  area.value = original; area.spellcheck = false; area.autocapitalize = 'off'; area.setAttribute('aria-label', 'Программа, её можно править');
  area.oninput = () => { grow(area); back.hidden = area.value === original; warn.textContent = ''; };
  back.onclick = () => { area.value = original; area.oninput(); };
  bar.append(about, back); cell.append(area, bar, warn); cell.id = id; programs.set(id, {id, uses, area, warn, name});
  return {cell, bar, area};
}
// «Проверить» asks the reader's rule several questions and shows the first that goes wrong.
const show = a => a.length ? a.join(' ; ') : 'false';
function ordered(q, answer) {
  const got = new Map(answer.split(/,\s*(?=[A-Z_]\w* = |dif:)/).map(x => x.split(' = ')));
  const names = [...new Set(q.match(/\b[A-Z]\w*/g) || [])];
  return names.length && names.every(n => got.get(n)) && got.size === names.length ? names.map(n => got.get(n)).join(' ') : answer;
}
async function collect(q, parts) {
  const all = []; let r = await ask(q + '.', parts);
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
  const added = () => extraFacts ? ` Проверка добавила к программе: ${extraFacts.trim().replace(/\n/g, ' ')}` : '';
  say.className = 'say'; say.textContent = 'Проверяю…';
  let extraFacts = '';   // a line starting with + adds a fact the reader has not seen
  for (const line of checks) {
    if (line.startsWith('+')) { extraFacts += line.slice(1).trim() + '\n'; continue; }
    const [q, want] = line.split(' => ');
    let late = false; const clock = setTimeout(() => { late = true; stop(); }, 10000);
    const r = await serial(() => collect(q, extraFacts ? [...parts, {area: {value: extraFacts}, warn: {}}] : parts)); clearTimeout(clock);
    if (late) return fail(`На вопросе «${q}» программа не остановилась за десять секунд.`);
    if (r.type === 'program-error') return fail('Программу не удалось прочитать. ' + (explain(r.text) || r.text));
    if (r.type === 'raised') return fail(`Вопрос «${q}» закончился ошибкой. ` + (explain(r.text) || r.text));
    if (!r.all) { stop(); return fail('Пролог не справился и запущен заново. Попробуйте ещё раз.'); }
    if (want === 'yes') { if (!r.all.includes('true')) return fail(`На вопрос «${q}» должно быть true, а получилось ${show(r.all)}.`); continue; }
    if (want === 'no') { if (r.all.length) return fail(`На вопрос «${q}» должно быть false, а получилось ${show(r.all)}.`); continue; }
    const need = want.split(' ; ').map(x => x.trim()), got = [...new Set(r.all.map(a => ordered(q, a)))];
    const extra = r.all.find(a => !need.includes(ordered(q, a))), miss = need.filter(x => !got.includes(x));
    if (extra) return fail(`На вопрос «${q}» приходит лишний ответ: ${extra}.` + added());
    if (miss.length) return fail(r.all.length ? `На вопрос «${q}» ответы приходят не все: не хватает ${miss.length}.` + added() : `На вопрос «${q}» ответов нет, а они должны быть.` + added());
  }
  say.className = 'say good'; say.textContent = 'Верно.';
}
let nearest = null;
for (const e of document.querySelectorAll('pre.program, pre.query, .exercise')) {
  if (e.matches('pre.program')) {
    nearest = e.id; e.replaceWith(programCell(e.id, e.textContent.trimEnd(), usesOf(e), `Программа${e.getAttribute('name') || e.dataset.name ? ` «${e.getAttribute('name') || e.dataset.name}»` : ''}. Её можно править.`, e.getAttribute('name') || e.dataset.name).cell);
  } else if (e.matches('pre.query')) {
    const id = e.getAttribute('for') || e.dataset.for || nearest;
    e.replaceWith(queryCell(e.textContent.match(/\?-\s*([\s\S]*?\.)\s*\n/)[1], () => sourceOf([id])));
  } else if (e.dataset.expect) {
    const id = nearest, own = usesOf(e);
    e.querySelector('p').after(queryCell('', () => sourceOf(own.length ? own : [id]), {check: checker(e)}));
  } else {
    const pre = e.querySelector('pre.answer-cell'), id = e.id + '-rule', checks = e.querySelector('.checks').textContent.trim().split('\n');
    const {cell, bar} = programCell(id, pre.textContent.trimEnd() + (pre.textContent.trimEnd().endsWith(':-') ? '\n    ' : ''), usesOf(e), 'Ваша программа.');
    const go = el('button', 'main', 'Проверить'), say = el('p', 'say'); say.setAttribute('role', 'status'); cell.classList.add('rule-cell');
    go.onclick = async () => { go.disabled = true; if (active) active.dispatchEvent(new Event('retire')); await verify(checks, sourceOf([id]), say); go.disabled = false; };
    cell.querySelector('textarea').addEventListener('input', () => { say.textContent = ''; });
    bar.prepend(go); cell.append(say); pre.replaceWith(cell);
    cell.after(queryCell('', () => sourceOf([id])));
  }
}
document.querySelectorAll('.program-cell textarea').forEach(grow);
document.fonts?.ready.then(() => document.querySelectorAll('textarea').forEach(grow));
addEventListener('resize', () => document.querySelectorAll('textarea').forEach(grow));
serial(start);
})();
