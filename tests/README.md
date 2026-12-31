# Tests

- `logic.mjs` tests the rules without Foundry, using stand-ins for the parts of Foundry that are needed.
- `ui/test_*.py` click through the sheets in a real Foundry and take screenshots.

```bash
export FOUNDRY_APP=~/Downloads/FoundryVTT-Linux-14.371   # the folder that contains the foundryvtt program
tests/run.sh             # everything
tests/run.sh map player  # only some of the UI tests
```

Screenshots are saved to `tests/screenshots`. An uncaught error or an error in the browser console also counts as a failure.

## See changes immediately

`tests/dev.sh` starts a temporary Foundry on http://localhost:30001 with example characters, an encounter, and chat messages. Join as Gamemaster, and what is being worked on opens (`SHOWN` in `ui/dev-world.js`). Changes to the files in `css`, `lang`, `module`, and `templates` show up by themselves. Changes to the compendiums or `system.json` need a restart. Stop it with Ctrl+C.

`tests/help.sh` makes the pictures of the help page (`docs/index.html`) again, one set for each interface style, and writes the names and hints of all settings into it. It takes about a minute. Run it after changes to the sheets, windows, or settings.

To try add-on modules, put them in a folder and add it: `MODULES=~/modules tests/dev.sh`. All of them are turned on.

It needs a copy of your license while it runs, and deletes it together with the world when it stops. Only your own computer can connect to it. Close your own Foundry first.

The portraits of the example characters are details of photos from Pexels, whose terms don't allow passing them on as separate files, so never commit them. The scripts read them from `~/.local/share/cyphersystem-tests/portraits` (set `PORTRAITS` for another folder), and `portraits.sh` downloads those that are missing. The photos: barbarian, vigilante, starpilot, and survivor ([1](https://www.pexels.com/photo/viking-warrior-woman-portrait-with-makeup-29426270/), [2](https://www.pexels.com/photo/person-in-red-hoodie-wearing-red-mask-6203471/), [3](https://www.pexels.com/photo/portrait-of-woman-in-sci-fi-costume-7180656/), [4](https://www.pexels.com/photo/person-wearing-black-gas-mask-and-brown-jacket-4888457/)), used under the [Pexels License](https://www.pexels.com/license/).

## Requirements

- Linux, with `unshare`, `ip`, `curl`, ImageMagick, and Node
- The Linux version of Foundry V14, with an activated license
- Python with Playwright: `pip install playwright && playwright install chromium`. Set `CHROMIUM` to use another Chromium.

## What happens to your Foundry

Your own Foundry, including your worlds, is not changed. Every UI test creates a temporary data folder with a new world and a copy of your license from `~/.local/share/FoundryVTT` (set `FOUNDRY_DATA` if it's somewhere else), and deletes it afterwards. The test server has no network access, so nobody else can connect to it. Never commit the license.
