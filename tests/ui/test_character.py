"""New characters, weapons, actions, resource points, and species."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.js("game.settings.set('cyphersystem', 'useSpecies', true)")
    t.reload()
    t.js("""async () => {
        const tess = await Actor.create({name: 'Tess', type: 'pc'});
        await tess.createEmbeddedDocuments('Item', [
            {name: 'Slow Spell', type: 'ability', system: {settings: {general: {action: 'last'}}}},
            {name: 'Old Sword', type: 'attack', system: {basic: {type: 'medium weapon', damage: 5}}}
        ]);
    }""")
    tess = lambda path: t.js("path => foundry.utils.getProperty(game.actors.getName('Tess').system, path)", path)
    basic = lambda: t.js("(() => { const b = game.actors.getName('Tess').items.find(i => i.name == 'Axe').system.basic; return [b.damage, b.modifier, b.steps]; })()")

    t.check("pools start at 8", lambda: equal([tess(f"pools.{pool}.max") for pool in ("might", "speed", "intellect")], [8, 8, 8]))
    t.check("given damage is kept", lambda: equal(t.js("game.actors.getName('Tess').items.getName('Old Sword').system.basic.damage"), 5))

    sheet = t.open_sheet("Tess", "combat")

    def new_weapon():
        sheet.locator("[data-action=itemCreate][data-type=attack]").click()
        item = page.locator(".application.item-sheet").last
        item.locator("input[name=name]").fill("Axe")
        item.locator("input[name=name]").press("Tab")
        t.wait(600)
        equal(basic(), [2, "eased", 1])
        assert "first action" in sheet.inner_text(), "no First action label"
    t.check("new light weapon has standard values", new_weapon)

    def heavy_weapon():
        item = page.locator(".application.item-sheet").last
        item.locator("select[name='system.basic.type']").select_option("heavy weapon")
        t.wait(700)
        equal(basic(), [6, "eased", 0])
        equal(item.locator("input[name='system.basic.damage']").input_value(), "6")
        t.shot(item, "character-heavy-weapon")
        t.js("game.actors.getName('Tess').items.getName('Axe').sheet.close({animate: false})")
        row = sheet.locator("li.item", has_text="Axe").inner_text()
        assert "last action" in row and "hindered" in row, row
    t.check("changing the type updates the weapon", heavy_weapon)

    def attack(steps):
        sheet.locator("li.item", has_text="Axe").click(position={"x": 300, "y": 14})
        t.new_message(t.roll_dialog().locator("[data-action=roll]").click)
        data = t.roll_data()
        equal((data["difficultyModifierTotal"], data["damage"]), (steps, 6))
    t.check("attack is hindered", lambda: attack(-1))
    t.shot(sheet, "character-combat-tab")

    def freely_use():
        t.open_tab(sheet, "settings")
        sheet.locator("input[name='system.settings.combat.freelyUse.heavyWeapon']").check()
        t.wait(600)
        sheet.locator(".pc-settings").first.scroll_into_view_if_needed()
        t.shot(sheet, "character-settings")
        t.open_tab(sheet, "combat")
        attack(0)
    t.check("attack isn't hindered with a freely used weapon", freely_use)

    def ability():
        t.open_tab(sheet, "skills")
        assert "last action" in sheet.locator("li.item", has_text="Slow Spell").inner_text(), "no label"
        t.js("game.actors.getName('Tess').items.getName('Slow Spell').sheet.render(true)")
        item = page.locator(".application.item-sheet").last
        t.wait()
        t.open_tab(item, "settings")
        item.locator("select[name='system.settings.general.action']").select_option("first")
        t.wait(600)
        t.js("game.actors.getName('Tess').items.getName('Slow Spell').sheet.close({animate: false})")
        assert "first action" in sheet.locator("li.item", has_text="Slow Spell").inner_text(), "label not updated"
    t.check("ability as Last or First action", ability)

    def fields():
        t.open_tab(sheet, "advancement")
        points = sheet.locator("input[name='system.equipment.resourcePoints']")
        points.fill("3")
        points.press("Tab")
        t.wait(500)
        species = sheet.locator("input[name='system.basic.species']")
        species.fill("Dwarf")
        species.press("Tab")
        t.wait(500)
        equal((tess("equipment.resourcePoints"), tess("basic.species")), (3, "Dwarf"))
        t.open_tab(sheet, "items")
        t.shot(sheet, "character-equipment-tab")
    t.check("resource points and species", fields)

    def armor():
        t.js("""async () => {
            const [item] = await game.actors.getName('Tess').createEmbeddedDocuments('Item', [{name: 'Plate', type: 'armor'}]);
            await item.sheet.render(true);
        }""")
        t.wait(500)
        t.shot(page.locator(".application.item-sheet").last, "character-armor-sheet")
    t.check("armor sheet", armor)

    # Classic rules
    t.set_edition(False)
    t.reload()

    def classic():
        t.js("""async () => {
            const actor = await Actor.create({name: 'Classic', type: 'pc'});
            await actor.createEmbeddedDocuments('Item', [{name: 'Knife', type: 'attack'}, {name: 'Pike', type: 'attack', system: {basic: {type: 'heavy weapon'}}}]);
        }""")
        equal(t.js("""(() => {
            const actor = game.actors.getName('Classic');
            return [actor.system.pools.might.max, ...actor.items.map(i => [i.system.basic.damage, i.system.basic.steps, i.system.totalModified])];
        })()"""), [10, [0, 0, ""], [0, 0, ""]])
        text = t.open_sheet("Classic", "combat").inner_text()
        assert "last action" not in text and "hindered" not in text, "new rules shown"
    t.check("classic characters are unchanged", classic)


run(test)
