"""Players give items to the characters of others, whose sheets they can only observe."""

from harness import equal, run


def test(t):
    gm = t.login("Gamemaster")
    t.set_edition(True)
    t.js("""async () => {
        const pat = await User.create({name: 'Pat', role: 1});
        const quinn = await User.create({name: 'Quinn', role: 1});
        const tess = await Actor.create({name: 'Tess', type: 'pc', ownership: {default: 2, [pat.id]: 3}});
        const moss = await Actor.create({name: 'Moss', type: 'pc', ownership: {default: 2, [quinn.id]: 3}});
        await tess.createEmbeddedDocuments('Item', [
            {name: 'Rope', type: 'equipment', system: {settings: {general: {sorting: 'EquipmentTwo'}}}},
            {name: 'Torch', type: 'equipment', system: {basic: {quantity: 5}}},
            {name: 'Used up', type: 'equipment', system: {basic: {quantity: 0}}},
            {name: 'Sword', type: 'attack', system: {favorite: true}, flags: {cyphersystem: {tags: ['abc']}}},
            {name: 'Odd <b>Coin</b>', type: 'oddity'},
            {name: 'Climbing', type: 'skill'}
        ]);
        await tess.update({'system.settings.equipment.oddities.active': true, 'system.settings.equipment.equipmentTwo.active': true});
        await moss.createEmbeddedDocuments('Item', [{name: 'Torch', type: 'equipment', system: {basic: {quantity: 2}}}, {name: 'Lute', type: 'equipment'}]);
    }""")
    t.reload()
    player = t.login("Pat")
    t.open_chat()
    items = lambda name: gm.evaluate("name => Object.fromEntries(game.actors.getName(name).items.map(i => [i.name, i.system.basic.quantity ?? 1]))", name)
    last = lambda: gm.evaluate("() => { const e = document.createElement('div'); e.innerHTML = game.messages.contents.at(-1).content; return e.querySelector('.roll-card-text').textContent.trim(); }")
    notified = lambda page, text: page.locator("#notifications .notification", has_text=text).last.wait_for()

    def give(action):
        """The GM gets a message, which the players don't see."""
        count = gm.evaluate("game.messages.size")
        action()
        gm.wait_for_function("n => game.messages.size > n", arg=count)
        t.wait(500)
        equal([page.evaluate("game.messages.contents.at(-1).visible") for page in (gm, player, quinn)], [True, False, False])

    quinn = t.login("Quinn")
    t.page = player
    tess = t.open_sheet("Tess", "items")
    player.evaluate("game.actors.getName('Tess').sheet.setPosition({left: 0, top: 0})")

    def entries(name):
        player.wait_for_function("!document.querySelector('#context-menu')")
        tess.locator("li.item", has_text=name).first.click(button="right")
        t.wait(300)
        return player.locator("#context-menu .context-item")

    def from_menu():
        entries("Rope").filter(has_text="Give to").click()
        menu = player.locator("#cypher-character-menu")
        equal([menu.locator("b").inner_text(), menu.locator("button").all_inner_texts()], ["Give Rope to", ["Moss"]])
        t.shot(player.locator("body"), "give-menu")
        give(menu.locator("button").click)
        t.wait()
        equal(["Rope" in items("Tess"), items("Moss")["Rope"], last()], [False, 1, "Tess gave Rope to Moss."])
        for page in (player, quinn):
            notified(page, "Tess gave Rope to Moss.")
        equal(gm.evaluate("game.actors.getName('Moss').items.getName('Rope').system.settings.general.sorting"), "Equipment")
        # The sheet of the other character doesn't open
        equal(player.evaluate("game.actors.getName('Moss').sheet.rendered"), False)
        gm.evaluate("() => { ui.sidebar.expand(); ui.sidebar.changeTab('chat', 'primary'); }")
        t.wait()
        t.shot(gm.locator("#chat .chat-message").last, "give-message")
    t.check("give an item with its menu", from_menu)

    def quantity():
        entries("Torch").filter(has_text="Give to").click()
        player.locator("#cypher-character-menu button").click()
        dialog = player.locator(".cypher-dialog")
        dialog.locator("[name=quantity]").fill("3")
        t.shot(dialog, "give-quantity")
        give(dialog.locator("[data-action=give]").click)
        t.wait()
        equal([items("Tess")["Torch"], items("Moss")["Torch"], last()], [2, 5, "Tess gave 3 × Torch to Moss."])
    t.check("give some of them", quantity)

    def not_possible():
        equal(entries("Used up").filter(has_text="Give to").count(), 0)
        player.keyboard.press("Escape")
        t.open_tab(tess, "skills")
        equal(entries("Climbing").filter(has_text="Give to").count(), 0)
        player.keyboard.press("Escape")
        # Only owners can give items, also if someone asks the GM directly
        before = [items("Tess"), items("Moss")]
        player.evaluate("""() => {
            const [tess, moss] = ['Tess', 'Moss'].map(name => game.actors.getName(name));
            const send = (data) => game.socket.emit('system.cyphersystem', {operation: 'moveItem', userId: game.user.id, quantity: 1, ...data});
            send({itemUuid: moss.items.getName('Lute').uuid, actorUuid: tess.uuid});
            send({itemUuid: tess.items.getName('Torch').uuid, actorUuid: moss.uuid, quantity: 9});
        }""")
        t.wait(800)
        equal([items("Tess"), items("Moss")], before)
    t.check("other items stay", not_possible)

    def drop():
        player.evaluate("""async () => {
            const sheet = game.actors.getName('Moss').sheet;
            await sheet.render({force: true, position: {left: 760, top: 0}});
            sheet.changeTab('skills', 'primary');
        }""")
        t.wait(600)
        # The list for oddities isn't active yet
        equal(gm.evaluate("game.actors.getName('Moss').system.settings.equipment.oddities.active"), False)
        moss = player.locator("[id*='" + player.evaluate("game.actors.getName('Moss').id") + "'].application")
        for tab, name in (("combat", "Sword"), ("items", "Coin")):
            t.open_tab(tess, tab)
            give(lambda: tess.locator("li.item", has_text=name).first.drag_to(moss.locator(".window-content")))
            moss.locator(".tab.active li.item.dropped", has_text=name).wait_for()
            equal([name, any(name in item for item in items("Tess")), any(name in item for item in items("Moss"))], [name, False, True])
        equal(last(), "Tess gave Odd <b>Coin</b> to Moss.")
        notified(player, "Tess gave Odd <b>Coin</b> to Moss.")
        equal(gm.evaluate("(() => { const sword = game.actors.getName('Moss').items.getName('Sword'); return [sword.system.favorite, sword.flags.cyphersystem?.tags ?? null]; })()"), [False, None])
        t.shot(player.locator("body"), "give-drop")
        # Not the items of others, and not skills
        before = [items("Tess"), items("Moss")]
        t.open_tab(tess, "skills")
        tess.locator("li.item", has_text="Climbing").first.drag_to(moss.locator(".window-content"))
        moss.locator("li.item", has_text="Lute").first.drag_to(tess.locator(".window-content"))
        t.wait(800)
        equal(items("Tess")["Climbing"], 1)
        equal("Climbing" in items("Moss"), False)
        equal(items("Moss"), before[1])
    t.check("drop an item on a sheet", drop)

    def without_gm():
        player.evaluate("Object.defineProperty(game.users, 'activeGM', {get: () => null, configurable: true})")
        t.open_tab(tess, "items")
        entries("Torch").filter(has_text="Give to").click()
        player.locator("#cypher-character-menu button").click()
        player.locator("#notifications", has_text="A GM has to be online").wait_for()
        equal(items("Tess")["Torch"], 2)
    t.check("a GM has to be online", without_gm)

    def settings():
        keys = "() => [...document.querySelectorAll('[data-category=system] [name^=\\'cyphersystem.\\'], [data-category=system] [data-key^=\\'cyphersystem.\\']')].map(e => (e.name || e.dataset.key).split('.')[1])"
        for page, expected in ((gm, True), (player, False)):
            page.evaluate("async () => { const {SettingsConfig} = foundry.applications.settings; await new SettingsConfig().render({force: true}); }")
            t.wait(600)
            found = page.evaluate(keys)
            equal([key in found for key in ("sheetCustomizationMenu", "showGMBar")], [expected, expected])
        t.shot(player.locator("#settings-config"), "settings-player")
        return found
    t.check("players don't see settings that are for the GM", settings)


run(test)
