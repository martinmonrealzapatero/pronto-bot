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
tags = ('<link rel="manifest" href="/manifest.json"/>'
        '<link rel="apple-touch-icon" href="/icons/apple-touch-icon-2.png"/>'
        '<meta name="apple-mobile-web-app-capable" content="yes"/>'
        '<meta name="mobile-web-app-capable" content="yes"/>'
        '<meta name="apple-mobile-web-app-title" content="Tavola"/>'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>'
        # Wake the server while the app is still loading (it sleeps after about a minute), only for people already in.
        '<script>try{if(localStorage.getItem("tavola-quickstart"))fetch("https://icriegnfvpktzfllagnt.supabase.co/functions/v1/app",{mode:"no-cors",cache:"no-store"}).catch(function(){})}catch(x){}</script>'
        # If a script file fails to load (an old copy of the page after an update), reload once.
        '<script>addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"){try{if(sessionStorage.getItem("tavola-reloaded"))return;sessionStorage.setItem("tavola-reloaded","1")}catch(x){}location.reload()}},true);'
        'addEventListener("load",function(){setTimeout(function(){try{sessionStorage.removeItem("tavola-reloaded")}catch(x){}},5000)})</script>')
# The tab icon has its own address (not /favicon.ico) so browsers don't keep showing an old one. New logo: new file names.
icon = '<link rel="icon" href="/favicon.ico"/>'
assert icon in s or 'tab-32.png' in s, "favicon tag not found"
s = s.replace(icon, '<link rel="icon" type="image/png" sizes="32x32" href="/icons/tab-32.png"/>'
        '<link rel="icon" type="image/png" sizes="48x48" href="/icons/tab-48.png"/>'
        '<link rel="icon" type="image/png" sizes="192x192" href="/icons/tab-192.png"/>', 1)
if 'rel="manifest"' not in s:
    s = s.replace("</head>", tags + "</head>", 1)
open(p, "w").write(s)
PY
grep -q 'rel="manifest"' dist-prod/index.html
[ -d "$SITE/.git" ] || { echo "No site clone at $SITE"; exit 1; }
# Keep old script files so a phone still holding the previous version can finish loading it.
OLD=$(mktemp -d); [ -d "$SITE/_expo/static/js/web" ] && cp -r "$SITE/_expo/static/js/web/." "$OLD/"
find "$SITE" -mindepth 1 -maxdepth 1 ! -name .git ! -name README.md ! -name .nojekyll -exec rm -rf {} +
mkdir -p "$SITE/_expo/static/js/web" && cp -r "$OLD/." "$SITE/_expo/static/js/web/" && rm -rf "$OLD"
cp -r dist-prod/. "$SITE/"
cp "$SITE/index.html" "$SITE/404.html"
cd "$SITE" && git add -A && git commit -qm "${PUBLISH_MESSAGE:-Web app update}" && git push -q origin main
echo "Published"
