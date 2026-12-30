"""The original interface with the classic rules: tabs, Alt key, All-in-One Roll, and chat messages."""

from harness import equal, run


def test(t):
    gm = t.login("Gamemaster")

    t.set_edition(False)
    t.reload()

    def old_world():
        t.js("""async () => {
            for (const type of ['vehicle', 'marker', 'npc', 'pc']) await Actor.create({name: 'Old ' + type, type: type, system: {version: 4}});
            await game.actors.getName('Old pc').createEmbeddedDocuments('Item', [
                {name: 'Aketon', type: 'equipment', system: {basic: {level: 'Medium', quantity: 2}}},
                {name: 'Rope', type: 'equipment', system: {basic: {level: '3'}}},
                {name: 'Potion', type: 'cypher', system: {basic: {level: '1d6+2'}}}
            ]);
            await game.settings.set('cyphersystem', 'systemMigrationVersion', '1.0.0');
        }""")
        t.reload()
        gm.wait_for_function("game.settings.get('cyphersystem', 'systemMigrationVersion') == game.system.version")
        equal(t.js("game.actors.filter(a => a.name.startsWith('Old ')).map(a => a.system.version)"), [5, 5, 5, 5])
        equal(t.js("['Aketon', 'Rope', 'Potion'].map(name => game.actors.getName('Old pc').items.getName(name).system.basic.level)"), [None, 3, "1d6+2"])
        t.js("Actor.deleteDocuments(game.actors.filter(a => a.name.startsWith('Old ')).map(a => a.id))")
    t.check("data of old worlds", old_world)
    t.open_chat()
    t.js("""async () => {
        const actor = await Actor.create({name: 'Tess', type: 'pc', system: {basic: {xp: 3, effort: 2}}});
        await actor.createEmbeddedDocuments('Item', [
            {name: 'Climbing', type: 'skill', system: {basic: {rating: 'Trained'}}},
            {name: 'Sword', type: 'attack', system: {basic: {damage: 4}}},
            {name: 'Rope', type: 'equipment', system: {basic: {quantity: 1}, description: '<p>Fifty feet</p>'}}
        ]);
    }""")
    sheet = t.open_sheet("Tess")
    item = lambda name: sheet.locator("li.item", has_text=name).first
    last_message = lambda: t.js("(m => m.flavor + m.content)(game.messages.contents.at(-1))")

    def alt_click(element):
        gm.keyboard.down("Alt")
        element.click()
        gm.keyboard.up("Alt")
        t.wait(600)

    def look():
        equal(t.js("document.body.classList.contains('cypher-classic-ui')"), True)
        assert "Signika" in sheet.locator(".window-content").evaluate("e => getComputedStyle(e).fontFamily").split(",")[0]
        equal(sheet.locator(".pc-top, .row-die").count(), 0)
        equal(sheet.locator("nav [data-tab=abilities]").count(), 1)
        equal(sheet.locator("nav [data-tab=advancement]").count(), 0)
        assert "alt-click" in t.js("game.i18n.localize('CYPHERSYSTEM.ShowDescription')")
        assert "compatible-cypher-system-" in sheet.locator("img.pc-logo").get_attribute("src")
        equal(sheet.locator(".attack-type, .attack-notes").count(), 0)
        t.shot(sheet, "classic-sheet")
    t.check("original sheet", look)

    def currency():
        t.js("game.actors.getName('Tess').update({'system.settings.equipment.currency.active': true})")
        t.open_tab(sheet, "items")
        equal(sheet.locator(".resources input[name$=quantity1]").count(), 1)
        equal(sheet.locator(".pc-currencies").count(), 0)
        t.js("game.actors.getName('Tess').update({'system.settings.equipment.currency.active': false})")
    t.check("original currencies", currency)

    def design():
        t.js("game.settings.set('cyphersystem', 'sheetCustomizationBackgroundImage', 'plain blue')")
        set_design = lambda active: t.js("active => game.actors.getName('Tess').update({'system.settings.general': {customSheetDesign: active, background: {image: 'plain red'}}})", active)
        for active, background in ((False, "blue"), (True, "red")):
            set_design(active)
            t.wait()
            equal(sheet.locator(f".background-image.plain.{background}").count(), 1)
        t.open_tab(sheet, "settings")
        equal((sheet.locator("[name='system.settings.general.customSheetDesign']").count(), sheet.locator(".pc-settings").count()), (1, 0))
        set_design(False)
        t.js("game.settings.set('cyphersystem', 'sheetCustomizationBackgroundImage', 'foundry')")
        t.wait()
    t.check("original settings and custom designs", design)

    def alt_key():
        t.open_tab(sheet, "items")
        alt_click(item("Rope").locator("[data-action=incField]"))
        equal(t.js("game.actors.getName('Tess').items.getName('Rope').system.basic.quantity"), 11)
        t.new_message(lambda: alt_click(item("Rope").locator("[data-action=clickItemDescription]").first))
        assert "Fifty feet" in last_message() and "roll-card" not in last_message(), last_message()
        item("Rope").locator("[data-action=itemDelete]").click()
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Rope').system.archived"), True)
        alt_click(item("Rope").locator("[data-action=itemDelete]"))
        equal(t.js("game.actors.getName('Tess').items.getName('Rope') ?? null"), None)
    t.check("Alt key on the sheet", alt_key)

    def quick_roll():
        t.open_tab(sheet, "skills")
        equal(t.js("game.settings.get('cyphersystem', 'itemMacrosUseAllInOne')"), False)
        t.new_message(lambda: t.js("""(actor => game.cyphersystem.itemRollMacro(actor, actor.items.getName('Climbing').id,
            '', '', '', '', '', '', '', '', '', '', '', '', false, '', '', ''))(game.actors.getName('Tess'))"""))
        assert "roll-flavor" in last_message() and "roll-card" not in last_message(), last_message()
        details = gm.locator("#sidebar .roll-result-difficulty-details").last
        equal(details.is_visible(), False)
        gm.locator("#sidebar .roll-result-difficulty").last.click()
        t.wait(600)
        equal(details.is_visible(), True)
    t.check("quick roll and its message", quick_roll)

    def all_in_one():
        t.js("""(actor => { game.cyphersystem.rollEngineMain({actorUuid: actor.uuid, title: 'Sword', pool: 'Might',
            itemID: actor.items.getName('Sword').id, damage: 4, skipDialog: false}); })(game.actors.getName('Tess'))""")
        dialog = t.roll_dialog()
        equal(dialog.bounding_box()["width"], 745)
        dialog.locator("[name=effortDamage]").select_option("1")
        t.wait()
        text = dialog.inner_text()
        assert "Attack deals 7 points of damage." in text and "Total cost: 3 Might points." in text, text
        equal(dialog.locator("[name=might]").input_value(), "7/10 (0)")
        t.shot(dialog, "classic-roll")
        # Several rolls for one action
        gm.keyboard.down("Alt")
        t.new_message(dialog.locator("[data-action=roll]").click)
        gm.keyboard.up("Alt")
        equal(t.js("game.actors.getName('Tess').getFlag('cyphersystem', 'multiRoll.active')"), True)
    t.check("All-in-One Roll and several rolls", all_in_one)

    def switch():
        t.set_edition(True)
        t.reload()
        new = t.open_sheet("Tess")
        equal(new.locator(".pc-top").count(), 1)
        equal(new.locator("nav [data-tab=abilities]").count(), 0)
        assert "Libre Franklin" in new.locator(".window-content").evaluate("e => getComputedStyle(e).fontFamily")
        equal(t.js("game.i18n.localize('CYPHERSYSTEM.ShowDescription')"), "Show Description")
        assert new.locator("img.pc-logo").evaluate("e => e.naturalWidth > 0 && e.src.includes('compatible-cypher-black')"), "logo"
    t.check("new interface with the new Cypher", switch)


run(test)
