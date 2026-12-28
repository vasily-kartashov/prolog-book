// Runs every query and exercise of every chapter on the built site and compares it with the source.
// Usage: node check.mjs [chromium|webkit|firefox] [screenshot folder]   (needs playwright-core)
import {createRequire} from 'module'; import fs from 'fs';
const require = createRequire(process.env.PW_FROM || import.meta.url), pw = require('playwright-core');
const name = process.argv[2] || 'chromium', shots = process.argv[3], here = f => new URL(f, import.meta.url);
const norm = s => s.split('\n').map(l => l.trim().replace(/\s+/g, ' ')).filter(Boolean).join('\n');
const b = await pw[name].launch();
async function chapter(ch) {
  const src = fs.readFileSync(here(`src/${ch}.md`), 'utf8'), log = [`== ${name} ${ch}`]; let bad = 0;
  const fail = (...x) => { bad++; log.push('FAIL ' + x.join(' ')); };
  const want = [...src.matchAll(/```\{\.prolog \.query[^}]*\}\n\?- ([\s\S]*?\.)\n([\s\S]*?)```/g)].map(m => [m[1], norm(m[2])]);
  const blocks = [...src.matchAll(/::: \{\.exercise #(\S+?)[ }][\s\S]*?(?=\n::: \{\.(?:exercise|recall)|\n## )/g)].map(m => ({id: m[1], part: k => m[0].match(new RegExp('```\\{\\.prolog \\.' + k + '\\}\\n([\\s\\S]*?)```'))?.[1]}));
  const p = await b.newPage({viewport: {width: 1360, height: 900}}); p.setDefaultTimeout(20000);
  p.on('pageerror', e => fail('page error', String(e)));
  await p.goto(here(`site/${ch}.html`).href);
  const cells = p.locator('.query-cell:not(.exercise .query-cell)');
  if (await cells.count() !== want.length) fail('cell count', await cells.count(), 'instead of', want.length);
  const settled = c => c.locator('button.main:not([disabled])').first().waitFor();
  for (let i = 0; i < want.length; i++) {
    const c = cells.nth(i); await c.locator('button.main').click(); await settled(c);
    const more = c.getByRole('button', {name: 'Ещё'});
    for (let k = 0; k < 30 && await more.isVisible(); k++) { await more.click(); await settled(c); }
    const got = norm(await c.locator('.out').textContent()); if (got !== want[i][1]) fail(want[i][0], '\n got:', got, '\n want:', want[i][1]);
  }
  const warned = await p.locator('.warn:not(:empty)').allTextContents(); if (warned.length) log.push('warnings: ' + warned.join(' / '));
  const ex = id => p.locator('#' + id);
  async function say(cell) { await cell.locator('.say:not(:empty)').filter({hasNotText: 'Проверяю'}).waitFor(); await settled(cell); return cell.locator('.say').textContent(); }
  async function question(id, q) { const c = ex(id).locator('.query-cell'); await c.locator('textarea').fill(q); await c.locator('button.main').click(); return say(c); }
  async function rule(id, text) { const c = ex(id).locator('.rule-cell'); await c.locator('textarea').fill(text); await c.locator('button.main').click(); return say(c); }
  for (const x of blocks) {
    const d = await ex(x.id).evaluate(e => ({...e.dataset}));
    if (d.expect) {
      const prog = p.locator('.program-cell textarea').first(), original = await prog.inputValue();
      if (d.facts) { if (await question(x.id, d.solution) === 'Верно.') fail(x.id, 'passes without new facts'); await prog.fill(original + '\n' + d.facts); }
      const ok = await question(x.id, d.solution); if (ok !== 'Верно.') fail(x.id, 'solution rejected:', ok);
      const no = await question(x.id, d.wrong); if (no === 'Верно.') fail(x.id, 'wrong accepted'); log.push(`${x.id} | ${no}`); await prog.fill(original);
    } else {
      const ok = await rule(x.id, x.part('solution')); if (ok !== 'Верно.') fail(x.id, 'solution rejected:', ok);
      const no = await rule(x.id, x.part('wrong')); if (no === 'Верно.') fail(x.id, 'wrong accepted');
      const blank = await rule(x.id, x.part('answer-cell')); if (blank === 'Верно.') fail(x.id, 'starting text accepted');
      log.push(`${x.id} | wrong: ${no} | untouched: ${blank}`);
    }
  }
  // An endless query can be stopped and the page keeps working.
  const last = cells.last(), prog = p.locator('.text > .program-cell textarea, .beside > .program-cell textarea').last(), original = await prog.inputValue();
  await prog.fill('loop :- loop.\n' + original); await last.locator('textarea').fill('loop.'); await last.locator('button.main').click();
  await last.getByRole('button', {name: 'Стоп'}).click(); await settled(last); await prog.fill(original);
  await last.locator('textarea').fill(want.at(-1)[0]); await last.locator('button.main').click(); await settled(last);
  if (norm(await last.locator('.out').textContent()).split('\n')[0] !== want.at(-1)[1].split('\n')[0]) fail('no recovery after stop');
  for (const w of [1360, 1000, 390]) { await p.setViewportSize({width: w, height: 900}); await p.waitForTimeout(150);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) fail('sideways scroll at', w, o);
    if (w === 1360) { const g = await p.evaluate(() => { const n = [...document.querySelectorAll('.note')].map(e => [e, e.getBoundingClientRect()]); return n.slice(1).filter(([, r], i) => r.top < n[i][1].bottom).length; }); if (g) fail('notes overlap', g);
      const far = await p.evaluate(() => [...document.querySelectorAll('.beside')].map(e => [e.querySelector('.note').innerText.slice(0, 50).replace(/\n/g, ' '), Math.round(e.querySelector('.note').getBoundingClientRect().top - e.getBoundingClientRect().top)]).filter(x => x[1] > 250)); if (far.length) log.push('notes pushed down: ' + far.map(x => x.join(' ')).join('; ')); }
    if (shots) await p.screenshot({path: `${shots}/${name}-${ch}-${w}.png`, fullPage: true}); }
  log.push(`${want.length} queries, ${blocks.length} exercises: ${bad ? bad + ' FAILED' : 'all passed'}`); console.log(log.join('\n')); await p.close(); return bad;
}
const all = fs.readdirSync(here('src')).filter(f => /^ch\d+\.md$/.test(f)).map(f => f.slice(0, -3));
const bad = (await Promise.all(all.map(c => chapter(c).catch(e => { console.log(`== ${name} ${c} CRASHED`, e.message); return 1; })))).reduce((x, y) => x + y, 0);
await b.close(); process.exit(bad ? 1 : 0);
