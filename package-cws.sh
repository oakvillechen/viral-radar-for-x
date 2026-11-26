#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
VERSION=$(node -p "require('./manifest.json').version")
OUTPUT="viral-radar-for-x-v${VERSION}.zip"

echo "Checking JavaScript syntax..."
for f in background.js bridge.js dock.js content.js lib/*.js src/*/*.js popup/*.js; do
  node --check "$f"
done
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8')); JSON.parse(require('fs').readFileSync('_locales/en/messages.json','utf8')); JSON.parse(require('fs').readFileSync('_locales/zh_CN/messages.json','utf8'));"

rm -f "$OUTPUT"
zip -r "$OUTPUT" . \
  -x ".git/*" \
  -x ".gitignore" \
  -x "CHROMEWEBSTORE.md" \
  -x "README.md" \
  -x "docs/*" \
  -x "store-assets/*" \
  -x "*.sh" \
  -x "*.zip" \
  -x ".DS_Store" \
  -x "*/.DS_Store"

echo "Packaged: $OUTPUT ($(du -h "$OUTPUT" | cut -f1))"
