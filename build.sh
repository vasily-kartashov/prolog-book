#!/bin/sh
# Builds the site into site/. Needs pandoc 3.8 or newer. Usage: ./build.sh [ch04 ...]
# SITE=dir builds into another folder.
set -e
cd "$(dirname "$0")"
out=${SITE:-site}
mkdir -p "$out"
cp -R theme/fonts theme/book.css theme/book.js theme/tools.js LICENSE.md THIRD-PARTY.md LICENSE-CC-BY-NC-SA-4.0.txt engine/LICENSE-scryer-prolog engine/LICENSES-rust-crates.txt "$out/"
cp "${ENGINE:-engine/dist/engine-embedded.js}" "$out/engine.js"
# The stamp makes browsers fetch styles and scripts again when they change
v=$(cat theme/book.css theme/*.js "$out/engine.js" | cksum | cut -d" " -f1)
page() { pandoc "src/$1.md" -f markdown -t html --syntax-highlighting=none --lua-filter theme/book.lua --template theme/page.html -V v="$v" -o "$out/$1.html" $2; }
page index
prev=''; chapters=$(cd src && ls ch*.md | sed 's/\.md$//')
# Full builds must expose the same reading order in the contents and page navigation.
if [ "$#" -eq 0 ]; then
  contents=$(grep -oE 'href="ch[0-9]+p?\.html"' "$out/index.html" | sed 's/^href="//;s/\.html"$//')
  if [ "$contents" != "$chapters" ]; then
    echo "Chapter and project links in src/index.md must match src/ch*.md in reading order." >&2
    exit 1
  fi
fi
for c in $chapters; do
  next=$(echo "$chapters" | awk -v c="$c" 'f{print;exit} $0==c{f=1}')
  case " ${*:-$c} " in *" $c "*)
  page "$c" "${prev:+-V prev=$prev} ${next:+-V next=$next}" ;; esac
  prev=$c
done
