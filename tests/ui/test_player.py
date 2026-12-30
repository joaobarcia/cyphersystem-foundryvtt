"""Permissions of players, teen characters, treating others, and GM intrusions. Then the classic rules."""

from harness import equal, run


def test(t):
    gm = t.login("Gamemaster")
    t.set_edition(True)
    t.js("""async () => {
        const pat = await User.create({name: 'Pat', role: 1});
        const quinn = await User.create({name: 'Quinn', role: 1});
        const tess = await Actor.create({name: 'Tess', type: 'pc', ownership: {default: 0, [pat.id]: 3}, system: {basic: {xp: 1}}});
        await tess.createEmbeddedDocuments('Item', [
            {name: 'Buckler', type: 'armor', system: {basic: {type: 'shield'}}},
            {name: 'Rope', type: 'equipment'}
        ]);
        await Actor.create({name: 'Friend', type: 'pc', ownership: {default: 0, [quinn.id]: 3}, system: {combat: {wounds: {moderate: {value: 1}}}}});
        await Actor.create({name: 'Teena', type: 'pc', ownership: {default: 0, [pat.id]: 3}, system: {basic: {unmaskedForm: 'Teen'}}});
    }""")
    t.reload()
    t.open_chat()
    player = t.login("Pat")
    t.open_chat()
    sheet = t.open_sheet("Tess", "combat")
    xp = lambda name: gm.evaluate("name => game.actors.getName(name).system.basic.xp", name)
    friend_wounds = lambda: gm.evaluate("game.actors.getName('Friend').system.combat.wounds.moderate.value")

    def shield():
        t.roll_with(sheet.locator("[data-defense=block]"))
        player.locator(".blocked-wound:visible").last.click()
        player.locator("#cypher-blocked-attack button[value=shield]").click()
        t.wait(600)
        equal(t.js("game.actors.getName('Tess').items.getName('Buckler').system.shield.minor.value"), 1)
    t.check("block with a shield", shield)

    def treat_self():
        sheet.locator("[data-action=takeWound][data-severity=minor] .pc-label").click()
        t.wait()
        equal(t.wounds(), [1, 0, 0])
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        t.roll_dialog().locator("button[type=submit]").click()
        t.wait(600)
        equal(t.wounds(), [0, 0, 0])
    t.check("take and treat a wound", treat_self)

    def limited():
        gm.evaluate("""async () => {
            const pack = game.packs.get('cyphersystem.older-creatures');
            for (const [name, level] of [['Dragon', 1], ['Lich', 2]]) {
                const creature = await pack.getDocument(pack.index.getName(name)._id);
                await Actor.create({...game.actors.fromCompendium(creature), ownership: {default: level}});
            }
            await Actor.create({name: 'Innkeeper', type: 'npc', ownership: {default: 1}, system: {description: '<p>Friendly</p><p><strong>Secret:</strong> None</p>'}});
        }""")
        t.wait(600)
        for name, shown, hidden in (("Dragon", "Dragons are exceptionally territorial", "Motive"), ("Lich", "Motive", None), ("Innkeeper", "Secret", None)):
            npc = t.open_sheet(name)
            text = npc.inner_text()
            assert shown in text and not (hidden and ("Older edition" in text or hidden in text)), text
            t.shot(npc, "creature-player-" + name.lower())
            t.js("name => game.actors.getName(name).sheet.close()", name)
    t.check("players with limited permission only see the introduction of creatures", limited)

    def treat_other():
        t.js("() => { CONFIG.Dice.randomUniform = () => 0.03; }")  # rolls a 20
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        dialog = t.roll_dialog()
        assert "Tess has no wounds" in dialog.inner_text() and dialog.locator("button[type=submit]").is_disabled(), "wounds shown"
        dialog.locator("[name=patient]").select_option(label="Friend")
        t.wait()
        dialog.locator("label[for=treatment-moderate]").click()
        t.wait()
        t.shot(dialog, "player-treatment")
        dialog.locator("button[type=submit]").click()
        player.locator("#cypher-treatment").wait_for(state="detached")
        t.new_message(t.roll_dialog().locator("[data-action=roll]").first.click)
        player.locator(".remove-treated-wound:visible").last.click()
        t.wait(500)
        equal(friend_wounds(), 1)  # only owners can remove the wound
        gm.locator(".remove-treated-wound:visible").last.click()
        t.wait(600)
        equal(friend_wounds(), 0)
    t.check("treat another player's character", treat_other)

    def teen():
        teena = t.page.locator(".application.actor.pc").last
        t.js("game.actors.getName('Teena').sheet.render(true)")
        t.wait(800)
        t.open_tab(teena, "combat")
        teena.locator("[data-action=takeWound][data-severity=minor] .pc-label").click()
        t.wait()
        equal(t.js("game.actors.getName('Teena').system.teen.combat.wounds.minor.value"), 1)
        t.js("game.actors.getName('Teena').sheet.close({animate: false})")
        t.wait()
    t.check("wounds of a teen character", teen)

    def propose():
        gm.evaluate("game.cyphersystem.proposeIntrusion(game.actors.getName('Tess'))")
        player.locator(".accept-intrusion:visible").last.wait_for()
        t.wait()
        t.shot(player.locator(".chat-log .chat-message:visible").last, "player-intrusion")

    def accept():
        propose()
        assert "intrusion" in t.notifications(), "player not notified"
        equal(player.locator(".refuse-intrusion").count(), 0)
        player.locator(".accept-intrusion:visible").last.click()
        player.locator("#cypher-character-menu button", has_text="Friend").click()
        t.wait(900)
        equal((xp("Tess"), xp("Friend"), gm.locator(".accept-intrusion").count()), (2, 1, 0))
    t.check("accept a GM intrusion", accept)

    def description():
        t.js("game.actors.getName('Tess').items.getName('Rope').sheet.render(true)")
        item = player.locator(".application.item-sheet").last
        item.locator("prose-mirror").first.click()
        item.locator(".ProseMirror").first.wait_for()
        t.wait()
        player.keyboard.type("Fifty feet of rope.")
        item.locator(".window-header").click(position={"x": 60, "y": 10})
        t.wait(700)
        assert "Fifty feet" in t.js("game.actors.getName('Tess').items.getName('Rope').system.description"), "not saved"
        assert "Fifty feet" in item.inner_text(), "not displayed"
        t.js("game.actors.getName('Tess').items.getName('Rope').sheet.close({animate: false})")
    t.check("edit an item description", description)

    def notes():
        t.js("game.actors.getName('Tess').update({'system.notes': '<p>First line</p><p>Second line</p>'})")
        t.wait()
        t.open_tab(sheet, "notes")
        editor = sheet.locator(".tab.notes prose-mirror")
        t.shot(sheet, "player-notes")
        editor.locator("p").first.click(position={"x": 2, "y": 8})
        editor.locator(".ProseMirror").first.wait_for()
        t.wait()
        player.keyboard.type("My ")
        t.shot(sheet, "player-notes-editing")
        t.wait(2300)
        for page in (player, gm):  # saved while still typing
            assert "My First" in page.evaluate("game.actors.getName('Tess').system.notes"), "not saved automatically"
        equal(editor.locator(".ProseMirror").count() > 0, True)
        t.open_tab(sheet, "combat")
        t.wait(600)
        t.open_tab(sheet, "notes")
        # Below the text, the cursor is at the end
        editor.click(position={"x": 200, "y": editor.bounding_box()["height"] - 30})
        editor.locator(".ProseMirror").first.wait_for()
        t.wait()
        player.keyboard.type("!")
        t.open_tab(sheet, "combat")
        t.wait(600)
        equal(t.js("game.actors.getName('Tess').system.notes"), "<p>My First line</p><p>Second line!</p>")
        t.open_tab(sheet, "notes")
        assert "Second line!" in editor.inner_text(), "not displayed"

        # Closing the sheet saves the text too
        editor.locator("p").first.click(position={"x": 2, "y": 8})
        editor.locator(".ProseMirror").first.wait_for()
        t.wait()
        player.keyboard.type("Oh ")
        sheet.locator(".window-header [data-action=close]").click()
        t.wait(700)
        assert "Oh My First" in t.js("game.actors.getName('Tess').system.notes"), "not saved when closing"
        t.open_sheet("Tess")
    t.check("click anywhere in the notes to edit them", notes)

    # Classic rules
    t.page = gm
    t.set_edition(False)
    t.reload()
    t.open_chat()

    def classic_sheet():
        classic = t.open_sheet("Tess", "combat")
        t.shot(classic, "classic-combat-tab")
        equal(classic.locator("[data-action=takeWound], [data-action=treatment], [data-defense]").count(), 0)
    t.check("classic combat tab", classic_sheet)

    t.page = player
    t.reload()
    t.open_chat()

    def refuse():
        propose()
        player.locator(".refuse-intrusion:visible").last.click()
        t.wait(900)
        equal((xp("Tess"), gm.locator(".refuse-intrusion").count()), (1, 0))
    t.check("refuse a GM intrusion with the classic rules", refuse)


run(test)
