"""First and Last actions in the combat tracker."""

from harness import equal, run


def test(t):
    gm = t.login("Gamemaster")
    t.set_edition(True)
    t.js("""async () => {
        const pat = await User.create({name: 'Pat', role: 1});
        const actors = {};
        for (const name of ['Tess', 'Friend', 'Ogre', 'Ninja']) {
            actors[name] = await Actor.create({name, type: ['Ogre', 'Ninja'].includes(name) ? 'npc' : 'pc', ownership: {default: 0, [pat.id]: name == 'Tess' ? 3 : 0}});
        }
        const combat = await Combat.create({active: true});
        await combat.createEmbeddedDocuments('Combatant', Object.values(actors).map(a => ({actorId: a.id, name: a.name})));
        await new Promise(resolve => setTimeout(resolve, 800));  // the system sets the initiative of new NPCs
        const initiative = {Friend: 20, Ogre: 15, Tess: 10, Ninja: 5};
        await combat.updateEmbeddedDocuments('Combatant', combat.combatants.map(c => ({_id: c.id, initiative: initiative[c.name]})));
    }""")
    t.reload()

    def tracker(page):
        page.evaluate("() => { ui.sidebar.expand(); ui.combat.activate(); }")
        page.wait_for_timeout(500)
        return page.locator("#combat")

    # The rows of the tracker, with the current turn in brackets, "=" for sections, and "-" for empty sections
    ROWS = """() => [...document.querySelectorAll('#combat .combat-tracker > li')].map(li => {
        if (li.classList.contains('cypher-round-section')) return (li.classList.contains('empty') ? '- ' : '= ') + li.textContent;
        const name = li.querySelector('.name')?.textContent ?? 'after: ' + li.textContent;
        return li.classList.contains('active') ? `[${name}]` : name;
    })"""

    def rows(expected, *pages):
        t.wait(700)
        for page in pages or (gm,):
            equal(page.evaluate(ROWS), expected)

    def button(page, name, action):
        row = page.locator("#combat li.combatant", has_text=name)
        row.hover()
        return row.locator(f"[data-round-action={action}]")

    gm_tracker = tracker(gm)
    next_turn = lambda page=gm: page.evaluate("async () => { await game.combat.nextTurn(); }")
    previous_turn = lambda: gm.evaluate("async () => { await game.combat.previousTurn(); }")

    def before_start():
        equal(gm_tracker.locator("[data-round-action]").count(), 0)
        gm.evaluate("async () => { await game.combat.startCombat(); }")
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"])
        equal(gm_tracker.locator("[data-round-action]").count(), 8)
        t.shot(gm_tracker, "rounds-start-gm")
        for action, example in (("first", "light weapon"), ("last", "heavy weapon")):
            button(gm, "Tess", action).hover()
            gm.wait_for_function("text => document.querySelector('#tooltip.active')?.innerText.includes(text)", arg=example)
            t.shot(gm, "rounds-tooltip-" + action)
        gm.mouse.move(5, 5)
    t.check("buttons after the start of the encounter", before_start)

    def drag():
        """The same as the buttons, with the mouse"""
        row = lambda name: gm_tracker.locator("li.combatant", has_text=name)
        section = lambda name: gm_tracker.locator(f".cypher-round-section.{name}")
        start = ["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"]
        row("Ninja").drag_to(section("first"))
        rows(["= First actions", "[Ninja]", "= Actions", "Friend", "Ogre", "Tess", "= Follow-up actions", "after: Ninja", "- Last actions"])
        row("Ninja").drag_to(row("Ogre"))
        rows(start)
        # Below the list is still the last section
        box, last = row("Ogre").bounding_box(), section("last").bounding_box()
        gm.mouse.move(box["x"] + 80, box["y"] + 15)
        gm.mouse.down()
        gm.mouse.move(box["x"] + 90, box["y"] + 40, steps=4)
        gm.mouse.move(last["x"] + 80, last["y"] + 120, steps=4)
        t.wait(200)
        equal(gm_tracker.locator(".cypher-round-section.target").all_inner_texts(), ["Last actions"])
        t.shot(gm_tracker, "rounds-drag")
        gm.mouse.up()
        rows(["- First actions", "= Actions", "[Friend]", "Tess", "Ninja", "= Last actions", "Ogre"])
        equal(gm_tracker.locator(".target, .possible, .cypher-dragged").count(), 0)
        row("Ogre").drag_to(section("normal"))
        rows(start)
        # The same section changes nothing
        row("Tess").drag_to(row("Ninja"))
        rows(start)
    t.check("drag combatants to another section", drag)

    def values():
        """Health, Pools, and wounds, or the buttons with the mouse over the row"""
        data = lambda page, name: page.locator("#combat li.combatant", has_text=name).locator(".cypher-tracker-data")
        opacity = lambda locator: locator.evaluate("e => getComputedStyle(e).opacity")
        gm.evaluate("""async () => {
            await game.actors.getName('Ogre').update({'system.pools.health': {value: 7, max: 12}});
            await game.actors.getName('Tess').update({'system.pools.might.value': 3, 'system.combat.wounds.minor.value': 2, 'system.combat.wounds.major.value': 1});
        }""")
        gm.mouse.move(5, 5)
        t.wait()
        equal(data(gm, "Ogre").inner_text().strip(), "7 / 12")
        share = t.js("(({value, max}) => Math.round(value / max * 100))(game.actors.getName('Tess').system.pools.might)")
        width = data(gm, "Tess").locator(".cypher-tracker-bar.might i").evaluate("e => Math.round(parseFloat(e.style.width))")
        equal(width, share)
        boxes = data(gm, "Tess").locator(".cypher-tracker-wounds > span").evaluate_all("rows => rows.map(row => row.querySelectorAll('.filled').length)")
        equal(boxes, [2, 0, 1])
        equal([opacity(data(gm, "Ogre")), opacity(button(gm, "Ogre", "last")), opacity(data(gm, "Ogre"))], ["1", "1", "0"])
        gm.mouse.move(5, 5)
        t.wait(200)
        equal(opacity(gm_tracker.locator("li.combatant", has_text="Ogre").locator("[data-round-action=last]")), "0")
        t.shot(gm_tracker, "rounds-values")
        gm.evaluate("""async () => {
            await game.actors.getName('Tess').update({'system.combat.wounds.minor.value': 0, 'system.combat.wounds.major.value': 0});
        }""")
        t.wait()
        equal(data(gm, "Tess").locator(".cypher-tracker-wounds i").count(), 0)
    t.check("values in the tracker", values)

    player = t.login("Pat")
    player_tracker = tracker(player)

    def open_sheet(page):
        page.evaluate("async () => { await game.actors.getName('Tess').sheet.render({force: true, position: {left: 0, top: 0}}); }")
        page.wait_for_timeout(500)
        return page.locator(".cypher-sheet .cypher-round-bar")

    def bar(page):
        """The text, whether it's highlighted, the chosen action, and the possible ones."""
        t.wait()
        return page.locator(".cypher-sheet .cypher-round-bar").evaluate("""bar => [
            [...bar.children].slice(0, -1).map(e => e.textContent).join(' | '), bar.classList.contains('active'),
            bar.querySelector('[data-round-action][aria-pressed=true]').textContent, [...bar.querySelectorAll('[data-round-action][aria-pressed=false][aria-disabled=false]')].map(e => e.textContent).join(' ')
        ]""")

    choose = lambda action: player.locator(f".cypher-round-bar [data-round-action={action}]").click()

    def first():
        # Players choose on the sheet
        equal(player_tracker.locator("[data-round-action]").count(), 0)
        # The health of enemies stays secret, and only the GM can drag
        names = player_tracker.locator("li.combatant:has(.cypher-tracker-data) .name").all_inner_texts()
        equal(names, ["Tess"])
        player_tracker.locator("li.combatant", has_text="Tess").drag_to(player_tracker.locator(".cypher-round-section.first"))
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        open_sheet(player)
        equal(bar(player), ["Combat: Round 1 | Friend’s turn", False, "Action", "First Last"])
        t.shot(player.locator(".cypher-sheet"), "rounds-bar")
        player.locator(".cypher-round-bar [data-round-action=normal]").hover()
        player.wait_for_function("document.querySelector('#tooltip.active')?.innerText.includes('In initiative order')")
        choose("first")
        rows(["= First actions", "[Tess]", "= Actions", "Friend", "Ogre", "Ninja", "= Follow-up actions", "after: Tess", "- Last actions"], gm, player)
        t.shot(gm_tracker, "rounds-first-gm")
        t.shot(player_tracker, "rounds-first-player")
        equal(bar(player), ["Combat: Round 1 | Your turn", True, "First", "Action Last"])
        t.shot(player.locator(".cypher-sheet"), "rounds-bar-turn")
        # The other interface styles
        for style in ("fantasy", "scienceFiction", "horror", "standard"):
            player.evaluate("""style => { for (const e of document.querySelectorAll('[class*=cypher-style-]')) {
                e.className = e.className.replace(/cypher-style-\\w+/, 'cypher-style-' + style); } }""", style)
            player.wait_for_timeout(300)
            t.shot(player.locator(".cypher-sheet"), "rounds-bar-" + style)
    t.check("player takes a First action", first)

    def last():
        next_turn()
        button(gm, "Friend", "last").click()
        rows(["= First actions", "Tess", "= Actions", "[Ogre]", "Ninja", "= Follow-up actions", "after: Tess", "= Last actions", "Friend"], gm, player)
        # Pat sees the choice, but can't change it
        equal(player_tracker.locator("[data-round-action]").count(), 0)
        equal(bar(player), ["Combat: Round 1 | Ogre’s turn", False, "First", ""])
        player.locator(".cypher-round-bar [data-round-action=last]").hover()
        player.wait_for_function("document.querySelector('#tooltip.active')?.innerText.includes('Already acted')")
        t.shot(gm_tracker, "rounds-last-gm")
    t.check("GM takes a Last action on the current turn", last)

    def undo():
        button(gm, "Friend", "last").click()
        rows(["= First actions", "Tess", "= Actions", "[Friend]", "Ogre", "Ninja", "= Follow-up actions", "after: Tess", "- Last actions"], gm, player)
        button(gm, "Friend", "last").click()
        rows(["= First actions", "Tess", "= Actions", "[Ogre]", "Ninja", "= Follow-up actions", "after: Tess", "= Last actions", "Friend"], gm, player)
    t.check("undo a Last action", undo)

    def saved():
        t.page = player
        t.reload()
        tracker(player)
        open_sheet(player)
        rows(["= First actions", "Tess", "= Actions", "[Ogre]", "Ninja", "= Follow-up actions", "after: Tess", "= Last actions", "Friend"], gm, player)
    t.check("order and turn are saved", saved)

    def new_round():
        next_turn()
        rows(["= First actions", "Tess", "= Actions", "Ogre", "[Ninja]", "= Follow-up actions", "after: Tess", "= Last actions", "Friend"], gm, player)
        equal(gm_tracker.locator("[data-round-action=first]:enabled").count(), 0)
        equal(bar(player)[0], "Combat: Round 1 | Ninja’s turn | You’re up next!")  # her Follow-up action
        # The tracker stops at the Follow-up actions before the Last actions
        next_turn()
        stop = ["= First actions", "Tess", "= Actions", "Ogre", "Ninja", "= Follow-up actions", "[after: Tess]", "= Last actions", "Friend"]
        rows(stop, gm, player)
        equal(bar(player), ["Combat: Round 1 | Your Follow-up action", True, "First", ""])
        t.shot(player.locator(".cypher-sheet"), "rounds-bar-follow-up")
        equal(gm_tracker.locator(".cypher-follow-up img").evaluate_all("list => list.map(e => e.naturalWidth > 0)"), [True])
        t.shot(gm_tracker, "rounds-follow-up")
        equal(gm_tracker.locator("[data-round-action]:enabled").count(), 0)
        gm_tracker.locator(".cypher-follow-up").hover()
        gm.wait_for_function("document.querySelector('#tooltip.active')?.innerText.includes('not an attack')")
        t.shot(gm, "rounds-tooltip-follow-up")
        gm.mouse.move(5, 5)
        previous_turn()
        rows(["= First actions", "Tess", "= Actions", "Ogre", "[Ninja]", "= Follow-up actions", "after: Tess", "= Last actions", "Friend"], gm, player)
        next_turn()
        rows(stop, gm, player)
        next_turn()
        rows(["= First actions", "Tess", "= Actions", "Ogre", "Ninja", "= Follow-up actions", "after: Tess", "= Last actions", "[Friend]"], gm, player)
        next_turn()
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        equal(gm.evaluate("game.combat.round"), 2)
    t.check("a new round goes back to the initiative order", new_round)

    def follow_up_as_player():
        """Tess belongs to the player and has the last regular turn, first without and then with a Last action."""
        set_tess = lambda value: gm.evaluate("async value => { await game.combat.combatants.getName('Tess').update({initiative: value}); }", value)
        set_tess(1)
        t.wait(600)
        button(gm, "Ogre", "first").click()
        for _ in range(3):
            t.wait()
            next_turn()
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Ninja", "[Tess]", "= Follow-up actions", "after: Ogre", "- Last actions"], gm, player)
        previous_turn()
        equal(bar(player)[:2], ["Combat: Round 2 | Ninja’s turn | You’re up next!", False])
        t.shot(player.locator(".cypher-sheet"), "rounds-bar-next")
        # There is enough space for long names
        rename = lambda name: gm.evaluate("async name => { await game.combat.combatant.update({name}); }", name)
        rename("Skeletal Warrior")
        t.wait()
        turn = player.locator(".cypher-round-bar-turn")
        equal(turn.evaluate("e => [e.textContent, e.scrollWidth <= e.clientWidth]"), ["Skeletal Warrior’s turn", True])
        t.shot(player.locator(".cypher-sheet"), "rounds-bar-long")
        rename("Ninja")
        open_sheet(gm)
        equal(bar(gm)[0], "Combat: Round 2 | Ninja’s turn | You’re up next!")
        gm.evaluate("async () => { await game.actors.getName('Tess').sheet.close({animate: false}); }")
        next_turn()
        t.wait()
        next_turn(player)
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Ninja", "Tess", "= Follow-up actions", "[after: Ogre]", "- Last actions"], gm, player)
        previous_turn()
        t.wait()
        choose("last")
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Ninja", "= Follow-up actions", "[after: Ogre]", "= Last actions", "Tess"], gm, player)
        equal(bar(player), ["Combat: Round 2 | Follow-up actions | You’re up next!", False, "Last", "Action"])
        # The player can change their mind
        choose("normal")
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Ninja", "[Tess]", "= Follow-up actions", "after: Ogre", "- Last actions"], gm, player)
        choose("last")
        t.wait(600)
        next_turn(player)
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Ninja", "= Follow-up actions", "after: Ogre", "= Last actions", "[Tess]"], gm, player)
        next_turn(player)
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Ninja", "Tess", "- Last actions"], gm, player)
        equal(gm.evaluate("game.combat.round"), 3)
        set_tess(10)
        t.wait(600)
    t.check("follow-up actions when a player has the last turn", follow_up_as_player)

    def skip_follow_up():
        """With the setting, the round goes on without a stop."""
        button(gm, "Ogre", "first").click()
        for _ in range(3):
            t.wait()
            next_turn()
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Tess", "[Ninja]", "= Follow-up actions", "after: Ogre", "- Last actions"], gm, player)
        gm.evaluate("async () => { await game.settings.set('cyphersystem', 'skipFollowUp', true); }")
        rows(["= First actions", "Ogre", "= Actions", "Friend", "Tess", "[Ninja]", "- Last actions"], gm, player)
        next_turn()
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        gm.evaluate("async () => { await game.settings.set('cyphersystem', 'skipFollowUp', false); }")
    t.check("setting to skip follow-up actions", skip_follow_up)

    def lock():
        """Tess keeps the Last action, and later the First action, for several rounds."""
        lock_button = player.locator(".cypher-round-bar-lock")
        state = lambda: [lock_button.get_attribute("aria-pressed"), lock_button.get_attribute("aria-disabled")]
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        equal(state(), ["false", "true"])
        assert "Awesome" in lock_button.locator("i").evaluate("e => getComputedStyle(e).fontFamily"), "icon"
        choose("last")
        t.wait()
        equal(state(), ["false", "false"])
        lock_button.click()
        t.wait()
        equal(state(), ["true", "false"])
        t.shot(player.locator(".cypher-sheet"), "rounds-bar-locked")
        lock_button.hover()
        player.wait_for_function("document.querySelector('#tooltip.active')?.innerText.includes('every round')")
        gm.evaluate("async () => { await game.combat.nextRound(); }")
        last = ["- First actions", "= Actions", "[Friend]", "Ogre", "Ninja", "= Last actions", "Tess"]
        rows(last, gm, player)
        # Another choice is only for one round
        choose("normal")
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        equal(state(), ["true", "false"])
        gm.evaluate("async () => { await game.combat.nextRound(); }")
        rows(last, gm, player)
        # Unlocking doesn't change the current round
        lock_button.click()
        rows(last, gm, player)
        gm.evaluate("async () => { await game.combat.nextRound(); }")
        rows(["- First actions", "= Actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        # With a First action, the next round starts with Tess, who is told so
        choose("first")
        t.wait()
        lock_button.click()
        t.wait()
        for _ in range(4):
            next_turn()
        rows(["= First actions", "Tess", "= Actions", "Friend", "Ogre", "Ninja", "= Follow-up actions", "[after: Tess]", "- Last actions"], gm, player)
        next_turn()
        rows(["= First actions", "[Tess]", "= Actions", "Friend", "Ogre", "Ninja", "= Follow-up actions", "after: Tess", "- Last actions"], gm, player)
        t.shot(player.locator(".cypher-sheet"), "rounds-bar-locked-turn")
        lock_button.click()
        t.wait()
        gm.evaluate("async () => { await game.combat.update({round: 4, turn: 0}); }")
    t.check("lock a First or Last action", lock)

    def skip_defeated():
        gm.evaluate("""async () => {
            await game.settings.set('core', 'combatTrackerConfig', {...game.settings.get('core', 'combatTrackerConfig'), skipDefeated: true});
            await game.combat.combatants.getName('Friend').update({defeated: true});
        }""")
        button(gm, "Friend", "last")
        gm.evaluate("async () => { await game.combat.nextRound(); }")
        rows(["- First actions", "= Actions", "Friend", "[Ogre]", "Tess", "Ninja", "- Last actions"], gm, player)
        button(gm, "Ninja", "first").click()
        rows(["= First actions", "[Ninja]", "= Actions", "Friend", "Ogre", "Tess", "= Follow-up actions", "after: Ninja", "- Last actions"], gm, player)
        next_turn()
        rows(["= First actions", "Ninja", "= Actions", "Friend", "[Ogre]", "Tess", "= Follow-up actions", "after: Ninja", "- Last actions"], gm, player)
    t.check("defeated combatants", skip_defeated)

    def hidden():
        gm.evaluate("async () => { await game.combat.combatants.getName('Ninja').update({hidden: true}); }")
        rows(["- First actions", "= Actions", "Friend", "[Ogre]", "Tess", "- Last actions"], player)
        # Nobody but the GM knows whose turn it is
        gm.evaluate("async () => { await game.combat.update({turn: 0}); }")
        equal(bar(player)[0], "Combat: Round 5 | ")
        open_sheet(gm)
        equal(bar(gm)[0], "Combat: Round 5 | Ninja’s turn")
        gm.evaluate("async () => { await game.actors.getName('Tess').sheet.close({animate: false}); }")
    t.check("sections ignore hidden combatants", hidden)

    def outside():
        gm.evaluate("async () => { await game.combat.combatants.getName('Tess').delete(); }")
        t.wait()
        equal(player.locator(".cypher-round-bar").count(), 0)
        gm.evaluate("async () => { const tess = game.actors.getName('Tess'); await game.combat.createEmbeddedDocuments('Combatant', [{actorId: tess.id, name: 'Tess', initiative: 10}]); }")
        t.wait()
        equal(player.locator(".cypher-round-bar").count(), 1)
    t.check("the bar is only there during encounters", outside)

    def off():
        gm.evaluate("async () => { await game.settings.set('cyphersystem', 'roundActions', false); await game.combat.nextRound(); await ui.combat.render(); }")
        t.wait()
        equal(gm_tracker.locator("[data-round-action]").count(), 0)
        equal(player.locator(".cypher-round-bar").count(), 0)
        gm.evaluate("async () => { await game.settings.set('cyphersystem', 'roundActions', true); }")
        t.page = gm
        t.set_edition(False)
        gm.evaluate("async () => { await ui.combat.render(); }")
        t.wait()
        equal(gm_tracker.locator("[data-round-action]").count(), 0)
        equal(gm_tracker.locator(".cypher-round-section, .cypher-tracker-data").count(), 0)
    t.check("no buttons when turned off or with the classic rules", off)


run(test)
