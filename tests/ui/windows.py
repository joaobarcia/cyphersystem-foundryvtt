"""Opens the example windows of windows.js. Used by test_other_sheets.py and test_windows.py."""

import os


def prepare(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    load_script(page)
    t.js("cypherWindows.create()")
    return page


def load_script(page):
    """Has to be repeated after a reload."""
    page.add_script_tag(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "windows.js"))


def open_window(t, group, name):
    t.js("([group, name]) => { cypherWindows.groups()[group].find(entry => entry[0] == name)[1](); }", [group, name])
    t.wait(500)
    return t.page.locator(".application.cyphersystem").last


def close(t, window):
    t.js("id => foundry.applications.instances.get(id).close({animate: false})", window.get_attribute("id"))


def system(t, name):
    return t.js("name => game.actors.getName(name).system", name)
