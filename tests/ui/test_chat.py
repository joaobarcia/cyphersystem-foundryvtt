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
            {name: 'Battleaxe', type: 'attack', img: 'icons/svg/sword.svg', system: {description: '<p>A heavy blade.</p>', basic: {type: 'medium weapon', damage: 4, range: 'long range'}}}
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
    picture = lambda message: message.locator(".roll-card-title > img").get_attribute("src")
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
        equal(picture(message), "icons/svg/sword.svg")
        equal(message.locator(".roll-card-note").first.inner_text(), "Medium weapon, hindered, long range")
        equal(message.locator(".chat-card-item-description").is_visible(), False)
        message.get_by_text("Description", exact=True).click()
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

    text = lambda message: message.locator(".roll-card-text").inner_text()
    title = lambda message: message.locator(".roll-card-title").inner_text().strip()

    def item_descriptions():
        t.js("""game.actors.getName('Tess').createEmbeddedDocuments('Item', [
            {name: 'Frenzy', type: 'ability', system: {description: '<p>Rage.</p>', basic: {cost: '1', pool: 'Might'}}},
            {name: 'Adhesion Bomb', type: 'cypher', system: {basic: {level: '1d6 + 2'}}},
            {name: 'Bolts', type: 'ammo', system: {basic: {quantity: 5}}},
            {name: 'Fireball', type: 'ability', system: {settings: {general: {sorting: 'Spell'}}}}
        ])""")
        notes = {}
        for name in ["Battleaxe", "Frenzy"]:
            message = last_message(lambda: t.js("""async name => {
                const cards = await import('/systems/cyphersystem/module/utilities/chat-cards.js');
                await ChatMessage.create({content: await cards.chatCardItem(game.actors.getName('Tess').items.getName(name))});
            }""", name), f"chat-item-{name}")
            notes[title(message)] = message.locator(".roll-card-note").inner_text()
        equal(notes, {"Battleaxe": "Attack, medium weapon, 4 points of damage, long range", "Frenzy": "Ability, 1 Might point"})
        equal(message.locator(".chat-card-item-description").inner_text().strip(), "Rage.")
    t.check("item descriptions", item_descriptions)

    def sheet_messages():
        sheet = t.open_sheet("Tess")
        item = lambda name, action: t.js("""([name, action]) => {
            const sheet = game.actors.getName('Tess').sheet;
            const row = document.createElement('li');
            row.className = 'item';
            row.dataset.itemId = game.actors.getName('Tess').items.getName(name).id;
            const button = document.createElement('a');
            row.append(button);
            sheet.options.actions[action].call(sheet, new Event('click'), button);
        }""", [name, action])
        t.js("() => { CONFIG.Dice.randomUniform = () => 0.5; }")
        message = last_message(lambda: item("Adhesion Bomb", "rollForLevel"), "chat-level")
        equal((title(message), outcome(message), picture(message)), ("Adhesion Bomb", ["Level 5"], t.js("game.actors.getName('Tess').items.getName('Adhesion Bomb').img")))
        message = last_message(lambda: item("Fireball", "castSpell"), "chat-spell")
        equal((title(message), picture(message)), ("Fireball", t.js("game.actors.getName('Tess').items.getName('Fireball').img")))
        assert "to cast Fireball" in text(message), text(message)
        t.js("game.actors.getName('Tess').sheet.close({animate: false})")
    t.check("level of an item and spell", sheet_messages)

    def regain():
        before = t.js("game.actors.getName('Tess').system.pools.might.value")
        message = roll(20, title="Bash", poolPointCost=3)
        message = last_message(message.locator(".regain-points").click, "chat-regain")
        equal((title(message), outcome(message)), ("Points Regained", ["Might points 2"]))
        equal(t.js("game.actors.getName('Tess').system.pools.might.value"), before)
    t.check("regain points", regain)

    def macros():
        t.js("""async () => {
            window.macro = await Macro.create({name: 'Crossbow', type: 'script', command: ''});
            await game.actors.getName('Tess').update({'system.basic.xp': 4, 'system.pools.additional.value': 5, 'system.pools.additional.edge': 1,
                'system.settings.general.additionalPool': {active: true, hasEdge: true, label: 'Luck'}});
        }""")
        use = lambda code: lambda: t.js("""async code => {
            const scripting = await import('/systems/cyphersystem/module/macros/macros-scripting.js');
            const tess = game.actors.getName('Tess');
            const data = {actorUuid: tess.uuid, macroUuid: window.macro.uuid, pool: 'Pool', poolPointCost: 3};
            await new foundry.utils.AsyncFunction('scripting', 'tess', 'data', code)(scripting, tess, data);
        }""", code)
        message = last_message(use("await scripting.useAmmo(tess.items.getName('Bolts').uuid, 1, data)"), "chat-ammo")
        equal((title(message), outcome(message)), ("Crossbow", ["Bolts left 4"]))
        equal(outcome(last_message(use("await scripting.payXP(1, data)"), "chat-xp")), ["XP left 3"])
        message = last_message(use("await scripting.payCostWithAdditionalPool(false, true, data)"), "chat-fourth-pool")
        equal(outcome(message), ["Luck points 2"])
        message.locator("summary").click()
        equal(message.locator(".roll-card-detail").all_inner_texts(), ["Base cost\n3", "Edge\n1"])
    t.check("macros for ammo, XP, and an additional Pool", macros)

    def task_difficulty():
        def calculate(kind):
            t.js("""kind => game.cyphersystem.calculateAttackDifficulty(4, 0, kind, true, 0, true, 0, 0, 0, 0, false, false, 0,
                false, false, false, 0, 1, '<b>Rain</b>', 0, '', 0, '', '', '', '', '', '', '', true, 0)""", kind)
        message = last_message(lambda: calculate(0), "chat-difficulty")
        equal((title(message), outcome(message)), ("Task Difficulty", ["Difficulty 5"]))
        message.locator("summary").click()
        t.shot(message, "chat-difficulty-details")
        rows = message.locator(".roll-card-detail").all_inner_texts()
        equal(len(rows), 5)
        assert "<b>Rain</b>" in rows[-1], rows
        message = last_message(lambda: calculate(2), "chat-difficulty-vague")
        equal((title(message), message.locator(".roll-card-numbers").count()), ("Task Difficulty", 0))
        t.js("game.settings.set('cyphersystem', 'rollDifficulty', -1)")
    t.check("task difficulty", task_difficulty)

    def identification():
        message = last_message(lambda: t.js("""async () => {
            const cards = await import('/systems/cyphersystem/module/utilities/chat-cards.js');
            const tess = game.actors.getName('Tess');
            await tess.items.getName('Adhesion Bomb').update({'system.basic.identified': false});
            await ChatMessage.create({content: await cards.chatCardMarkItemIdentified(tess, tess.items.getName('Adhesion Bomb'))});
        }"""), "chat-identify")
        message.locator(".confirm").click()
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Adhesion Bomb').system.basic.identified"), True)
    t.check("identification", identification)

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
