#!/bin/bash
# Start Foundry with a new, temporary world, run a command, and clean up. Called by run.sh without network access.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
ip link set lo up

data="$(mktemp -d)"
server=""
cleanup() {
  if [ -n "$server" ]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; fi
  rm -rf "$data"  # includes the copy of the license
}
trap cleanup EXIT

mkdir -p "$data"/Config "$data"/Logs "$data"/Data/{modules,systems/cyphersystem,worlds/test}
cp "$FOUNDRY_DATA/Config/license.json" "$data/Config/"
cp -r "$repo"/{css,icons,lang,module,packs,templates,system.json} "$data/Data/systems/cyphersystem/"
[ ! -d "$repo/assets" ] || cp -r "$repo/assets" "$data/Data/systems/cyphersystem/"
cat > "$data/Data/worlds/test/world.json" <<WORLD
{"id": "test", "title": "Test", "system": "cyphersystem", "systemVersion": "0", "coreVersion": "14", "compatibility": {"minimum": "14"}}
WORLD

ELECTRON_RUN_AS_NODE=1 "$FOUNDRY_APP/foundryvtt" -r "$here/server-mode.cjs" "$FOUNDRY_APP/resources/app/main.mjs" \
  --dataPath="$data" --port=30001 --noupnp --noupdate --world=test > "$data/server.log" 2>&1 &
server=$!
for _ in $(seq 60); do
  curl -s -o /dev/null http://localhost:30001/ && break
  kill -0 "$server" 2>/dev/null || { tail -20 "$data/server.log"; exit 1; }
  sleep 0.5
done

"$@"
