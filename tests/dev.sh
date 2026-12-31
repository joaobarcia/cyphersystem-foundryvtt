#!/bin/bash
# Start a temporary Foundry on http://localhost:30001 that shows changes to the system immediately. See README.md.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$here")"
: "${FOUNDRY_APP:?Set FOUNDRY_APP to the folder that contains the foundryvtt program}"
FOUNDRY_DATA="${FOUNDRY_DATA:-$HOME/.local/share/FoundryVTT}"
export PYTHONDONTWRITEBYTECODE=1
export PORTRAITS="${PORTRAITS:-$HOME/.local/share/cyphersystem-tests/portraits}"

if curl -s -o /dev/null http://localhost:30001/; then echo "Port 30001 is already in use."; exit 1; fi

data="$(mktemp -d)"
server=""
cleanup() {
  if [ -n "$server" ]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; fi
  rm -rf "$data"  # includes the copy of the license
}
trap cleanup EXIT
trap 'exit 0' INT TERM

system="$data/Data/systems/cyphersystem"
world="$data/Data/worlds/test"
mkdir -p "$data"/Config "$data"/Logs "$data"/Data/modules "$system" "$world"
cp "$FOUNDRY_DATA/Config/license.json" "$data/Config/"
# Foundry writes to the compendiums, so they are copied
cp -r "$repo"/{packs,system.json} "$system/"
for folder in assets css icons lang module templates; do
  ln -s "$repo/$folder" "$system/$folder"
done
# Add-on modules to try, from a folder that contains them
if [ -n "${MODULES:-}" ]; then cp -r "$MODULES"/* "$data/Data/modules/"; fi
cp "$here/ui/dev-world.js" "$world/"
"$here/portraits.sh" barbarian && cp "$PORTRAITS/barbarian.webp" "$world/" || echo "Tess has no portrait."
cat > "$world/world.json" <<WORLD
{"id": "test", "title": "Development", "system": "cyphersystem", "systemVersion": "0", "coreVersion": "14", "compatibility": {"minimum": "14"}, "esmodules": ["dev-world.js"]}
WORLD

ELECTRON_RUN_AS_NODE=1 "$FOUNDRY_APP/foundryvtt" -r "$here/ui/server-mode.cjs" -r "$here/ui/local-only.cjs" \
  "$FOUNDRY_APP/resources/app/main.mjs" --dataPath="$data" --port=30001 --noupnp --noupdate --hotReload --world=test > "$data/server.log" 2>&1 &
server=$!
for _ in $(seq 60); do
  curl -s -o /dev/null http://localhost:30001/ && break
  kill -0 "$server" 2>/dev/null || { tail -20 "$data/server.log"; exit 1; }
  sleep 0.5
done
python3 "$here/ui/dev_world.py" || echo "The example characters could not be created."
echo "Open http://localhost:30001 and join as Gamemaster. Stop with Ctrl+C."
wait "$server"
