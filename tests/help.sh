#!/bin/bash
# Make the pictures of the help page (docs/index.html) again, and its lists of settings. See README.md.
set -u
cd "$(dirname "$0")"
export FOUNDRY_DATA="${FOUNDRY_DATA:-$HOME/.local/share/FoundryVTT}" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
: "${FOUNDRY_APP:?Set FOUNDRY_APP to the folder that contains the foundryvtt program}"
export SCREENSHOTS="${SCREENSHOTS:-$PWD/screenshots}"
mkdir -p "$SCREENSHOTS"
export PORTRAITS="${PORTRAITS:-$HOME/.local/share/cyphersystem-tests/portraits}"
./portraits.sh || exit 1
# Two at a time, each with its own Foundry
printf '%s\n' "standard fantasy" "scienceFiction horror" | xargs -P 2 -I{} bash -c 'timeout 170 unshare -rn ./ui/with-foundry.sh python3 ui/help_pictures.py $1' _ {}
