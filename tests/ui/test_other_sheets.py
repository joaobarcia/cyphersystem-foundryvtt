"""Sheets of items and of all actors except characters, with the new Cypher."""

from harness import equal, run
from windows import close, load_script, open_window, prepare, system

TOO_WIDE = """window => [...window.querySelectorAll('.pc-top *, .pc-stats *, .item-top *, .item-fields *, .tab.active .pc-option *, .roll-engine *')]
    .filter(e => e.getBoundingClientRect().right > window.getBoundingClientRect().right + 1).map(e => e.outerHTML.slice(0, 120))"""


def test(t):
    page = prepare(t)
    update = lambda name, data: t.js("([name, data]) => game.actors.getName(name).update(data)", [name, data])
    item_system = lambda name: t.js("name => game.actors.getName('Tess').items.getName(name).toObject().system", name)

    def sheets(group):
        for name in t.js("group => cypherWindows.groups()[group].map(entry => entry[0])", group):
            window = open_window(t, group, name)
            slug = name.lower().replace(" ", "-")
            equal(window.locator(".pc-name textarea").input_value(), name)
            equal([name, window.evaluate(TOO_WIDE)], [name, []])
            t.shot(window, f"window-{slug}")
            tabs = window.locator("nav.sheet-tabs a")
            for index in range(tabs.count()):
                if tabs.nth(index).get_attribute("data-tab") not in ("settings", "items", "tags"):
                    continue
                tab = tabs.nth(index).get_attribute("data-tab")
                tabs.nth(index).click()
                if tab == "settings":
                    window.locator("details").evaluate_all("list => list.forEach(e => e.open = true)")
                    hints = window.locator(".pc-option").evaluate_all("list => list.map(e => e.querySelector('.pc-hint')?.title || e.querySelector('.pc-hint')?.dataset.tooltipText || '')")
                    equal([name, [hint for hint in hints if len(hint) < 20 or "CYPHERSYSTEM" in hint]], [name, []])
                t.wait(200)
                equal([name, tab, window.evaluate(TOO_WIDE)], [name, tab, []])
                t.shot(window, f"window-{slug}-{tab}")
            assert "CYPHERSYSTEM." not in window.inner_text(), name
            close(t, window)

    t.check("sheets of actors", lambda: sheets("Actors"))
    t.check("sheets of items", lambda: sheets("Items"))

    def choices_fit():
        """All choices of the lists in the header have enough space, in the fonts of all styles."""
        for style in ("fantasy", "scienceFiction", "standard"):
            t.js("style => game.settings.set('cyphersystem', 'interfaceStyle', style)", style)
            t.reload()
            load_script(page)
            for name in ("Battleaxe", "Shield", "Frenzy", "Burned hand", "Athletics", "Adhesion Bomb"):
                window = open_window(t, "Items", name)
                cut_off = window.locator(".item-fields select").evaluate_all("""list => list.flatMap(select => {
                    const style = getComputedStyle(select);
                    const context = document.createElement('canvas').getContext('2d');
                    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                    return [...select.options].map(option => option.text)
                        .filter(text => context.measureText(text).width + 20 > select.clientWidth);
                })""")
                equal([style, name, cut_off, window.evaluate(TOO_WIDE)], [style, name, [], []])
                if name == "Battleaxe":
                    window.locator("[name='system.basic.modifier']").select_option("hindered")
                    t.wait()
                    t.shot(window, f"window-attack-{style}")
                close(t, window)
    t.check("choices are not cut off", choices_fit)

    def values():
        window = open_window(t, "Actors", "Ogre")
        assert "12" in window.locator(".pc-edge").first.inner_text()
        window.locator("[name='system.basic.level']").fill("6")
        window.locator("[name='system.basic.level']").press("Tab")
        t.wait()
        assert "18" in window.locator(".pc-edge").first.inner_text()
        pool = window.locator(".pc-pool", has=page.locator("[name='system.pools.health.value']"))
        pool.hover()
        pool.locator("[data-action=decField]").click()
        t.wait()
        equal(system(t, "Ogre")["pools"]["health"]["value"], 14)
        pool.hover()
        pool.locator("[data-action=resetField]").click()
        t.wait()
        equal(system(t, "Ogre")["pools"]["health"]["value"], 20)
        t.open_tab(window, "settings")
        window.locator("[name='system.settings.general.initiativeBonus']").fill("2")
        window.locator("[name='system.settings.general.initiativeBonus']").press("Tab")
        t.wait()
        equal(system(t, "Ogre")["settings"]["general"]["initiativeBonus"], 2)
        close(t, window)
        update("Countdown", {"system.settings.general.hideEquipment": True})
        window = open_window(t, "Actors", "Countdown")
        equal(window.locator("nav.sheet-tabs [data-tab=items]").count(), 0)
        close(t, window)
    t.check("change values of actors", values)

    def item_values():
        window = open_window(t, "Items", "Adhesion Bomb")
        kind = window.locator("select.cypher-kind")
        equal(kind.input_value(), "manifest")
        power = window.locator("[name='flags.cyphersystem.power']")
        equal(power.input_value(), "medium")
        power.select_option("high")
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Adhesion Bomb').flags.cyphersystem.power"), "high")
        t.shot(window, "window-cypher-power")
        kind.select_option("standard")
        t.wait()
        equal([item_system("Adhesion Bomb")["basic"]["type"], power.count()], [[1, 0], 0])
        # The type for the classic rules (here none, and fantastic) stays the same, and comes back after being manifest
        t.js("game.actors.getName('Tess').items.getName('Adhesion Bomb').update({'system.basic.type': [0, 1]})")
        t.wait()
        for choice, value in (("nonstandard", [0, 1]), ("manifest", [2, 1]), ("powerBoost", [0, 1])):
            kind.select_option(choice)
            t.wait()
            equal([kind.input_value(), item_system("Adhesion Bomb")["basic"]["type"]], [choice, value])
        t.shot(window, "window-cypher-kind")
        t.open_tab(window, "settings")
        window.locator("details").nth(1).locator("summary").click()
        window.locator("[name='system.price.category']").select_option("expensive")
        t.wait()
        equal([item_system("Adhesion Bomb")["price"]["category"], window.locator("details").nth(1).evaluate("e => e.open")], ["expensive", True])
        close(t, window)
        # All fields of the original templates are still there
        window = open_window(t, "Items", "Frenzy")
        t.open_tab(window, "settings")
        window.locator("details").evaluate_all("list => list.forEach(e => e.open = true)")
        window.locator("[data-action=copyAsSkill]").click()
        t.wait(600)
        equal(t.js("game.actors.getName('Tess').items.filter(i => i.name == 'Frenzy').map(i => i.type).sort()"), ["ability", "skill"])
        close(t, window)
    t.check("change values of items", item_values)

    def back_to_classic():
        """The saved data stays the same, and all sheets are the original ones."""
        saved = """() => game.actors.filter(actor => actor.getFlag("cyphersystem", "windowExample")).map(actor => actor.toObject())
            .map(({name, system, items}) => [name, system, items.map(item => [item.name, item.system])]).sort((a, b) => a[0].localeCompare(b[0]))"""
        before = t.js(saved)
        t.set_edition(False)
        t.reload()
        load_script(page)
        after = t.js(saved)
        equal([entry[0] for entry in after if entry not in before], [])
        equal(len(after), 6)
        for group in ("Actors", "Items"):
            for name in t.js("group => cypherWindows.groups()[group].map(entry => entry[0])", group):
                window = open_window(t, group, name)
                equal([name, window.locator(".item-top, .pc-top, .actor-stats").count(), window.locator("[name=name]").input_value()], [name, 0, name])
                close(t, window)
        equal([entry[0] for entry in t.js(saved) if entry not in before], [])
    t.check("going back to the classic rules changes nothing", back_to_classic)


run(test)
