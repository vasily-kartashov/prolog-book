# Prolog engine for the browser

Scryer Prolog 0.10.0 compiled to WebAssembly, with a small patch, inside a web worker.

| File | Purpose |
|---|---|
| `dist/scryer.wasm` | the engine |
| `dist/worker.js` | the worker, a classic script without imports |
| `dist/engine-embedded.js` | both files in `window.ENGINE = {worker, wasm}`, for pages opened from disk |
| `src/worker.mjs` | source of the worker |
| `scryer-0.10.0-wasm.patch` | changes to upstream tag `v0.10.0`, marked `EMBED` in the code |
| `build.sh` | builds `dist/`; the top of the script lists what it needs |
| `test/` | `node test/smoke.mjs`, or open `test/browser.html` in a browser |

## Start

```html
<script src="engine-embedded.js"></script>
<script type="module">
const url = URL.createObjectURL(new Blob([ENGINE.worker], {type: 'text/javascript'}));
const wasm = await WebAssembly.compile(Uint8Array.from(atob(ENGINE.wasm), c => c.charCodeAt(0)));
const worker = new Worker(url);
worker.postMessage({id: 1, type: 'boot', wasm});
</script>
```

Over HTTP, use `new Worker('worker.js')` and compile `scryer.wasm` with `WebAssembly.compileStreaming`.
Compile once and send the same module to every new worker.

## Messages

Every request has an `id`. The worker sends one reply with the same `id`. Send the next request after the reply.

| Request | Reply |
|---|---|
| `{type: 'boot', wasm}` | `{type: 'booted', compile, machine}`, times in ms |
| `{type: 'load', path, text}` | `{type: 'loaded', out, ok, error, line, warnings, ms}` |
| `{type: 'ask', text}` | `{type: 'answer', text, last, out, exception}` |
| `{type: 'next'}` | the same, for the next answer |

- **`path`** names a program text. Loading the same path again replaces its predicates.
- **`out`** is what the program printed. For `load` it also holds warnings and the error.
- **`ok`** is false if the text was rejected. Then none of it is loaded, and the older version of that path is gone too. `error` is the Prolog error and `line` is where it is. Use `line`: the number inside the error text can be one less.
- **`warnings`** is a list of `{text, line}`. `line` is null if unknown.
- **`last`** is true if there are no more answers. `exception` is true if `text` is an error.
- **`{type: 'error', error}`** means that the request made no sense, such as `next` without an open query. The engine is fine.
- **`{type: 'crash', restart: true, reason, error, detail, out}`** means that this worker is finished. It answers every later request in the same way. Terminate it, start a new one and load the texts again. `reason` is one of:
  - `stack`: recursion too deep, usually endless
  - `memory`: no memory left
  - `halt`: the program called `halt/0`
  - `engine`: a fault in the engine, see `detail`

`load` and `ask` close an open query. A running query cannot be interrupted: use `worker.terminate()`.

## Differences from native Scryer Prolog 0.10.0

- Clauses of one predicate may be anywhere in a text. All are kept, with a warning. Native Scryer keeps only the last group.
- "Overwriting" warnings have a line and say that the old definition came from another text or an import.
- If the heap is full, the query throws `resource_error(memory)` and the engine goes on.
- There are no files: `open/4` throws an error.
- There is no input: `read/1` gives `end_of_file`.

## Modules

After loading a text with `:- module(m, [...])`, queries can use the exports. Another text can import them with `:- use_module(library(m))`. After reloading a module, also reload the texts that import it. If a text stops being a module, its old exports stay until the worker is restarted.

## Tabling

An error inside a tabled predicate counts as failure, as in native Scryer. For example, a misspelled goal gives `false`.

## Limits

One engine may use 512 MB. Measured in Chromium and Node on an Apple Silicon laptop:

| Tabled program | n = 100 | 200 | 300 | Beyond |
|---|---|---|---|---|
| all nodes reachable on a cycle of n, left recursion | 0.3 s | 1.1 s | 2.4 s | 500 takes 11 s |
| Fibonacci of n | 0.07 s | 0.16 s | 0.26 s | 1000 takes 1.5 s, 2000 runs out of memory |

Ordinary recursion 3,000,000 calls deep works. Endless recursion ends as `crash` with reason `stack` after about 0.3 s. `assertz/1` of a term nested 10,000 levels deep, or of a list of 10,000 elements, works. With 30,000 it crashes the worker.

## Licence

Scryer Prolog is under the BSD 3-Clause licence, see `LICENSE-scryer-prolog`. The patch changes it as described above. The binary also contains the Rust crates in upstream's `Cargo.lock`, under their own licences, see `LICENSES-rust-crates.txt`.
