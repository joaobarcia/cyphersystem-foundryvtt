"""The markers of tokens on the map during encounters."""

from harness import equal, run


def test(t):
    gm = t.login("Gamemaster", canvas=True)
    t.set_edition(True)
    t.js("""async () => {
        await game.settings.set('cyphersystem', 'interfaceStyle', 'fantasy');
        for (const name of ['Friend', 'Ogre', 'Rat']) await Actor.create({name, type: name == 'Friend' ? 'pc' : 'npc'});
        const scene = await Scene.create({name: 'Arena', width: 900, height: 500, padding: 0, grid: {size: 100}});
        await scene.activate();
    }""")
    t.reload()
    gm.wait_for_function("canvas?.ready && canvas.scene?.name == 'Arena'", timeout=15000)
    t.js("""async () => {
        const data = [];
        for (const actor of game.actors) data.push((await actor.getTokenDocument({x: 100 + 200 * data.length, y: 200})).toObject());
        const tokens = await canvas.scene.createEmbeddedDocuments('Token', data);
        const combat = await Combat.create({active: true});
        const initiative = {Friend: 20, Ogre: 15, Rat: 10};
        await combat.createEmbeddedDocuments('Combatant', tokens.map(token =>
            ({tokenId: token.id, sceneId: canvas.scene.id, actorId: token.actorId, initiative: initiative[token.name]})));
        await combat.startCombat();
        ui.sidebar.expand();
        ui.combat.activate();
    }""")
    t.wait(1000)
    marked = lambda: t.js("[...canvas.tokens.turnMarkers].map(token => token.name)")
    row = lambda name: gm.locator("#combat li.combatant", has_text=name)
    lit = lambda: t.js("canvas.tokens.placeables.filter(token => token.children.some(child => child.name == 'cypher-hover-ring')).map(token => token.name)")

    def current():
        equal(marked(), ["Friend"])
        equal(t.js("CONFIG.Combat.fallbackTurnMarker").split("/")[-1], "turn-fantasy.webp")
    t.check("marker of the current turn", current)

    def hover():
        for name in ("Ogre", "Rat"):
            row(name).hover()
            t.wait(500)
            equal(lit(), [name])
            # The light covers the picture of the token exactly
            sizes = t.js("""name => {
                const token = canvas.tokens.placeables.find(token => token.name == name);
                const light = token.children.find(child => child.name == 'cypher-hover-light').getBounds();
                const box = token.mesh.getBounds();
                return [light, box].map(({x, y, width, height}) => [x, y, width, height].map(Math.round));
            }""", name)
            equal(sizes[0], sizes[1])
            # Below voidMesh, it would be invisible
            equal(t.js("""name => {
                const {children, voidMesh} = canvas.tokens.placeables.find(token => token.name == name);
                return children.findIndex(child => child.name == 'cypher-hover-light') > children.indexOf(voidMesh);
            }""", name), True)
        t.shot(gm, "markers")
        # The current turn keeps its marker, and the light ring is around it
        row("Friend").hover()
        t.wait(500)
        equal((lit(), marked()), (["Friend"], ["Friend"]))
        t.shot(gm, "markers-current")
        row("Ogre").hover()
        gm.mouse.move(700, 700)
        t.wait(500)
        equal(lit(), [])
    t.check("marker of the combatant below the mouse", hover)

    def hover_token():
        for name in ("Ogre", "Friend"):
            point = t.js("""name => {
                const token = canvas.tokens.placeables.find(token => token.name == name);
                const {x, y} = canvas.clientCoordinatesFromCanvas(token.center);
                return [x, y];
            }""", name)
            gm.mouse.move(*point, steps=4)
            t.wait(500)
            equal(t.js("""() => [...document.querySelectorAll('#combat li.combatant')]
                .filter(row => getComputedStyle(row).boxShadow != 'none').map(row => row.querySelector('.name').textContent.trim())"""), [name])
            equal(lit(), [name])
            t.shot(gm, f"markers-row-{name}")
        gm.mouse.move(700, 700)
        t.wait(500)
        equal(t.js("document.querySelectorAll('#combat li.combatant.hover').length"), 0)
        equal(lit(), [])
    t.check("row of the token below the mouse", hover_token)

    def drag():
        point = lambda name: t.js("""name => {
            const {x, y} = canvas.clientCoordinatesFromCanvas(canvas.tokens.placeables.find(token => token.name == name).center);
            return [x, y];
        }""", name)
        x, y = point("Ogre")
        gm.mouse.move(x, y, steps=4)
        t.wait(300)
        equal(lit(), ["Ogre"])
        gm.mouse.down()
        gm.mouse.move(x, y + 100, steps=8)
        t.wait(300)
        equal((t.js("canvas.tokens._draggedToken?.name"), lit()), ("Ogre", []))
        gm.mouse.up()
        t.wait(1500)
        equal(point("Ogre"), [x, y + 100])
        equal(lit(), ["Ogre"])
        # Only tokens of the encounter
        t.js("""async () => {
            const actor = game.actors.getName('Rat');
            await canvas.scene.createEmbeddedDocuments('Token', [(await actor.getTokenDocument({x: 100, y: 50, name: 'Bystander'})).toObject()]);
        }""")
        t.wait(500)
        gm.mouse.move(*point("Bystander"), steps=4)
        t.wait(300)
        equal(t.js("canvas.tokens.hover?.name"), "Bystander")
        equal(lit(), [])
        gm.mouse.move(700, 700)
    t.check("no light while dragging or outside the encounter", drag)

    def after_click():
        # The clicked button keeps the focus, but only the keyboard's focus shows the buttons
        opacity = lambda: t.js("""() => {
            const row = [...document.querySelectorAll('#combat li.combatant')].find(row => row.textContent.includes('Ogre'));
            return ['.combatant-controls button', '.cypher-tracker-data'].map(part => getComputedStyle(row.querySelector(part)).opacity);
        }""")
        row("Ogre").hover()
        row("Ogre").locator("[data-action=pingCombatant]").click()
        equal(opacity(), ["1", "0"])
        gm.mouse.move(700, 700)
        t.wait(300)
        equal(t.js("document.activeElement.dataset.action"), "pingCombatant")
        equal(opacity(), ["0", "1"])
        gm.keyboard.press("Shift+Tab")
        gm.keyboard.press("Tab")
        equal(opacity(), ["1", "0"])
        t.js("document.activeElement.blur()")
    t.check("buttons are hidden after a click", after_click)

    def follow_up():
        row("Rat").hover()
        row("Rat").locator("[data-round-action=first]").click()
        t.wait(600)
        equal(marked(), ["Rat"])
        # The name, the row, and the token light up together, wherever the mouse is
        name = gm.locator("#combat .cypher-follow-up span", has_text="Rat")
        rows_lit = lambda: t.js("[...document.querySelectorAll('#combat .hover')].map(e => e.matches('.combatant') ? 'row' : 'name').sort()")
        name.hover()
        t.wait(500)
        equal((lit(), rows_lit()), (["Rat"], ["name", "row"]))
        t.shot(gm, "markers-follow-up")
        row("Rat").hover()
        t.wait(300)
        equal((lit(), rows_lit()), (["Rat"], ["name", "row"]))
        name.hover()
        row("Friend").hover()
        t.wait(300)
        equal((lit(), rows_lit()), (["Friend"], ["row"]))
        name.hover()
        gm.mouse.move(700, 700)
        t.wait(300)
        equal((lit(), rows_lit()), ([], []))
        gm.mouse.move(*t.js("""() => {
            const {x, y} = canvas.clientCoordinatesFromCanvas(canvas.tokens.placeables.find(token => token.name == 'Rat').center);
            return [x, y];
        }"""), steps=4)
        t.wait(300)
        equal(rows_lit(), ["name", "row"])
        # The same clicks as on the rows: select the token and go to it, or open the sheet
        selected = lambda: t.js("""() => {
            const token = canvas.tokens.placeables.find(token => token.name == 'Rat');
            return [canvas.tokens.controlled.map(token => token.name), Math.hypot(canvas.stage.pivot.x - token.center.x, canvas.stage.pivot.y - token.center.y) < 2];
        }""")
        sheets = lambda: t.js("[...foundry.applications.instances.values()].filter(app => app.document?.documentName == 'Actor' && app.rendered).map(app => app.document.name)")
        for place in (row("Rat"), name):
            t.js("async () => { canvas.tokens.releaseAll(); await canvas.animatePan({x: 100, y: 100, duration: 0}); }")
            equal(selected(), [[], False])
            place.click(position={"x": 15, "y": 15})
            t.wait(1000)
            equal((selected(), sheets()), ([["Rat"], True], []))
            place.dblclick(position={"x": 15, "y": 15})
            t.wait(1000)
            equal(sheets(), ["Rat"])
            t.js("async () => { for (const app of foundry.applications.instances.values()) if (app.document?.documentName == 'Actor') await app.close(); }")
        gm.mouse.move(700, 700)
        seen = []
        for _ in range(4):
            t.js("async () => { await game.combat.nextTurn(); }")
            t.wait(500)
            seen.append(marked())
        equal(seen, [["Friend"], ["Ogre"], ["Rat"], ["Friend"]])
        t.js("async () => { await game.combat.previousTurn(); }")
        t.wait(500)
        equal(marked(), ["Rat"])
        t.js("async () => { await game.combat.delete(); }")
        t.wait(500)
        equal(marked(), [])
    t.check("marker of the Follow-up actions", follow_up)


run(test, canvas=True)
