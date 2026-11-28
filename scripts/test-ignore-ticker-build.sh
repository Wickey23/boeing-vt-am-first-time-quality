#!/bin/sh
set -eu
script=$(cd "$(dirname "$0")/.." && pwd)/scripts/ignore-ticker-build.sh
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
cd "$repo"
git init -q
git config user.email test@example.com
git config user.name test
printf '{}\n' > CHANGE_TICKER.json
printf 'initial\n' > app.ts
git add . && git commit -qm initial
base=$(git rev-parse HEAD)
check(){
 expected=$1; label=$2; prev=$3; rc=0
 VERCEL_GIT_PREVIOUS_SHA="$prev" sh "$script" >/dev/null || rc=$?
 if [ "$expected" -ne "$rc" ]; then echo "FAIL $label: $rc expected $expected"; exit 1; fi
 echo "PASS $label"
}
check 1 same-commit "$base"
check 1 missing-sha ''
check 1 malformed-sha 'HEAD'
printf '{"count":1}\n' > CHANGE_TICKER.json
git add . && git commit -qm ticker
check 0 ticker-only "$base"
printf 'updated\n' > app.ts
git add . && git commit -qm code
code=$(git rev-parse HEAD)
check 1 application-change "$base"
printf '{"count":2}\n' > CHANGE_TICKER.json
git add . && git commit -qm ticker
check 1 ticker-after-undeployed-code "$base"
check 0 ticker-after-deployed-code "$code"
check 1 missing-history '0000000000000000000000000000000000000000'
git checkout -q --detach "$base"
printf 'other\n' > app.ts
git add . && git commit -qm divergent
check 1 divergent-history "$code"
