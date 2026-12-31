"""Small helpers to drive Foundry with Playwright. See ../README.md."""

import os
import re
import sys

from playwright.sync_api import sync_playwright

URL = "http://localhost:30001"
SHOTS = os.environ.get("SCREENSHOTS", "screenshots")


class Tester:
    def __init__(self, browser):
        self.browser = browser
        self.page = None  # the page used by the helpers below
        self.step = "start"
        self.failed = 0
        self.errors = []

    # Sessions
    def login(self, user, canvas=False):
        """Log in as a user and make that page the current one. Without a canvas, Foundry loads much faster."""
        context = self.browser.new_context(viewport={"width": 1500, "height": 950})
        # Draw the map as cheaply as possible
        context.add_init_script("localStorage.setItem('core.performanceMode', '0'); localStorage.setItem('core.maxFPS', '10')")
        if not canvas:
            context.add_init_script("localStorage.setItem('core.noCanvas', 'true')")
        page = self.page = context.new_page()
        page.set_default_timeout(6000)
        page.on("console", lambda m: self._error(user, m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: self._error(user, "UNCAUGHT " + (e.stack or str(e))))
        page.goto(URL + "/join", wait_until="domcontentloaded", timeout=15000)
        page.select_option("select[name=userId]", label=user)
        page.click("button[name=join]")
        self.wait_until_ready()
        return page

    def reload(self):
        self.page.reload(wait_until="domcontentloaded", timeout=15000)
        self.wait_until_ready()

    def wait_until_ready(self):
        self.page.wait_for_function("globalThis.game?.ready === true", timeout=45000)
        self.wait(800)
        # Players without a character are asked to choose one
        self.js("() => { for (const a of foundry.applications.instances.values()) if (a.constructor.name == 'UserConfig') a.close(); }")

    def set_edition(self, new_cypher):
        self.js("""async (isNew) => {
            const choices = Object.keys(game.settings.settings.get('cyphersystem.damageRules').choices);
            await game.settings.set('cyphersystem', 'damageRules', choices.find(key => (key == 'c2') == isNew));
        }""", new_cypher)

    # Checks
    def check(self, name, function):
        self.step = name
        try:
            result = function()
            print("PASS", name, "" if result is None else result)
        except Exception as error:
            self.failed += 1
            print("FAIL", name, "|", str(error).split("Call log")[0].strip()[:500])
            self.shot(self.page, "fail-" + re.sub("[^a-z0-9]+", "-", name.lower()))

    def _error(self, user, text):
        # Foundry's own tour for new worlds doesn't work without a canvas
        if "#showNewWorldTour" in text:
            return
        entry = (self.step, user, text[:900])
        if entry not in self.errors:
            self.errors.append(entry)

    def shot(self, target, name):
        target.screenshot(path=f"{SHOTS}/{name}.png")

    # Shortcuts
    def js(self, code, argument=None):
        return self.page.evaluate(code, argument)

    def wait(self, milliseconds=400):
        self.page.wait_for_timeout(milliseconds)

    def open_sheet(self, name, tab=None):
        sheet_id = self.js("name => game.actors.getName(name).sheet.render(true).then(sheet => sheet.id)", name)
        sheet = self.page.locator(f"[id='{sheet_id}']")
        sheet.wait_for()
        self.wait()
        if tab:
            self.open_tab(sheet, tab)
        return sheet

    def open_tab(self, sheet, tab):
        sheet.locator(f"nav [data-tab={tab}], .tabs [data-tab={tab}]").first.click()
        self.wait()

    def open_chat(self):
        self.js("() => { ui.sidebar.expand(); ui.sidebar.changeTab('chat', 'primary'); }")
        self.wait()

    def dialog(self):
        dialog = self.page.locator("dialog.application").last
        dialog.wait_for()
        return dialog

    def roll_dialog(self):
        dialog = self.page.locator(".application.dialog:not(dialog)").last
        dialog.wait_for()
        self.wait()
        return dialog

    def new_message(self, action):
        """Do something and wait for the chat message it causes."""
        count = self.js("game.messages.size")
        action()
        self.page.wait_for_function("n => game.messages.size > n", arg=count)
        self.wait(300)

    def roll_with(self, button):
        """Click a roll button of the sheet and roll without changing the All-in-One Roll window."""
        button.click()
        dialog = self.roll_dialog()
        self.new_message(dialog.locator("[data-action=roll]").first.click)

    def roll_data(self):
        return self.js("game.messages.contents.at(-1).flags.data")

    def wounds(self, name="Tess"):
        return self.js("""name => {
            const wounds = game.actors.getName(name).system.combat.wounds;
            return [wounds.minor.value, wounds.moderate.value, wounds.major.value];
        }""", name)

    def notifications(self):
        return self.page.locator("#notifications").inner_text()


def equal(actual, expected):
    assert actual == expected, f"got {actual}, want {expected}"


def run(test, canvas=False):
    """Without a canvas, screenshots are much faster, because WebGL has to be drawn by the processor."""
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM"),
            args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if canvas else ["--disable-gpu"],
        )
        t = Tester(browser)
        test(t)
        browser.close()
    for error in t.errors:
        print("ERROR", *error, sep=" | ")
    sys.exit(1 if t.failed or t.errors else 0)
