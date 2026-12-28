#!/bin/sh
# Builds the site into site/. Needs pandoc 3.8 or newer. Usage: ./build.sh
set -e
cd "$(dirname "$0")"
mkdir -p site
cp -R theme/fonts theme/book.css theme/book.js LICENSE.md THIRD-PARTY.md LICENSE-CC-BY-NC-SA-4.0.txt engine/LICENSE-scryer-prolog engine/LICENSES-rust-crates.txt site/
cp "${ENGINE:-engine/dist/engine-embedded.js}" site/engine.js
page() { pandoc "src/$1.md" -f markdown -t html --syntax-highlighting=none --lua-filter theme/book.lua --template theme/page.html -o "site/$1.html" $2; }
page index
prev=''; chapters=$(cd src && ls ch*.md | sed 's/\.md$//')
for c in $chapters; do
  next=$(echo "$chapters" | awk -v c="$c" 'f{print;exit} $0==c{f=1}')
  page "$c" "${prev:+-V prev=$prev} ${next:+-V next=$next}"
  prev=$c
done
