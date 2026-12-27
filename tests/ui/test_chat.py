"""Chat messages of rolls."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js("""async () => {
        ui.sidebar.expand();
        ui.sidebar.changeTab('chat', 'primary');
        const tess = await Actor.create({name: 'Tess', type: 'pc', system: {
            basic: {effort: 2}, pools: {might: {value: 20, max: 20, edge: 1}}
        }});
        await tess.createEmbeddedDocuments('Item', [
            {name: 'Battleaxe', type: 'attack', img: 'icons/svg/sword.svg', system: {description: '<p>A heavy blade.</p>', basic: {type: 'medium weapon', damage: 4}}}
        ]);
    }""")

    def roll(die, **data):
        """Make a roll with this result on the die and return the message."""
        t.js("die => { CONFIG.Dice.randomUniform = () => 1 - (die - 0.5) / 20; }", die)
        t.new_message(lambda: t.js("""data => {
            const tess = game.actors.getName('Tess');
            game.cyphersystem.rollEngineMain({
                actorUuid: tess.uuid, itemID: tess.items.getName(data.item)?.id, pool: 'Might', skipDialog: true, ...data
            });
        }""", data))
        message = page.locator(".chat-log .chat-message:visible").last
        t.shot(message, f"chat-{die}-{len(data)}")
        return message

    def outcome(message):
        return message.locator(".roll-card-numbers > div").evaluate_all("list => list.map(e => e.firstChild.textContent + ' ' + e.lastChild.textContent)")

    icon = lambda message: message.locator(".roll-card-title > i").get_attribute("class")
    results = lambda message: message.locator(".roll-card-result").all_inner_texts()

    def task():
        message = roll(15, title="Climbing", skillLevel=1, assets=1)
        equal(outcome(message), ["Rolled 15", "Beats difficulty 7"])
        equal(message.locator(".roll-card-title").inner_text().strip(), "Climbing")
        equal(message.locator(".dice-roll").is_visible(), False)
        equal(message.locator(".roll-card-detail").first.is_visible(), False)
        message.locator("summary").click()
        equal(message.locator(".roll-card-detail").all_inner_texts(), ["Trained\n+1", "Assets\n+1"])
        t.shot(message, "chat-details")
    t.check("task", task)

    def attack():
        message = roll(12, title="Attack: Battleaxe", item="Battleaxe", damage=4, effortDamage=1)
        equal(outcome(message), ["Rolled 12", "Beats difficulty 4", "Deals damage 7"])
        message.locator(".chat-description").click()
        t.wait(600)
        equal(message.locator(".chat-card-item-description").inner_text().strip(), "A heavy blade.")
        t.shot(message, "chat-description")
    t.check("attack", attack)

    def large_damage():
        message = roll(17, title="Attack: Heavy blaster rifle", damage=6, effortDamage=2, effortToEase=0, assets=2, skillLevel=2)
        equal(outcome(message), ["Rolled 17", "Beats difficulty 9", "Deals damage 13"])
        box = message.locator(".roll-card-numbers")
        assert box.evaluate("e => e.scrollWidth <= e.clientWidth"), "too wide"
        t.shot(message, "chat-large")
    t.check("large numbers fit", large_damage)

    def effects():
        message = roll(18, title="Attack", damage=4)
        equal((outcome(message), results(message)), (["Rolled 18", "Beats difficulty 6", "Deals damage 6"], ["Includes +2 damage"]))
        message = roll(19, title="Attack", damage=4)
        equal((outcome(message)[-1], results(message)), ("Deals damage 4", ["Minor Effect or +3 Points of Damage"]))
        equal(results(roll(20, title="Lore")), ["Major Effect"])
        equal(results(roll(1, title="Lore")), ["GM Intrusion!"])
    t.check("special effects", effects)

    def known_difficulty():
        message = roll(13, title="Attack", damage=4, baseDifficulty=4, assets=1)
        equal((outcome(message), results(message)), (["Rolled 13", "Beats difficulty 5", "Deals damage 4"], ["Success!"]))
        message = roll(5, title="Attack", damage=4, baseDifficulty=4, assets=1)
        equal((outcome(message), results(message)), (["Rolled 5", "Beats difficulty 2"], ["Failure!"]))
    t.check("known difficulty", known_difficulty)

    def pay():
        message = roll(10, title="Bash", poolPointCost=3, skipRoll=True)
        equal(outcome(message), ["Might points 2"])
        equal(message.locator(".reroll-stat").count(), 0)
    t.check("pay without a roll", pay)

    def reroll():
        message = roll(8, title="Climbing", assets=1)
        t.js("() => { CONFIG.Dice.randomUniform = () => 0.5; }")
        t.new_message(message.locator(".reroll-stat").click)
        message = page.locator(".chat-log .chat-message:visible").last
        equal(message.locator(".roll-card-note").inner_text(), "Reroll")
        assert outcome(message)[0] != "Rolled 8", "same roll"
    t.check("reroll", reroll)

    def last_message(action, name):
        t.new_message(action)
        t.wait()
        message = page.locator(".chat-log .chat-message:visible").last
        t.shot(message, name)
        return message

    def dice():
        t.js("() => { CONFIG.Dice.randomUniform = () => 0.5; }")
        message = last_message(lambda: t.js("game.cyphersystem.diceRollMacro('d6', game.actors.getName('Tess'))"), "chat-dice")
        equal((message.locator(".roll-card-title").inner_text().strip(), outcome(message)), ("1d6 Roll", ["Rolled 3"]))
        equal((icon(message), message.locator("details").count()), ("fa-light fa-dice-d6", 0))
        message = last_message(lambda: t.js("game.cyphersystem.diceRollMacro('2d6', game.actors.getName('Tess'))"), "chat-dice-2")
        equal((outcome(message), message.locator("details").count()), (["Rolled 6"], 1))
        message = last_message(message.locator(".reroll-dice-roll").click, "chat-dice-reroll")
        equal(outcome(message), ["Rolled 6"])
    t.check("dice rolls", dice)

    def recovery():
        t.js("game.actors.getName('Tess').update({'system.combat.wounds.minor.value': 1})")
        message = last_message(lambda: t.js("""async () => {
            const actions = await import('/systems/cyphersystem/module/utilities/new-cypher-actions.js');
            await actions.takeRecovery(game.actors.getName('Tess'), 'tenMinutes', false);
        }"""), "chat-recovery")
        equal((message.locator(".roll-card-note").inner_text(), outcome(message)), ("Ten-minutes", ["Recovers points 4"]))
        equal(icon(message), "fas fa-heart")
        equal(message.locator(".roll-card-text").all_inner_texts(), ["Wounds removed: 1 Minor."])
        message = last_message(message.locator(".reroll-recovery").click, "chat-recovery-reroll")
        equal((outcome(message), message.locator(".roll-card-note").count()), (["Recovers points 4"], 0))
    t.check("recovery", recovery)

    def rally():
        t.js("game.actors.getName('Tess').update({'system.combat.wounds.minor.value': 1})")
        message = last_message(lambda: t.js("""async () => {
            const actions = await import('/systems/cyphersystem/module/utilities/new-cypher-actions.js');
            await actions.rally(game.actors.getName('Tess'), 'minor');
        }"""), "chat-rally")
        equal(icon(message), "fas fa-hand-fist")
        equal(message.locator(".roll-card-text").inner_text(), "Tess rallies: Minor wound removed for 2 Might points.")
    t.check("rally", rally)

    def block():
        message = roll(14, title="Block", defense="block", baseDifficulty=3)
        equal(results(message), ["Success!"])
        button = message.locator(".blocked-wound").bounding_box()
        assert button["y"] < message.locator("summary").bounding_box()["y"], "button not above the details"
        middle = lambda box: box["x"] + box["width"] / 2
        assert abs(middle(button) - middle(message.locator(".roll-card").bounding_box())) < 2, "button not centered"
        equal(icon(message), "fas fa-shield")
        t.shot(message, "chat-block")
        equal(icon(roll(9, title="Dodge", defense="dodge")), "fas fa-person-running")
        equal(icon(roll(9, title="Initiative", initiativeRoll=True)), "fas fa-swords")
        equal(roll(9, title="Climbing").locator(".roll-card-title > i").count(), 0)
    t.check("block", block)

    def token_roll():
        t.js("""async () => {
            await game.settings.set('cyphersystem', 'itemMacrosUseAllInOne', false);
            await Actor.create({name: 'Wolf', type: 'npc'});
            CONFIG.Dice.randomUniform = () => 1 - 12.5 / 20;
        }""")
        message = last_message(lambda: t.js("game.cyphersystem.selectedTokenRollMacro(game.actors.getName('Wolf'))"), "chat-token")
        equal(outcome(message), ["Rolled 13", "Beats difficulty 4"])
    t.check("roll of an NPC", token_roll)

    def private():
        t.js("""async () => {
            await ChatMessage.deleteDocuments([], {deleteAll: true});
            const lee = await User.create({name: 'Lee', role: 1});
            await game.actors.getName('Tess').update({ownership: {[lee.id]: 3}});
            await game.settings.set('core', 'messageMode', 'gm');
        }""")
        roll(14, title="Secret")
        t.js("game.settings.set('core', 'messageMode', 'public')")
        t.login("Lee")
        text = lambda: t.js("[...document.querySelectorAll('.chat-log .chat-message')].map(e => e.textContent).join(' ')")
        assert "Secret" not in text(), text()

        # The player who makes a blind roll doesn't see the result
        t.js("""async () => {
            await game.settings.set('core', 'messageMode', 'blind');
            const tess = game.actors.getName('Tess');
            await game.cyphersystem.rollEngineMain({actorUuid: tess.uuid, pool: 'Might', title: 'Blind', skipDialog: true});
        }""")
        t.wait(1000)
        assert "Beats difficulty" not in text(), text()
    t.check("private rolls stay hidden", private)


run(test)
