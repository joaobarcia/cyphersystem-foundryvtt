"""Dragging items, tokens, and initiative, with the map loaded."""

from harness import equal, run

ROLL_INITIATIVE = """async () => {
    const tess = game.actors.getName('Tess');
    await game.cyphersystem.rollEngineMain({
        actorUuid: tess.uuid, itemID: tess.items.getName('Initiative').id, pool: 'Speed', skillLevel: 1, skipDialog: true
    });
}"""


def test(t):
    gm = t.login("Gamemaster", canvas=True)
    t.set_edition(True)
    t.js("""async () => {
        const pat = await User.create({name: 'Pat', role: 1});
        const tess = await Actor.create({name: 'Tess', type: 'pc', ownership: {default: 0, [pat.id]: 3}});
        await tess.createEmbeddedDocuments('Item', [
            {name: 'Initiative', type: 'skill', system: {basic: {rating: 'Trained'}, settings: {general: {initiative: true}}}}
        ]);
        await Actor.create({name: 'Friend', type: 'pc'});
        await Actor.create({name: 'Ogre', type: 'npc', system: {basic: {level: 4}}});
        await Item.create({name: 'Lantern', type: 'equipment'});
        await Item.create({name: 'Plate', type: 'armor', system: {basic: {type: 'heavy armor'}}});
        const scene = await Scene.create({name: 'Arena', width: 800, height: 600, padding: 0, grid: {size: 100}});
        await scene.activate();
    }""")
    t.reload()
    gm.wait_for_function("canvas?.ready && canvas.scene?.name == 'Arena'", timeout=15000)

    def tokens():
        t.js("""async () => {
            const tokens = [];
            for (const [name, x] of [['Tess', 200], ['Ogre', 500]]) {
                const token = await game.actors.getName(name).getTokenDocument({x, y: 200, actorLink: name == 'Tess'});
                tokens.push(token.toObject());
            }
            await canvas.scene.createEmbeddedDocuments('Token', tokens);
        }""")
        t.wait(1200)
        t.shot(gm, "map")
        equal(t.js("canvas.tokens.placeables.map(token => token.name).sort()"), ["Ogre", "Tess"])
    t.check("tokens on the map", tokens)

    def unlinked_npc():
        t.js("canvas.tokens.placeables.find(token => token.name == 'Ogre').actor.sheet.render(true)")
        gm.locator(".application.npc [name='system.combat.damageSeverity']").select_option("moderate")
        t.wait(600)
        equal(t.js("""[
            canvas.tokens.placeables.find(token => token.name == 'Ogre').actor.system.combat.damageSeverity,
            game.actors.getName('Ogre').system.combat.damageSeverity
        ]"""), ["moderate", "minor"])
        t.js("canvas.tokens.placeables.find(token => token.name == 'Ogre').actor.sheet.close({animate: false})")
    t.check("npc tokens keep their own data", unlinked_npc)

    def drag():
        t.js("() => { ui.sidebar.expand(); ui.sidebar.changeTab('items', 'primary'); }")
        t.js("game.actors.getName('Friend').sheet.render(true, {position: {left: 60, top: 80}})")
        target = gm.locator(".application.actor.pc .window-content").last
        target.wait_for()
        t.wait(600)
        gm.locator(".directory-item:visible", has_text="Plate").drag_to(target)
        t.wait(600)
        gm.locator(".directory-item:visible", has_text="Lantern").drag_to(target)
        t.dialog().locator("footer button").first.click()  # asks for the quantity
        t.wait(600)
        equal(t.js("game.actors.getName('Friend').items.map(item => item.name).sort()"), ["Lantern", "Plate"])
    t.check("drag items to a sheet", drag)

    combatants = lambda: gm.evaluate("(game.combat?.combatants.map(c => [c.name, c.initiative]) ?? [])")

    def initiative():
        for _ in range(2):  # a second roll must not add the character again
            t.js(ROLL_INITIATIVE)
            t.wait(900)
            result = combatants()
            equal([name for name, _ in result], ["Tess"])
            assert result[0][1] is not None, "no initiative"

    t.check("initiative as the GM", initiative)
    t.js("async () => { for (const combat of [...game.combats]) await combat.delete(); }")

    t.login("Pat", canvas=True)

    def without_encounter():
        t.js(ROLL_INITIATIVE)
        t.wait(700)
        equal(combatants(), [])
        assert "Encounter" in t.notifications(), "no warning"
    t.check("initiative as a player without an encounter", without_encounter)

    gm.evaluate("Combat.create({active: true, scene: game.scenes.active.id})")
    t.wait(900)
    t.check("initiative as a player", initiative)


run(test)
