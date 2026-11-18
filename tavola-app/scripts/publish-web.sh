#!/bin/bash
# Builds the web app and publishes it to GitHub Pages (repo martinmonrealzapatero/tavola).
# Usage, from tavola-app: bash scripts/publish-web.sh [path-to-tavola-clone]
# The publishable key below is public by design (it's in the app itself).
set -e
cd "$(dirname "$0")/.."
SITE="${1:-../../tavola}"
EXPO_NO_DOTENV=1 EXPO_OFFLINE=1 \
EXPO_PUBLIC_SUPABASE_URL=https://icriegnfvpktzfllagnt.supabase.co \
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_tFp_RQFfXrXitVyGlKWuPQ_ZVsqXfJR \
  npx expo export -p web --output-dir dist-prod
# Home Screen app: manifest and icons (iPhone needs these for notifications).
python3 - <<'PY'
p = "dist-prod/index.html"; s = open(p).read()
tags = ('<link rel="manifest" href="/tavola/manifest.json"/>'
        '<link rel="apple-touch-icon" href="/tavola/icons/apple-touch-icon.png"/>'
        '<meta name="apple-mobile-web-app-capable" content="yes"/>'
        '<meta name="mobile-web-app-capable" content="yes"/>'
        '<meta name="apple-mobile-web-app-title" content="Tavola"/>'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>')
if 'rel="manifest"' not in s:
    s = s.replace("</head>", tags + "</head>", 1)
open(p, "w").write(s)
PY
grep -q 'rel="manifest"' dist-prod/index.html
[ -d "$SITE/.git" ] || { echo "No site clone at $SITE"; exit 1; }
find "$SITE" -mindepth 1 -maxdepth 1 ! -name .git ! -name README.md ! -name .nojekyll -exec rm -rf {} +
cp -r dist-prod/. "$SITE/"
cp "$SITE/index.html" "$SITE/404.html"
cd "$SITE" && git add -A && git commit -qm "${PUBLISH_MESSAGE:-Web app update}" && git push -q origin main
echo "Published"
