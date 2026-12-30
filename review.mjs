// Editorial sign-off is independent of browser test success.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const chapters = readdirSync('src').filter(f => /^ch\d+p?\.md$/.test(f)).map(f => f.slice(0,-3)).sort();
const selected = process.argv.slice(2);
const reviewers = ['Claude', 'Codex', 'Antigravity'];
const shared = ['EDITORIAL.md', 'theme/book.js', 'theme/book.css', 'theme/book.lua', 'theme/page.html', 'theme/tools.js', 'engine/dist/engine-embedded.js'];
const common = createHash('sha256');
for (const file of shared) common.update(file).update(readFileSync(file));
for (const ch of selected.length ? selected : chapters) {
  if (!chapters.includes(ch)) throw new Error('Unknown chapter ' + ch);
  const source = readFileSync('src/' + ch + '.md', 'utf8');
  const hash = common.copy().update(ch).update(source);
  for (const file of new Set(source.match(/fig\/[\w.-]+\.svg/g)))
    hash.update(file).update(readFileSync('src/' + file));
  const revision = hash.digest('hex');
  const path = 'reviews/' + ch + '.json';
  const record = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  // A one-edition author exception cannot override an objection or follow a new revision.
  const waived = record.claudeWaiver?.revision === revision &&
    record.claudeWaiver.reason?.trim() && !record.verdicts?.Claude;
  const pending = reviewers.filter(name => {
    if (name === 'Claude' && waived) return false;
    const vote = record.verdicts?.[name];
    return record.revision !== revision || vote?.decision !== 'agree' || !vote.evidence?.trim();
  });
  if (!pending.length && (!Array.isArray(record.open) || record.open.length)) pending.push('open objections');
  if (pending.length) process.exitCode = 1;
  console.log(ch, revision, pending.length ? 'pending: ' + pending.join(', ') : waived ? 'accepted (Claude review waived)' : 'agreed');
}
