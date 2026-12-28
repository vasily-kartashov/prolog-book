// Runs the shipped files in Node (22 or newer): node test/smoke.mjs
import {Worker} from 'node:worker_threads';
import fs from 'node:fs';
import './cases.js';

const dist = new URL('../dist/', import.meta.url);
const code = `const {parentPort} = require('node:worker_threads');
globalThis.postMessage = m => parentPort.postMessage(m);
parentPort.on('message', data => globalThis.onmessage({data}));
${fs.readFileSync(new URL('worker.js', dist), 'utf8')}`;
const module = await WebAssembly.compile(fs.readFileSync(new URL('scryer.wasm', dist)));

let failed = 0;
const e = await makeClient(onmessage => new Worker(code, {eval: true}).on('message', onmessage), module);
await runCases(e, (name, got, want, ms) => {
  const ok = got === want;
  if (!ok) failed++;
  console.log(ok ? 'ok  ' : 'FAIL', name, ms ? `${ms.toFixed(0)} ms` : '', ok ? '' : `\n     got  ${got}\n     want ${want}`);
});
await e.stop();
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
