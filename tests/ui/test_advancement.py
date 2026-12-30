"""Advancing characters of the new Cypher: every advancement, and new tiers."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    window = page.locator(".builder-window")
    content = window.locator(".builder-content")

    def create(name, basic, abilities=(), skills=None, xp=20, flags=None):
        """Abilities are from the compendium, like those that the builder adds."""
        t.js("""async ([name, basic, abilities, skills, xp, flags]) => {
            const pack = game.packs.get('cyphersystem.new-cypher-abilities');
            const actor = await Actor.create({name, type: 'pc', flags: {cyphersystem: flags ?? {}}, system: {
                basic: {xp, ...basic}, pools: {might: {value: 9, max: 12}, speed: {value: 10, max: 10}, intellect: {value: 8, max: 8}}
            }});
            const items = [];
            for (const ability of abilities) items.push(game.items.fromCompendium(await pack.getDocument(pack.index.getName(ability)._id)));
            for (const [skill, rating] of Object.entries(skills ?? {})) items.push({name: skill, type: 'skill', system: {basic: {rating}}});
            await actor.createEmbeddedDocuments('Item', items);
        }""", [name, basic, list(abilities), skills, xp, flags])

    def open_window(name):
        t.js("""async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document || app.actor) await app.close({animate: false}); }""")
        sheet = t.open_sheet(name, "advancement")
        t.shot(sheet, "advancement-tab")
        sheet.locator(".pc-advance").click()
        window.wait_for()
        t.wait(600)

    def choose(name, within=None):
        (within or content).locator("button:not(:disabled)", has_text=name).first.click()
        t.wait()

    def problem():
        """The tooltip of the last button."""
        return window.locator(".builder-footer button").last.evaluate("e => (e.disabled || !e.parentElement.dataset.tooltip) && (e.parentElement.dataset.tooltip ?? '')")

    def next_page(label):
        """After the last advancement of a tier. Nothing is applied yet."""
        equal(window.locator(".builder-footer button").all_inner_texts(), [label])
        window.locator(".builder-footer button").click()
        t.wait(120)
        t.shot(page, "advancement-swipe")
        t.wait(600)

    def section(step):
        return content.locator(f".advance-step[data-step={step}]")

    def apply(pays=True):
        equal(window.locator("[data-action=applyAdvance]:not(:disabled)").first.is_visible(), True)
        assert "CYPHERSYSTEM" not in window.inner_text(), "missing texts"
        window.locator("[data-action=applyAdvance]" + ("" if pays is None else f"[data-pays={str(pays).lower()}]")).click()
        window.wait_for(state="detached")
        t.wait(500)

    def data(name):
        return t.js("""name => {
            const {basic, pools, combat, equipment, settings} = game.actors.getName(name).system;
            return {tier: basic.tier, xp: basic.xp, effort: basic.effort, points: equipment.resourcePoints,
                taken: Object.keys(basic.advancement).filter(key => basic.advancement[key]),
                pools: ['might', 'speed', 'intellect'].map(pool => [pools[pool].value, pools[pool].max, pools[pool].edge])};
        }""", name)

    def steps():
        return [e.get_attribute("data-step") for e in content.locator(".advance-step").all()]

    def names(selector):
        return sorted(e.split("\n")[0].strip() for e in content.locator(selector).all_inner_texts())

    def first_tier():
        create("Ava", {"type": "Barbarian", "focus": "Blazes With Fire"}, ["Warm Air", "Shroud of Flame"], {"Athletics": "Trained", "Riding": "Inability"})
        open_window("Ava")
        equal(steps(), ["advancement"])
        equal(problem(), "Choose an advancement")
        t.js("() => game.actors.getName('Ava').sheet.bringToFront()")
        page.locator(".pc-advancement-numbers label", has_text="Resource Points").hover(position={"x": 40, "y": 8}, force=True)
        page.wait_for_function("document.querySelector('#tooltip.active.pc-large-tooltip')?.innerText.startsWith('Spend them')")
        t.wait(300)
        t.shot(page, "advancement-points-tooltip")
        t.js("() => foundry.applications.instances.get('character-advancement-' + game.actors.getName('Ava').id).bringToFront()")
        t.shot(window, "advancement-start")
        window.locator("[data-pays=true]").locator("..").hover()
        page.wait_for_function("document.querySelector('#tooltip.active')?.innerText == 'Choose an advancement'")
        choose("Pools")
        for pool in ("might", "might", "might", "speed"):
            content.locator(f"[data-pool={pool}][data-change='1']").click()
            t.wait(250)
        equal(content.locator("[data-change='1']:not(:disabled)").count(), 0)
        t.shot(window, "advancement-pools")
        apply()
        equal(data("Ava"), {"tier": 1, "xp": 16, "effort": 1, "points": 1, "taken": ["stats"], "pools": [[12, 15, 0], [11, 11, 0], [8, 8, 0]]})

        open_window("Ava")
        equal(content.locator("[data-kind=stats]").is_disabled(), True)
        choose("Edge")
        choose("Might")
        apply()
        open_window("Ava")
        choose("Effort")
        apply()
        equal(data("Ava"), {"tier": 1, "xp": 8, "effort": 2, "points": 3, "taken": ["stats", "effort", "edge"], "pools": [[12, 15, 1], [11, 11, 0], [8, 8, 0]]})

    def new_tier():
        # Three are taken, so this is the last one
        open_window("Ava")
        choose("Skill")
        equal(steps(), ["advancement"])
        # No attacks at tier 1, and trained skills can't improve yet
        equal(content.locator("button", has_text="Attacking").count(), 0)
        equal(content.locator(".builder-option", has_text="Athletics").count(), 0)
        t.shot(window, "advancement-skills")
        choose("Riding")
        next_page("Choose Tier 2 Ability")
        equal(steps(), ["focus"])
        # Back to the first page, which keeps the choice
        # Both pages are visible while they move
        t.js("""() => { window.moves = []; const animate = Element.prototype.animate; Element.prototype.animate = function (frames, options) {
            if (this.classList.contains('advance-page')) window.moves.push([this.classList.contains('leaving'), frames.map(frame => frame.transform)]);
            return animate.call(this, frames, options); }; }""")
        window.locator("button", has_text="Back").click()
        t.wait(600)
        equal(t.js("window.moves"), [[False, ["translateX(-100%)", "none"]], [True, ["none", "translateX(100%)"]]])
        equal(content.count(), 1)
        equal(content.locator(".advance-kinds .chosen").inner_text().split("\n")[0], "Skill")
        next_page("Choose Tier 2 Ability")
        result = data("Ava")
        equal((result["tier"], result["xp"], len(result["taken"])), (1, 8, 3))
        equal(problem(), "Choose a focus ability")
        equal(names(".content-page-chart .owned"), ["Shroud of Flame", "Warm Air"])
        # Shroud of Flame leads to all of the second tier
        equal(names(".content-page-chart .builder-option"), ["Flameblade", "Gentle Warmth", "Hurl Flame", "Spreading Fire"])
        choose("Flameblade", content.locator(".content-page-chart"))
        # The flowchart stays the same element, so it doesn't flash
        t.js("() => { document.querySelector('.advance .content-page-chart').isSame = true; }")
        # Another click takes it back
        choose("Flameblade", content.locator(".content-page-chart"))
        equal(t.js("document.querySelector('.advance .content-page-chart').isSame"), True)
        equal((content.locator(".content-page-chart .advance-check").count(), content.locator(".content-page-chart .chosen").count(), content.locator(".content-page-chart path.active").count()), (2, 0, 3))
        equal(problem(), "Choose a focus ability")
        choose("Flameblade", content.locator(".content-page-chart"))
        content.locator(".content-page-chart").evaluate("e => e.scrollIntoView({block: 'start'})")
        page.mouse.move(5, 5)
        t.wait(500)
        t.shot(window, "advancement-flowchart")
        # Only what can be chosen looks like it
        cursors = """() => Object.fromEntries(['Warm Air', 'Hurl Flame', 'Flameblade', 'Wings of Fire'].map(name => [name,
            getComputedStyle([...document.querySelectorAll('.advance .content-page-chart button')].find(e => e.innerText.includes(name))).cursor]))"""
        equal({name: cursor.split()[-1] for name, cursor in t.js(cursors).items()},
              {"Warm Air": "default", "Hurl Flame": "pointer", "Flameblade": "pointer", "Wings of Fire": "default"})
        # Descriptions are only in the tooltips
        equal(content.locator(".content-page-ability:visible").count(), 0)
        content.locator(".content-page-chart button", has_text="Wings of Fire").hover()
        page.wait_for_function("document.querySelector('#tooltip.active')?.innerText.length > 60")
        t.shot(page, "advancement-tree")
        tooltip = page.locator("#tooltip").inner_text()
        assert "Available from tier 3" in tooltip and "You need" not in tooltip, tooltip
        # Arrows only depend on the abilities: from Warm Air or Shroud of Flame, which the character has, and from Flameblade
        active = """() => {
            const name = uuid => document.querySelector(`.advance .content-page-chart button[data-uuid="${uuid}"] span`).childNodes[0].textContent.trim();
            return [...new Set([...document.querySelectorAll('.advance .content-page-chart path.active')].map(line => name(line.dataset.from)))].sort();
        }"""
        equal(t.js(active), ["Flameblade", "Shroud of Flame"])
        content.locator(".content-page-chart button", has_text="Plasma Field").hover()
        page.wait_for_function("document.querySelector('#tooltip.active')?.innerText.includes('You need Enhanced Flames first')")
        equal(t.js(active), ["Flameblade", "Shroud of Flame"])
        apply()
        result = data("Ava")
        equal((result["tier"], result["xp"], result["points"], result["taken"]), (2, 4, 4, []))
        equal(t.js("game.actors.getName('Ava').items.map(item => item.system.basic.rating ?? item.name).sort()"),
              ["Flameblade", "Practiced", "Shroud of Flame", "Trained", "Warm Air"])

    def other():
        # At tier 3, with three advancements: another focus ability, which also leads to the one of the new tier
        create("Bo", {"tier": 3, "effort": 2, "type": "Barbarian", "focus": "Hunts and Leads", "advancement": {"stats": True, "edge": True, "effort": True}},
               ["Quarry"], xp=2)
        open_window("Bo")
        choose("Other")
        equal(content.locator("[data-other=genre]").is_disabled(), False)
        t.shot(window, "advancement-other")
        choose("Genre Ability")
        equal(steps(), ["advancement", "otherGenre"])
        equal(content.locator("h4").all_inner_texts(), ["Mid-Tier"])
        t.shot(window, "advancement-genre")
        content.locator(".builder-cards button", has_text="Cypher Use").click()
        t.wait()
        next_page("Choose Tier 4 Abilities")
        equal(steps(), ["focus", "focus2"])
        section("focus").locator(".content-page-chart .builder-option").first.click()
        t.wait()
        equal(problem(), "Choose an ability of “Leads”")
        section("focus2").locator(".content-page-chart .builder-option").first.click()
        t.wait()
        equal(problem(), "An advancement costs 4 XP, and you have 2.")
        equal(window.locator("[data-pays=true]").is_disabled(), True)
        apply(pays=False)
        result = data("Bo")
        equal((result["tier"], result["xp"], result["points"], result["taken"]), (4, 2, 2, []))
        equal(t.js("[game.actors.getName('Bo').items.size, game.actors.getName('Bo').system.equipment.cypherLimit]"), [4, 3])

    def numbers():
        create("Cy", {"tier": 2, "type": "Wizard", "focus": "Leads"}, xp=8)
        open_window("Cy")
        choose("Other")
        equal(content.locator("[data-other=genre]").is_disabled(), True)
        choose("All Armor")
        apply()
        equal(t.js("Object.values((({lightArmor, mediumArmor, heavyArmor}) => ({lightArmor, mediumArmor, heavyArmor}))(game.actors.getName('Cy').system.settings.combat.freelyUse))"), [True] * 3)
        # Defenses need tier 2, and the sheet uses them for its rolls
        open_window("Cy")
        choose("Skill")
        choose("Defending (dodge)")
        t.shot(window, "advancement-combat-skill")
        apply(pays=False)
        equal(data("Cy")["xp"], 4)
        equal(t.js("(({system}) => [system.basic.rating, system.settings.general.defense, system.settings.rollButton.pool])(game.actors.getName('Cy').items.getName('Defending (dodge)'))"),
              ["Trained", "dodge", "Speed"])

    def third_tier():
        # All four were ticked by hand, so only the new tier is left. The focus isn't in the compendium.
        create("Di", {"tier": 2, "type": "Wizard", "focus": "Bakes Bread", "advancement": {"stats": True, "edge": True, "effort": True, "skill": True}}, xp=8)
        open_window("Di")
        equal(steps(), ["genre", "focus"])
        t.shot(window, "advancement-two-abilities")
        choose("Leads")
        content.locator(".content-page-chart .builder-option").first.click()
        t.wait()
        section("genre").locator(".builder-cards .builder-option:not(:disabled)").first.click()
        t.wait()
        apply(pays=None)
        result = data("Di")
        equal((result["tier"], result["xp"], result["taken"]), (3, 8, []))
        equal(t.js("game.actors.getName('Di').system.basic.focus"), "Bakes Bread")

    def real_world():
        create("Ed", {"tier": 2, "type": "Lawyer", "advancement": {"stats": True, "edge": True, "effort": True}},
               skills={"Law": "Trained"}, flags={"build": {"realWorld": True, "entries": {}}})
        open_window("Ed")
        choose("Other")
        equal(content.locator("[data-other=focus]").is_disabled(), True)
        choose("Recovery")
        next_page("Choose Tier 3 Skill")
        equal(steps(), ["tierSkill"])
        equal(content.locator("button", has_text="Attacking").count(), 0)
        choose("Law")
        apply()
        equal(t.js("(({system, items}) => [system.basic.tier, system.combat.recoveries.bonus, items.getName('Law').system.basic.rating])(game.actors.getName('Ed'))"),
              [3, 2, "Specialized"])

    def styles():
        for style in ("fantasy", "scienceFiction", "horror"):
            t.js("style => game.settings.set('cyphersystem', 'interfaceStyle', style)", style)
            t.reload()
            open_window("Bo")
            t.shot(window, f"advancement-{style}")
            create("Fay " + style, {"tier": 1, "type": "Barbarian", "focus": "Blazes With Fire", "advancement": {"stats": True, "edge": True, "effort": True, "skill": True}},
                   ["Warm Air", "Shroud of Flame"])
            open_window("Fay " + style)
            choose("Flameblade", content.locator(".content-page-chart"))
            content.locator("button", has_text="Hurl Flame").hover()
            t.shot(window, f"advancement-tree-{style}")

    t.check("Pools, Edge, and Effort", first_tier)
    t.check("a skill and the new tier", new_tier)
    t.check("a genre ability, two foci, and too few XP", other)
    t.check("armor, defense skills, and not paying", numbers)
    t.check("only the new tier, with an unknown focus", third_tier)
    t.check("characters of the real world", real_world)
    t.check("interface styles", styles)


run(test)
