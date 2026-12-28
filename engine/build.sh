#!/usr/bin/env bash
# Builds dist/ from upstream Scryer Prolog 0.10.0 and the patch in this directory.
#
#   WASI_SDK=/path/to/wasi-sdk WASM_BINDGEN=/path/to/wasm-bindgen ./build.sh
#
# You need, with these versions:
#   git, node 22 or newer with npm
#   Rust 1.101.0      rustup toolchain install 1.101.0 --profile minimal \
#                       --target wasm32-unknown-unknown
#                     The script runs the `cargo` in PATH. With rustup, first
#                     export RUSTUP_TOOLCHAIN=1.101.0
#   wasi-sdk 35       https://github.com/WebAssembly/wasi-sdk/releases/tag/wasi-sdk-35
#                     Only its clang is used, for C code in one dependency.
#                     WASI_SDK is the unpacked directory.
#   wasm-bindgen 0.2.100   https://github.com/rustwasm/wasm-bindgen/releases/tag/0.2.100
#                     WASM_BINDGEN is the program. The default is the one in PATH.
# The script gets the rest itself: Scryer Prolog (git), Binaryen 134.0.0 and
# esbuild 0.28.2 (npm).
#
# Optional:
#   WORK=dir          where to build; default .build next to this script
#   SKIP_OPT=1        skip wasm-opt: minutes faster, about 1 MB larger
set -euo pipefail

TAG=v0.10.0
COMMIT=e7ac3ae0f75724ec038417a775bd6fc26fb011fa
RUST=1.101.0
BINDGEN=0.2.100
BINARYEN=134.0.0
ESBUILD=0.28.2
STACK_BYTES=8388608       # stack of the compiled Rust code
MEMORY_BYTES=536870912    # most memory one engine may use

here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "${WORK:-$here/.build}"
work=$(cd "${WORK:-$here/.build}" && pwd)
: "${WASI_SDK:?set it to the wasi-sdk directory, see the top of build.sh}"
WASM_BINDGEN=${WASM_BINDGEN:-wasm-bindgen}

need() { case "$2" in *"$3"*) ;; *) echo "need $1 $3, found: $2" >&2; exit 1 ;; esac; }
need rustc "$(rustc --version)" "$RUST"
need wasm-bindgen "$("$WASM_BINDGEN" --version)" "$BINDGEN"

# Source
src=$work/scryer-prolog
if [ ! -d "$src" ]; then
  git clone --quiet --depth 1 --branch "$TAG" https://github.com/mthom/scryer-prolog "$src"
fi
[ "$(git -C "$src" rev-parse HEAD)" = "$COMMIT" ] || { echo "unexpected upstream commit" >&2; exit 1; }
git -C "$src" checkout --quiet -- .
git -C "$src" apply "$here/scryer-0.10.0-wasm.patch"

# Compile. Paths of this machine must not end up in the binary.
target=wasm32-unknown-unknown
export CC_wasm32_unknown_unknown=$WASI_SDK/bin/clang
export AR_wasm32_unknown_unknown=$WASI_SDK/bin/llvm-ar
export CFLAGS_wasm32_unknown_unknown="--target=$target"
flags=(
  "-Clink-arg=-zstack-size=$STACK_BYTES"
  "-Clink-arg=--max-memory=$MEMORY_BYTES"
  '--cfg=getrandom_backend="wasm_js"'
  "--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo"
  "--remap-path-prefix=$src=/scryer-prolog"
)
export CARGO_ENCODED_RUSTFLAGS=$(IFS=$'\x1f'; echo "${flags[*]}")
(cd "$src" && cargo build --locked --lib --no-default-features --profile wasm-release --target "$target")

# Bind, bundle, shrink
npm install --silent --no-audit --no-fund --prefix "$work/tools" "binaryen@$BINARYEN" "esbuild@$ESBUILD"
bin=$work/tools/node_modules/.bin
rm -rf "$work/js"
mkdir -p "$work/js" "$here/dist"
"$WASM_BINDGEN" --target web --remove-name-section --remove-producers-section \
  --out-dir "$work/js/pkg" "$src/target/$target/wasm-release/scryer_prolog.wasm"
cp "$here/src/worker.mjs" "$work/js/"
"$bin/esbuild" "$work/js/worker.mjs" --bundle --minify --format=iife --target=es2022 \
  --define:import.meta.url='""' --log-level=warning --log-override:direct-eval=silent --outfile="$here/dist/worker.js"
if [ -n "${SKIP_OPT:-}" ]; then
  cp "$work/js/pkg/scryer_prolog_bg.wasm" "$here/dist/scryer.wasm"
else
  # Name the features one by one: --all-features gives a file that engines refuse.
  "$bin/wasm-opt" -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext \
    --enable-mutable-globals --enable-reference-types --enable-multivalue \
    "$work/js/pkg/scryer_prolog_bg.wasm" -o "$here/dist/scryer.wasm"
fi

# One classic script for pages opened from disk
node -e '
  const fs = require("fs"), dist = process.argv[1];
  const engine = {worker: fs.readFileSync(dist + "/worker.js", "utf8"),
    wasm: fs.readFileSync(dist + "/scryer.wasm").toString("base64")};
  fs.writeFileSync(dist + "/engine-embedded.js", "window.ENGINE=" + JSON.stringify(engine) + ";\n");
' "$here/dist"
ls -l "$here/dist"
