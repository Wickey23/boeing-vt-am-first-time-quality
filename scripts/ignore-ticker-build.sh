#!/bin/sh
# Vercel Ignored Build Step: exit 0 skips, exit 1 builds.
# Compare against the last successful deployment, never merely HEAD^.
# Missing history, an invalid SHA, a branch change or an error must build.
previous=${VERCEL_GIT_PREVIOUS_SHA:-}
case "$previous" in
  ''|*[!0-9a-fA-F]*) exit 1 ;;
esac
[ "${#previous}" -eq 40 ] || exit 1
current=$(git rev-parse --verify HEAD 2>/dev/null) || exit 1
[ "$previous" != "$current" ] || exit 1
git cat-file -e "$previous^{commit}" 2>/dev/null || exit 1
git merge-base --is-ancestor "$previous" "$current" 2>/dev/null || exit 1
# Only ignore when a ticker update actually exists and no other path differs.
git diff --quiet "$previous" "$current" -- CHANGE_TICKER.json
case $? in
  1) ;;
  *) exit 1 ;;
esac
git diff --quiet "$previous" "$current" -- . ':(exclude)CHANGE_TICKER.json' || exit 1
echo 'Only CHANGE_TICKER.json differs from last successful deployment; skip build.'
exit 0
