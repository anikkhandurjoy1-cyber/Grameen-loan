#!/usr/bin/env bash
# সব JS/CSS একটি ফাইলে মিনিফাই — দ্রুত লোড (একটা রিকোয়েস্ট)
# ব্যবহার: TOOLS=/path/to/node_modules/.bin ./build.sh
set -e
cd "$(dirname "$0")"
T="${TOOLS:-./node_modules/.bin}"
FILES="js/ref-data.js js/core.js js/engine.js js/txn.js js/lang.js js/menu.js js/pages/settings.js js/pages/users.js js/pages/members.js js/pages/accounts.js js/pages/loan.js js/pages/deposit.js js/pages/collection.js js/pages/ais.js js/pages/interbranch.js js/pages/salary.js js/pages/reports-ais.js js/pages/reports-inst.js js/pages/reports-balance.js js/pages/reports-register.js js/pages/dashboard.js js/pages/import.js js/pages/receipts.js js/pages/migration.js js/pages/portal.js"
for f in $FILES; do cat "$f"; printf '\n;\n'; done > /tmp/app.all.js
node --check /tmp/app.all.js
"$T/terser" /tmp/app.all.js -c passes=1 -m -o js/app.min.js
"$T/cleancss" -o css/app.min.css css/app.css css/theme.css
ls -la js/app.min.js css/app.min.css
