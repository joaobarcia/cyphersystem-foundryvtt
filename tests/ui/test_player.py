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
        t.dialog().locator("button[data-action=shield]").click()
        t.wait(600)
        equal(t.js("game.actors.getName('Tess').items.getName('Buckler').system.shield.minor.value"), 1)
    t.check("block with a shield", shield)

    def treat_self():
        sheet.locator("[data-action=takeWound][data-severity=minor] .pc-label").click()
        t.wait()
        equal(t.wounds(), [1, 0, 0])
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        t.dialog().locator("button[data-action=quick]").click()
        t.wait(600)
        equal(t.wounds(), [0, 0, 0])
    t.check("take and treat a wound", treat_self)

    def treat_other():
        t.js("() => { CONFIG.Dice.randomUniform = () => 0.03; }")  # rolls a 20
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        dialog = t.dialog()
        dialog.locator("[name=patient]").select_option(label="Friend")
        dialog.locator("[name=severity]").select_option("moderate")
        t.new_message(dialog.locator("button[data-action=quick]").click)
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
        t.dialog().locator("button[data-action=apply]").click()
        t.wait(900)
        equal((xp("Tess"), xp("Friend"), gm.locator(".accept-intrusion").count()), (2, 1, 0))
    t.check("accept a GM intrusion", accept)

    def description():
        t.js("game.actors.getName('Tess').items.getName('Rope').sheet.render(true)")
        item = player.locator(".application.item-sheet").last
        item.locator("prose-mirror").first.hover()
        t.wait(300)
        item.locator("prose-mirror button.toggle").first.click()
        item.locator(".ProseMirror").first.click()
        player.keyboard.type("Fifty feet of rope.")
        item.locator("prose-mirror button[data-action=save]").first.click()
        t.wait(700)
        assert "Fifty feet" in t.js("game.actors.getName('Tess').items.getName('Rope').system.description"), "not saved"
        assert "Fifty feet" in item.inner_text(), "not displayed"
    t.check("edit an item description", description)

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
