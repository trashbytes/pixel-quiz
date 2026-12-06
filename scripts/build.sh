#!/usr/bin/env bash
# Rebuilds the generated bundles (main.min.js, main.min.css) from js/ and css/.
# Usage: scripts/build.sh [cache-busting-version]
set -euo pipefail

cd "$(dirname "$0")/.."

version="${1:-$(date +%s)}"

cat js/mithril.js js/pica.js js/image-blob-reduce.js js/background.js js/fit.js js/i18n.js js/app.js \
  | npx --yes esbuild --minify --loader=js --log-level=warning > main.min.js

npx --yes sass css/main.scss main.min.css --no-source-map --style=compressed --quiet

# Keep the asset version query in index.html in sync so the service worker picks up the new files.
sed -i.bak -E "s#(main\.min\.js\?v=)[0-9]+#\1${version}#; s#(main\.min\.css\?v=)[0-9]+#\1${version}#" index.html
rm -f index.html.bak

echo "built main.min.js ($(wc -c < main.min.js) bytes) and main.min.css ($(wc -c < main.min.css) bytes), version ${version}"
