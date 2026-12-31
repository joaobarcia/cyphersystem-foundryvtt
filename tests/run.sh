#!/bin/bash
# Run all tests, or only the UI tests that are given, such as: tests/run.sh map player
set -u
cd "$(dirname "$0")"
export FOUNDRY_DATA="${FOUNDRY_DATA:-$HOME/.local/share/FoundryVTT}"
export SCREENSHOTS="${SCREENSHOTS:-$PWD/screenshots}"
export PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
mkdir -p "$SCREENSHOTS"
export PORTRAITS="${PORTRAITS:-$HOME/.local/share/cyphersystem-tests/portraits}"

results="$(mktemp -d)"
trap 'rm -rf "$results"' EXIT

run_logic() {
  # Node only treats the files as modules with this package.json
  mkdir "$results/system" && cp -r ../module ../lang "$results/system/"
  echo '{"type": "module"}' > "$results/system/package.json"
  timeout 60 node logic.mjs "$results/system"
}

run_ui() {
  timeout 120 unshare -rn ./ui/with-foundry.sh python3 "ui/test_$1.py" > "$2/$1.log" 2>&1
  echo $? > "$2/$1.status"
}
export -f run_ui

failed=0
if [ $# -eq 0 ]; then
  echo "== logic"
  run_logic || failed=1
  set -- gm roll chat sheet items classic defense_recovery player map character rounds markers content book styles edition import other_sheets windows gm_bar give pages builder builder_cases advancement creatures
fi

: "${FOUNDRY_APP:?Set FOUNDRY_APP to the folder that contains the foundryvtt program}"
# The tests have no network access, so the portrait has to be there before
case " $* " in *" builder_cases "*) ./portraits.sh barbarian ;; esac
printf '%s\n' "$@" | xargs -P 3 -I{} bash -c 'run_ui "$1" "$2"' _ {} "$results"
for name in "$@"; do
  echo "== $name"
  cat "$results/$name.log"
  [ "$(cat "$results/$name.status")" = 0 ] || failed=1
done
[ $failed = 0 ] && echo "All tests passed." || echo "Some tests failed."
exit $failed
