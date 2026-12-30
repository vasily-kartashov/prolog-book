// Runs every query and exercise of every chapter on the built site and compares it with the source.
// Usage: node check.mjs [chromium|webkit|firefox] [screenshot folder or -] [ch04 ...]   (needs playwright-core)
import {createRequire} from 'module'; import fs from 'fs'; import os from 'os';
const require = createRequire(process.env.PW_FROM || import.meta.url), pw = require('playwright-core');
const name = process.argv[2] || 'chromium', shots = process.argv[3] === '-' ? '' : process.argv[3], only = process.argv.slice(4), site = process.env.SITE || 'site', here = f => new URL(f, import.meta.url);
const norm = s => s.split('\n').map(l => l.trim().replace(/\s+/g, ' ')).filter(Boolean).join('\n');
// Same visible values, obtained without asking about the data or with reversed roles.
const misleading = {
  "ex-1-1": "Who = gleb.",
  "ex-1-2": "What = front_door.",
  "ex-1-3": "Who = gleb, Where = workshop ; Who = vera, Where = hall ; Who = lev, Where = archive.",
  "ex-1-4": "was_in(zoya, Room), (Who = timur ; Who = vera ; Who = zoya).",
  "ex-1-5": "Who = vera ; Who = nina.",
  "ex-4-1": "Day = 18.",
  "ex-5-1": "move(piece(white, What), square(a, 5), Where) = move(piece(Colour, rook), From, square(a, 1))."
};
const b = await pw[name].launch();
async function chapter(ch) {
  const src = fs.readFileSync(here(`src/${ch}.md`), 'utf8'), log = [`== ${name} ${ch}`]; let bad = 0;
  const fail = (...x) => { bad++; log.push('FAIL ' + x.join(' ')); };
  const want = [...src.matchAll(/```\{\.prolog \.query[^}]*\}\n\?- ([\s\S]*?\.)\n([\s\S]*?)```/g)].map(m => [m[1], norm(m[2]), m[0].split("\n")[0].includes('prefix="yes"')]);
  const blocks = [...src.matchAll(/::: \{\.exercise #(\S+?)[ }][\s\S]*?(?=\n::: \{\.(?:exercise|recall)|\n## )/g)].map(m => ({id: m[1], all: k => [...m[0].matchAll(new RegExp('```\\{\\.prolog \\.' + k + '\\}\\n([\\s\\S]*?)```', 'g'))].map(w => w[1]), part: k => m[0].match(new RegExp('```\\{\\.prolog \\.' + k + '\\}\\n([\\s\\S]*?)```'))?.[1]}));
  const p = await b.newPage({viewport: {width: 1360, height: 900}}); p.setDefaultTimeout(120000);
  p.on('pageerror', e => fail('page error', String(e)));
  await p.goto(here(`${site}/${ch}.html`).href);
  const cells = p.locator('.query-cell:not(.exercise .query-cell)');
  if (await cells.count() !== want.length) fail('cell count', await cells.count(), 'instead of', want.length);
  const settled = c => c.locator('button.main:not([disabled])').first().waitFor();
  for (let i = 0; i < want.length; i++) {
    const c = cells.nth(i); await c.locator('button.main').click(); await settled(c);
    const more = c.getByRole('button', {name: 'Ещё'});
    // Some queries enumerate unbounded structures. Only request the printed prefix.
    const limit = want[i][2] ? want[i][1].split('\n').filter(l => l.startsWith(';')).length : 30;
    for (let k = 0; k < limit && await more.isVisible(); k++) { await more.click(); await settled(c); }
    const got = norm(await c.locator('.out').textContent()); if (got !== want[i][1]) fail(want[i][0], '\n got:', got, '\n want:', want[i][1]);
  }
  // Step cells: ```{.prolog .log steps=N answers=N} and ```{.prolog .match result=yes|no}
  const stepped = [...src.matchAll(/```\{\.prolog \.(log|match)([^}]*)\}\n(?:\?- )?([\s\S]*?)\n```/g)].map(m => ({kind: m[1], a: Object.fromEntries([...m[2].matchAll(/(\w+)="?([^"\s]+)"?/g)].map(x => [x[1], x[2]])), q: m[3]}));
  const sc = p.locator('.steps-cell'); if (await sc.count() !== stepped.length) fail('steps cell count', await sc.count());
  for (let i = 0; i < stepped.length; i++) {
    const c = sc.nth(i), x = stepped[i]; await c.getByRole('button', {name: 'До конца'}).click(); await c.locator('.steps li, .say.bad').first().waitFor();
    const err = await c.locator('.say.bad').count(); if (err) { fail(x.q, await c.locator('.say').textContent()); continue; }
    const n = await c.locator('.steps li:not(.back):not(.answer)').count(), ans = await c.locator('.steps .answer').count();
    if (x.kind === 'log') { if (x.a.steps === undefined || +x.a.steps !== n || +x.a.answers !== ans) fail(x.q, `steps=${n} answers=${ans}`, 'source says', JSON.stringify(x.a)); await c.getByRole('button', {name: 'Деревом'}).click(); if (await c.locator('.tree li').count() < n) fail(x.q, 'tree is smaller than the log'); if (!shots) await c.getByRole('button', {name: 'Журналом'}).click(); if (n > 60) await c.getByRole('button', {name: 'Сначала'}).click(); }
    else if ((x.a.result === 'yes') !== (ans === 1)) fail(x.q, 'match result', ans);
  }
  const warned = await p.locator('.warn:not(:empty)').allTextContents(); if (warned.length) log.push('warnings: ' + warned.join(' / '));
  const ex = id => p.locator('#' + id);
  async function say(cell) { await cell.locator('.say:not(:empty)').filter({hasNotText: 'Проверяю'}).waitFor(); await settled(cell); return cell.locator('.say').textContent(); }
  async function question(id, q) { const c = ex(id).locator('.query-cell'); await c.locator('textarea').fill(q); await c.locator('button.main').click(); return say(c); }
  async function rule(id, text) { const c = ex(id).locator('.rule-cell'); await c.locator('textarea').fill(text); await c.locator('button.main').click(); return say(c); }
  for (const x of blocks) {
    const d = await ex(x.id).evaluate(e => ({...e.dataset}));
    if ((d.uses || d.given || d.expect) && !await ex(x.id).locator('.given details').count()) fail(x.id, 'the program it starts from is not shown');
    if (d.expect) {
      const prog = p.locator('.program-cell textarea').first(), original = await prog.inputValue();
      if (d.facts) {
        if (await question(x.id, d.solution) === 'Верно.') fail(x.id, 'passes without new facts');
        if (misleading[x.id] && await question(x.id, misleading[x.id]) === 'Верно.') fail(x.id, 'missing facts accepted');
        await prog.fill(original + '\n' + d.facts);
      }
      const ok = await question(x.id, d.solution); if (ok !== 'Верно.') fail(x.id, 'solution rejected:', ok);
      const renamed = d.solution.replace(/\b[A-Z]\w*/g, v => 'Другая' + v);
      if (await question(x.id, renamed) !== 'Верно.') fail(x.id, 'renamed solution rejected');
      if (misleading[x.id] && await question(x.id, misleading[x.id]) === 'Верно.') fail(x.id, 'misleading answer accepted');
      const no = await question(x.id, d.wrong); if (no === 'Верно.') fail(x.id, 'wrong accepted'); log.push(`${x.id} | ${no}`); await prog.fill(original);
    } else {
      const ok = await rule(x.id, x.part('solution')); if (ok !== 'Верно.') fail(x.id, 'solution rejected:', ok);
      const wrongs = x.all('wrong'), no = []; if (!wrongs.length) fail(x.id, 'no wrong program');
      for (const w of wrongs) { const t = await rule(x.id, w); no.push(t); if (t === 'Верно.') fail(x.id, 'wrong accepted:', w); }
      const blank = await rule(x.id, x.part('answer-cell')); if (blank === 'Верно.') fail(x.id, 'starting text accepted');
      log.push(`${x.id} | wrong: ${no.join(' / ')} | untouched: ${blank}`);
    }
  }
  // An endless query can be stopped and the page keeps working.
  const last = cells.last();
  await last.locator('textarea').fill('repeat, false.'); await last.locator('button.main').click();
  await last.getByRole('button', {name: 'Стоп'}).click(); await settled(last);
  await last.locator('textarea').fill(want.at(-1)[0]); await last.locator('button.main').click(); await settled(last);
  if (norm(await last.locator('.out').textContent()).split('\n')[0] !== want.at(-1)[1].split('\n')[0]) fail('no recovery after stop');
  for (const w of [1360, 1000, 390]) { await p.setViewportSize({width: w, height: 900}); await p.waitForTimeout(150);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) fail('sideways scroll at', w, o);
    if (w === 390) {
      const wide = await p.evaluate(() => [...document.querySelectorAll('textarea')].filter(t => t.clientWidth && t.scrollWidth > t.clientWidth + 20).length);
      if (wide) fail(wide, 'editors need horizontal scrolling');
    }
    if (w === 1360) { const g = await p.evaluate(() => { const n = [...document.querySelectorAll('.note')].map(e => [e, e.getBoundingClientRect()]); return n.slice(1).filter(([, r], i) => r.top < n[i][1].bottom).length; }); if (g) fail('notes overlap', g);
      const far = await p.evaluate(() => [...document.querySelectorAll('.beside')].map(e => [e.querySelector('.note').innerText.slice(0, 50).replace(/\n/g, ' '), Math.round(e.querySelector('.note').getBoundingClientRect().top - e.getBoundingClientRect().top)]).filter(x => x[1] > 250)); if (far.length) log.push('notes pushed down: ' + far.map(x => x.join(' ')).join('; ')); }
    if (shots) await p.screenshot({path: `${shots}/${name}-${ch}-${w}.png`, fullPage: true}); }
  log.push(`${want.length} queries, ${stepped.length} step cells, ${blocks.length} exercises: ${bad ? bad + ' FAILED' : 'all passed'}`); console.log(log.join('\n')); await p.close(); return bad;
}
const all = fs.readdirSync(here('src')).filter(f => /^ch\d+p?\.md$/.test(f)).map(f => f.slice(0, -3)).filter(c => !only.length || only.includes(c));
// A few pages at a time: a small machine that runs them all at once is too slow for the time limits.
let bad = 0; const queue = [...all];
const run = async () => { for (let c; c = queue.shift();) { const n = await chapter(c).catch(e => { console.log(`== ${name} ${c} CRASHED`, e.message); return 1; }); bad += n; } };
await Promise.all(Array.from({length: Math.min(4, os.availableParallelism())}, run));
await b.close(); process.exit(bad ? 1 : 0);
