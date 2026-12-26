# Tests

- `logic.mjs` tests the rules without Foundry, using stand-ins for the parts of Foundry that are needed.
- `ui/test_*.py` click through the sheets in a real Foundry and take screenshots.

```bash
export FOUNDRY_APP=~/Downloads/FoundryVTT-Linux-14.371   # the folder that contains the foundryvtt program
tests/run.sh             # everything
tests/run.sh map player  # only some of the UI tests
```

Screenshots are saved to `tests/screenshots`. An uncaught error or an error in the browser console also counts as a failure.

## Requirements

- Linux, with `unshare`, `ip`, `curl`, and Node
- The Linux version of Foundry V14, with an activated license
- Python with Playwright: `pip install playwright && playwright install chromium`. Set `CHROMIUM` to use another Chromium.

## What happens to your Foundry

Your own Foundry, including your worlds, is not changed. Every UI test creates a temporary data folder with a new world and a copy of your license from `~/.local/share/FoundryVTT` (set `FOUNDRY_DATA` if it's somewhere else), and deletes it afterwards. The test server has no network access, so nobody else can connect to it. Never commit the license.
