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
        const name = li.querySelector('.name').textContent;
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
    next_turn = lambda: gm.evaluate("async () => { await game.combat.nextTurn(); }")

    def before_start():
        equal(gm_tracker.locator("[data-round-action]").count(), 0)
        gm.evaluate("async () => { await game.combat.startCombat(); }")
        rows(["- First actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"])
        equal(gm_tracker.locator("[data-round-action]").count(), 8)
        t.shot(gm_tracker, "rounds-start-gm")
    t.check("buttons after the start of the encounter", before_start)

    player = t.login("Pat")
    player_tracker = tracker(player)

    def first():
        equal(player_tracker.locator("[data-round-action]").count(), 2)
        button(player, "Tess", "first").click()
        rows(["= First actions", "[Tess]", "= Actions", "Friend", "Ogre", "Ninja", "- Last actions"], gm, player)
        t.shot(gm_tracker, "rounds-first-gm")
        t.shot(player_tracker, "rounds-first-player")
    t.check("player takes a First action", first)

    def last():
        next_turn()
        button(gm, "Friend", "last").click()
        rows(["= First actions", "Tess", "= Actions", "[Ogre]", "Ninja", "= Last actions", "Friend"], gm, player)
        # Pat sees the choice, but can't change it
        equal(player_tracker.locator("[data-round-action]:enabled").count(), 0)
        t.shot(gm_tracker, "rounds-last-gm")
    t.check("GM takes a Last action on the current turn", last)

    def undo():
        button(gm, "Friend", "last").click()
        rows(["= First actions", "Tess", "= Actions", "[Friend]", "Ogre", "Ninja", "- Last actions"], gm, player)
        button(gm, "Friend", "last").click()
        rows(["= First actions", "Tess", "= Actions", "[Ogre]", "Ninja", "= Last actions", "Friend"], gm, player)
    t.check("undo a Last action", undo)

    def saved():
        t.page = player
        t.reload()
        tracker(player)
        rows(["= First actions", "Tess", "= Actions", "[Ogre]", "Ninja", "= Last actions", "Friend"], gm, player)
    t.check("order and turn are saved", saved)

    def new_round():
        next_turn()
        rows(["= First actions", "Tess", "= Actions", "Ogre", "[Ninja]", "= Last actions", "Friend"], gm, player)
        equal(gm_tracker.locator("[data-round-action=first]:enabled").count(), 0)
        next_turn()
        next_turn()
        rows(["- First actions", "[Friend]", "Ogre", "Tess", "Ninja", "- Last actions"], gm, player)
        equal(gm.evaluate("game.combat.round"), 2)
    t.check("a new round goes back to the initiative order", new_round)

    def skip_defeated():
        gm.evaluate("""async () => {
            await game.settings.set('core', 'combatTrackerConfig', {...game.settings.get('core', 'combatTrackerConfig'), skipDefeated: true});
            await game.combat.combatants.getName('Friend').update({defeated: true});
        }""")
        button(gm, "Friend", "last")
        gm.evaluate("async () => { await game.combat.nextRound(); }")
        rows(["- First actions", "Friend", "[Ogre]", "Tess", "Ninja", "- Last actions"], gm, player)
        button(gm, "Ninja", "first").click()
        rows(["= First actions", "[Ninja]", "= Actions", "Friend", "Ogre", "Tess", "- Last actions"], gm, player)
        next_turn()
        rows(["= First actions", "Ninja", "= Actions", "Friend", "[Ogre]", "Tess", "- Last actions"], gm, player)
    t.check("defeated combatants", skip_defeated)

    def hidden():
        gm.evaluate("async () => { await game.combat.combatants.getName('Ninja').update({hidden: true}); }")
        rows(["- First actions", "Friend", "[Ogre]", "Tess", "- Last actions"], player)
    t.check("sections ignore hidden combatants", hidden)

    def off():
        gm.evaluate("async () => { await game.settings.set('cyphersystem', 'roundActions', false); await game.combat.nextRound(); await ui.combat.render(); }")
        t.wait()
        equal(gm_tracker.locator("[data-round-action]").count(), 0)
        gm.evaluate("async () => { await game.settings.set('cyphersystem', 'roundActions', true); }")
        t.page = gm
        t.set_edition(False)
        gm.evaluate("async () => { await ui.combat.render(); }")
        t.wait()
        equal(gm_tracker.locator("[data-round-action]").count(), 0)
        equal(gm_tracker.locator(".cypher-round-section").count(), 0)
    t.check("no buttons when turned off or with the classic rules", off)


run(test)
