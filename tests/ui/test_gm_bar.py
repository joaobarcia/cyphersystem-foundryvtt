"""The buttons of the GM above the list of players: random items, intrusions, and Horror Mode."""

from harness import equal, run
from windows import prepare


def test(t):
    page = prepare(t)
    t.js("""async () => {
        await User.create({name: 'Friend', role: 1});
        await game.actors.getName('Tess').update({ownership: {default: 3}});
    }""")
    bar = page.locator("#cypher-bar")
    window = page.locator("#loot")
    ranges = lambda: t.js("['globalGMIRange', 'useGlobalGMIRange'].map(key => game.settings.get('cyphersystem', key))")
    tess = lambda: t.js("game.actors.getName('Tess').items.filter(i => i.type == 'cypher').map(i => i.name)")
    tess_of = lambda user: user.evaluate("game.actors.getName('Tess').items.map(i => i.name)")
    horror = bar.locator("button", has_text="Horror Mode")

    def roll(die):
        t.js("die => { CONFIG.Dice.randomUniform = () => 1 - (die - 0.5) / 20; }", die)
        t.new_message(lambda: t.js("() => { game.cyphersystem.rollEngineMain({actorUuid: game.actors.getName('Tess').uuid, pool: 'Might', skipDialog: true}); }"))
        t.wait(400)

    def buttons():
        bar.wait_for()
        equal(bar.locator("button").all_inner_texts(), ["GM Tools", "Offer Cypher", "Propose Intrusion", "Generate Loot", "Target Difficulty", "Horror Mode"])
        # Not part of the controls, which change with the chosen layer
        equal(bar.evaluate("bar => [!!bar.closest('#scene-controls'), bar.nextElementSibling.id]"), [False, "players"])
        t.shot(bar, "gm-bar")
        bar.locator(".gm-bar-header").click()
        t.wait()
        equal(bar.locator("button").all_inner_texts(), ["GM Tools"])
        t.reload()
        equal(bar.locator("button").count(), 1)
        page.mouse.move(750, 400)
        t.wait(1000)
        opacity = lambda: float(bar.evaluate("bar => getComputedStyle(bar).opacity"))
        assert opacity() < 0.8, opacity()
        t.shot(bar, "gm-bar-closed")
        bar.hover()
        t.wait(1000)
        equal(opacity(), 1)
        bar.locator(".gm-bar-header").click()
        t.wait()
        equal(bar.locator("button").count(), 6)
        page.mouse.move(750, 400)
        t.wait(1000)
        equal(opacity(), 1)
    t.check("the panel opens and closes", buttons)

    def difficulty():
        target = bar.locator("button", has_text="Target Difficulty")
        row = bar.locator(".gm-bar-row")
        saved = lambda: t.js("['rollDifficulty', 'persistentRollDifficulty'].map(key => Number(game.settings.get('cyphersystem', key)))")
        equal(row.count(), 0)
        target.click()
        t.wait()
        row.locator("button").last.click()
        t.wait()
        equal(saved(), [4, 1])
        equal(row.inner_text().split(), ["Rolls", "succeed", "against", "level", "4"])
        t.shot(bar, "gm-bar-difficulty")
        for die, result in ((12, True), (11, False)):
            roll(die)
            text = t.js("(() => { const e = document.createElement('div'); e.innerHTML = game.messages.contents.at(-1).flavor; return e.textContent; })()")
            equal([die, "Success" in text], [die, result])
        equal(saved(), [4, 1])
        target.click()
        t.wait()
        equal([row.count(), saved()], [0, [-1, 0]])
        roll(12)
        assert "Success" not in t.js("game.messages.contents.at(-1).flavor")
    t.check("target difficulty", difficulty)

    def intrusion():
        t.js("""async () => {
            for (const name of ['Blagden Presley', 'Gnashia', 'Moss', 'Kaltara of the Long Name']) await Actor.create({name, type: 'pc', ownership: {default: 3}});
        }""")
        propose = bar.locator("button", has_text="Propose Intrusion")
        menu = page.locator("#cypher-character-menu")
        # The button and a click elsewhere close it
        for close in (propose.click, lambda: page.mouse.click(750, 300)):
            propose.click()
            menu.wait_for()
            close()
            equal(menu.count(), 0)
        propose.click()
        equal(menu.locator("button").all_inner_texts(), ["Blagden Presley", "Gnashia", "Kaltara of the Long Name", "Moss", "Tess"])
        t.shot(page.locator("body"), "gm-bar-intrusion")
        t.new_message(menu.locator("button", has_text="Tess").click)
        assert "Tess" in t.js("game.messages.contents.at(-1).content")
        equal(menu.count(), 0)
        # Accepting it gives another character an XP too
        xp = lambda: t.js("['Tess', 'Moss', 'Gnashia'].map(name => game.actors.getName(name).system.basic.xp)")
        before = xp()
        page.evaluate("() => { ui.sidebar.changeTab('chat', 'primary'); ui.sidebar.expand(); }")
        t.wait(600)
        page.locator("#chat .accept-intrusion").last.click()
        assert "additional XP" in menu.locator("b").inner_text()
        equal(menu.locator("button").all_inner_texts(), ["Blagden Presley", "Gnashia", "Kaltara of the Long Name", "Moss"])
        t.shot(page.locator("body"), "intrusion-xp")
        menu.locator("button", has_text="Moss").click()
        t.wait(800)
        equal(xp(), [before[0] + 1, before[1] + 1, before[2]])
        # The other tests only have one character
        t.js("async () => { for (const name of ['Blagden Presley', 'Gnashia', 'Moss', 'Kaltara of the Long Name']) await game.actors.getName(name).delete(); }")
    t.check("propose an intrusion", intrusion)

    def items():
        bar.locator("button", has_text="Generate Loot").click()
        window.wait_for()
        names = lambda: window.locator(".loot-item b").all_inner_texts()

        powers = window.locator(".loot-powers label")
        chosen = lambda: window.locator(".loot-powers input:checked + label").all_inner_texts()

        def choose(*labels, power=None):
            """Turn on only these kinds."""
            kinds = window.locator("input[name=kinds] + label")
            for label in kinds.all_inner_texts():
                button = kinds.filter(has_text=label)
                if button.evaluate("label => label.control.checked") != (label.strip() in labels):
                    button.click()
                    t.wait(150)
            if power:
                for name in ("All", power):
                    powers.filter(has_text=name).click()
                    t.wait(150)

        choose("Manifest")
        equal(chosen(), ["All"])
        for name, expected in (("Low", ["Low"]), ("High", ["Low", "High"]), ("Low", ["High"]), ("High", ["All"]), ("Medium", ["Medium"]), ("All", ["All"]),
                               ("Low", None), ("Medium", None), ("Advanced", None), ("High", ["Low", "Medium", "Advanced", "High"]), ("Ultra", ["All"])):
            powers.filter(has_text=name).click()
            t.wait(150)
            if expected:
                equal([name, chosen()], [name, expected])
        choose("Manifest", power="High")
        window.locator("[data-action=rollItems]").click()
        window.locator(".loot-item").wait_for()
        equal(window.locator(".loot-item small").all_inner_texts(), ["Cypher, manifest (high)"])
        before = tess()
        [name] = names()
        window.locator("[data-action=giveItems]").click()
        menu = page.locator("#cypher-character-menu")
        menu.wait_for()
        assert "cyphers" in menu.locator("small").first.inner_text()
        t.shot(page.locator("body"), "loot-give")
        menu.locator("button", has_text="Tess").click()
        t.wait(800)
        equal(sorted(tess()), sorted([*before, name]))
        # The window closes, and opens again without items, but with the same choices
        equal(window.count(), 0)
        bar.locator("button", has_text="Generate Loot").click()
        window.wait_for()
        equal([names(), chosen(), window.locator(".loot-actions button:disabled").count()], [[], ["High"], 2])

        # New items are added to the list
        for _ in range(3):
            window.locator("[data-action=changeAmount]").last.click()
            t.wait(200)
        total = 0
        for label, notes in (("Power boost", ["Cypher, power boost"]), ("Weapons", ["Weapon", "weapon"]), ("Armor", ["Armor", "armor", "Shield"]), ("Other", ["Equipment"])):
            choose(label)
            earlier = names()
            window.locator("[data-action=rollItems]").click()
            t.wait(600)
            total += 4
            equal([len(names()), names()[:total - 4]], [total, earlier])
            found = window.locator(".loot-item small").all_inner_texts()[-4:]
            assert all(any(text in note for text in notes) for note in found), [label, found]
        equal(len(set(names())), 16)
        choose()
        equal(window.locator("[data-action=rollItems]").is_disabled(), True)
        choose("Manifest", "Weapons", power="Low")
        powers.filter(has_text="Medium").click()
        t.wait()
        assert "Loot (16)" in window.inner_text()
        t.shot(window, "loot")
        window.locator(".loot-item a").first.hover()
        page.wait_for_function("document.querySelector('#tooltip.active')?.innerText.length > 40")
        t.wait()
        t.shot(page, "loot-tooltip")
        page.mouse.move(5, 5)
        window.locator("[data-action=removeItem]").first.click()
        t.wait()
        equal(len(names()), 15)
        window.locator("[data-action=removeAll]").click()
        t.wait()
        equal([names(), window.locator("[data-action=removeAll]").count()], [[], 0])
        # For the next test
        choose("Manifest", power="Low")
        window.locator("[data-action=changeAmount]").first.click()
        t.wait(200)
        window.locator("[data-action=rollItems]").click()
        t.wait(600)
        equal(len(names()), 3)
    t.check("generate loot", items)

    def claims():
        names = window.locator(".loot-item b").all_inner_texts()
        t.new_message(window.locator("[data-action=sendItems]").click)
        window.wait_for(state="detached")
        friend = t.login("Friend")
        message = friend.locator("#chat .chat-message").last
        friend.evaluate("() => { ui.sidebar.changeTab('chat', 'primary'); ui.sidebar.expand(); }")
        t.wait(600)
        equal(message.locator(".offered-item-name").all_inner_texts(), names)
        t.shot(message, "offered-items")
        # Twice at the same time only gives it once
        page.evaluate("async () => { await game.actors.getName('Tess').update({'system.settings.equipment.cyphers.active': false}); }")
        before = tess_of(friend)
        message.locator(".offered-item-claim button").first.evaluate("button => { button.click(); button.click(); }")
        friend.wait_for_function("game.messages.contents.at(-1).flags.cyphersystem.offeredItems[0].claimedBy == 'Tess'")
        t.wait(600)
        equal(sorted(tess_of(friend)), sorted([*before, names[0]]))
        # The sheet opens at the new item, which glows
        row = friend.locator(".application.actor .tab.active li.item.dropped", has_text=names[0])
        row.wait_for()
        t.shot(friend.locator("body"), "offered-items-sheet")
        equal([message.locator("button:text('Claim')").count(), message.locator(".offered-item-claim").first.inner_text()], [2, "Claimed by Tess"])
        t.shot(message, "offered-items-claimed")
        friend.close()
        t.page = page
        # The GM can also give them to a character. Without a choice, as there is only one.
        # The sheet is already open, at another tab, and the list is long
        t.js("""async () => {
            const actor = game.actors.getName('Tess');
            await actor.createEmbeddedDocuments('Item', Array.from({length: 40}, (_, i) => ({name: 'Aa ' + i, type: 'cypher', system: {basic: {type: [2, 0]}}})));
            await actor.sheet.render({force: true});
            actor.sheet.changeTab('skills', 'primary');
        }""")
        t.wait()
        page.locator("#chat .chat-message").last.locator(".offered-item-claim button").first.evaluate("button => button.click()")
        row = page.locator(".application.actor .tab.active li.item.dropped", has_text=names[1])
        row.wait_for()
        inside = row.evaluate("e => { const [row, tab] = [e, e.closest('.tab')].map(e => e.getBoundingClientRect()); return row.top >= tab.top && row.bottom <= tab.bottom; }")
        equal(inside, True)
        t.shot(page.locator(".application.actor"), "claim-scrolled")
        t.js("""async () => {
            const actor = game.actors.getName('Tess');
            await actor.sheet.close({animate: false});
            await actor.deleteEmbeddedDocuments('Item', actor.items.filter(i => i.name.startsWith('Aa ')).map(i => i.id));
        }""")
        assert names[1] in tess_of(page)
    t.check("players claim items in the chat", claims)

    def random_cypher():
        t.new_message(bar.locator("button", has_text="Offer Cypher").click)
        message = page.locator("#chat .chat-message").last
        equal([message.locator(".offered-item").count(), message.locator("button:text('Claim')").count()], [1, 1])
        equal(message.locator("details[open]").count(), 1)
        equal(t.js("async () => (await fromUuid(game.messages.contents.at(-1).flags.cyphersystem.offeredItems[0].uuid)).type"), "cypher")
        page.evaluate("() => { ui.sidebar.changeTab('chat', 'primary'); ui.sidebar.expand(); }")
        t.wait(600)
        t.shot(message, "random-cypher")
        # The GM chooses between several characters in a menu
        t.js("async () => { await Actor.create({name: 'Moss', type: 'pc', ownership: {default: 3}}); }")
        message.locator("button:text('Claim')").click()
        menu = page.locator("#cypher-character-menu")
        equal([menu.locator("b").inner_text(), menu.locator("button").all_inner_texts()], ["Claim for", ["Moss", "Tess"]])
        t.shot(page.locator("body"), "claim-menu")
        menu.locator("button", has_text="Moss").click()
        page.wait_for_function("game.messages.contents.at(-1).flags.cyphersystem.offeredItems[0].claimedBy == 'Moss'")
        equal([t.js("game.actors.getName('Moss').items.size"), page.locator("#cypher-character-menu").count()], [1, 0])
        t.wait(600)
        t.js("async () => { const moss = game.actors.getName('Moss'); await moss.sheet.close({animate: false}); await moss.delete(); }")
    t.check("give a random cypher", random_cypher)

    def genres():
        bar.locator("button", has_text="Generate Loot").click()
        window.wait_for()
        assert window.locator(".loot-genres").inner_text().startswith("Genres: All"), "genres"
        assert "as defined in Game Settings" in window.locator(".loot-genres").inner_text()
        t.js("async () => { await game.settings.set('cyphersystem', 'genres', ['dungeon-fantasy']); }")
        t.js("foundry.applications.instances.get('loot').render()")
        t.wait()
        assert window.locator(".loot-genres").inner_text().startswith("Genres: Fantasy ("), "genres"
        wrong = t.js("""async () => {
            const {LOOT_KINDS, randomLoot} = await import('/systems/cyphersystem/module/utilities/loot.js');
            const wrong = [];
            for (const kind in LOOT_KINDS) {
                for (const item of await randomLoot([kind], 300)) {
                    const genres = item.flags.cyphersystem?.genres ?? [];
                    if (genres.length && !genres.includes('dungeon-fantasy')) wrong.push(item.name);
                }
            }
            return wrong;
        }""")
        equal(wrong, [])
        # Science fiction has different items for its genres
        names = t.js("""async () => {
            const {chosenGenreNames} = await import('/systems/cyphersystem/module/utilities/genres.js');
            const packs = ['cyphers', 'equipment'].map(name => game.packs.get('cyphersystem.new-cypher-' + name));
            const result = [];
            for (const genres of [['space-opera'], ['hard-science-fiction', 'space-opera', 'postapocalypse'], ['epic-fantasy', 'superheroes']]) {
                await game.settings.set('cyphersystem', 'genres', genres);
                result.push(chosenGenreNames(packs));
            }
            return result;
        }""")
        equal(names, [["Space Opera"], ["Science Fiction"], ["Fantasy", "Superheroes"]])
        t.js("async () => { await game.settings.set('cyphersystem', 'genres', []); }")
        # Buttons that can't be used say why
        while window.locator("input[name=kinds]:checked").count():
            window.locator("input[name=kinds]:checked + label").first.click()
            t.wait(200)
        for action, tip in (("rollItems", "Choose at least one type first."), ("giveItems", "Roll some loot first."), ("sendItems", "Roll some loot first.")):
            button = window.locator(f"[data-action={action}]")
            equal([action, button.is_disabled()], [action, True])
            box = button.bounding_box()
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            t.wait(900)
            equal(page.locator("#tooltip").inner_text(), tip)
        t.shot(window, "loot-disabled")
        window.locator("header [data-action=close]").click()
    t.check("random items fit the chosen genres", genres)

    def tables():
        """Tables in descriptions have a button in the chat."""
        results = []
        for name, number in (("Image Projector", 11), ("Image Projector", 100), ("Knowledge Augmentation", 7), ("Teleporter", 96), ("Energy Blast", 16)):
            t.js("""async name => {
                const {chatCardItem} = await import('/systems/cyphersystem/module/utilities/chat-cards.js');
                const item = (await game.packs.get('cyphersystem.new-cypher-cyphers').getDocuments()).find(i => i.name == name);
                await ChatMessage.create({content: await chatCardItem(item)});
            }""", name)
            t.wait(400)
            button = page.locator("#chat .chat-message").last.locator("button.roll-table")
            equal(button.count(), 1)
            if number == 11:
                t.js("ui.sidebar.changeTab('chat', 'primary'); ui.sidebar.expand()")
                t.wait(600)
                button.scroll_into_view_if_needed()
                t.shot(page.locator("#chat .chat-message").last, "chat-table")
            t.js("number => { CONFIG.Dice.randomUniform = () => 1 - (number - 0.5) / 100; }", number)
            t.new_message(lambda: button.evaluate("button => button.click()"))
            if number == 11:
                t.wait(600)
                t.shot(page.locator("#chat .chat-message").last, "chat-table-result")
            results.append(t.js("(() => { const e = document.createElement('div'); e.innerHTML = game.messages.contents.at(-1).flavor; return e.querySelector('.roll-card-result').textContent.trim(); })()"))
        t.js("() => { CONFIG.Dice.randomUniform = () => Math.random(); }")
        assert results[0].startswith("Terrifying creature"), results
        equal(results[2:], ["Astronomy", "Interstellar, Ultra", "Electricity"])
        # Other descriptions have none
        t.js("html => { ChatMessage.create({content: html}); }", '<div class="chat-card-item-description"><ul><li>One</li><li>2 Two</li></ul></div>')
        t.wait(400)
        equal(page.locator("#chat .chat-message").last.locator("button.roll-table").count(), 0)
    t.check("roll on tables in the chat", tables)

    def powers():
        """Roughly as often as in the table."""
        count = t.js("""async () => {
            const {randomLoot} = await import('/systems/cyphersystem/module/utilities/loot.js');
            const count = {};
            for (let i = 0; i < 400; i++) {
                const power = (await randomLoot(['manifest'], 1))[0].flags.cyphersystem.power ?? 'none';
                count[power] = (count[power] ?? 0) + 1;
            }
            return count;
        }""")
        assert 130 < count["low"] < 230 and 90 < count["medium"] < 190, count
    t.check("chances of the powers", powers)

    def horror_mode():
        # Horror Mode replaces the ranges of characters, and they are back afterwards
        t.js("game.settings.set('cyphersystem', 'useGlobalGMIRange', false)")
        roll(1)
        equal(ranges(), [1, False])
        horror.click()
        t.wait(600)
        equal(ranges(), [2, True])
        assert "1–2" in bar.inner_text()
        roll(3)
        equal(ranges(), [2, True])
        roll(2)
        equal(ranges(), [3, True])
        roll(3)
        equal(ranges(), [4, True])
        bar.locator("[aria-label]").last.click()
        t.wait()
        equal(ranges(), [5, True])
        t.shot(bar, "gm-bar-horror")
    t.check("the range increases with intrusions", horror_mode)

    def combat():
        t.js("async () => { const combat = await Combat.create({active: true}); await combat.createEmbeddedDocuments('Combatant', [{actorId: game.actors.getName('Tess').id, initiative: 10}]); await combat.startCombat(); }")
        t.wait()
        equal(ranges()[0], 5)
        roll(1)
        equal(ranges()[0], 5)
        for expected in (6, 7):
            t.js("async () => { await game.combats.contents[0].nextRound(); }")
            t.wait(500)
            equal(ranges()[0], expected)
        t.js("async () => { await game.combats.contents[0].previousRound(); }")
        t.wait(500)
        equal(ranges()[0], 7)
        t.js("async () => { await game.combats.contents[0].delete(); }")
    t.check("the range increases with rounds in combat", combat)

    def player():
        friend = t.login("Friend")
        text = friend.locator("#cypher-bar").inner_text()
        assert "Horror Mode" in text and "1–7" in text, text
        equal(friend.locator("#cypher-bar button").count(), 0)
        t.shot(friend.locator("#cypher-bar"), "gm-bar-player")
        # An intrusion from a roll of a player
        friend.evaluate("""() => {
            CONFIG.Dice.randomUniform = () => 1 - 1.5 / 20;
            game.cyphersystem.rollEngineMain({actorUuid: game.actors.getName('Tess').uuid, pool: 'Might', skipDialog: true});
        }""")
        friend.wait_for_function("game.settings.get('cyphersystem', 'globalGMIRange') == 8")
        t.page = page
        horror.click()
        t.wait(800)
        equal(ranges(), [1, False])
        equal(friend.locator("#cypher-bar").count(), 0)
        friend.close()
    t.check("players only see Horror Mode", player)

    def hidden():
        t.js("game.settings.set('cyphersystem', 'showGMBar', false)")
        t.wait()
        equal(bar.count(), 0)
        t.js("game.settings.set('cyphersystem', 'showGMBar', true)")
        t.wait()
        equal(bar.count(), 1)
        t.set_edition(False)
        t.reload()
        equal(bar.count(), 0)
    t.check("hidden by the setting and with the classic rules", hidden)


run(test)
