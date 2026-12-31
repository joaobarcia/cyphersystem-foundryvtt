"""Building a new character of the new Cypher step by step."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.js("game.settings.set('cyphersystem', 'useSpecies', true)")
    t.reload()
    window = page.locator(".builder-window")
    content = window.locator(".builder-content")
    tasks = window.locator(".builder-tasks")

    def open_builder(name):
        t.js("""async name => {
            const actor = await Actor.create({name, type: 'pc', ownership: {default: 3}});
            await actor.sheet.render({force: true, position: {left: 0, top: 0}});
        }""", name)
        page.locator(".pc-build").last.click()
        window.wait_for()
        t.wait(600)

    def highlighted():
        return content.evaluate("""e => e.getAnimations({subtree: true}).filter(a => !a.transitionProperty)
            .map(a => a.effect.target.dataset.section ?? a.effect.target.className)""")

    def step(name):
        window.locator(".builder-steps a", has_text=name).first.click()
        t.wait()

    def choose(name, within=None):
        (within or content).locator("button", has_text=name).first.click()
        t.wait()

    def barbarian():
        open_builder("Gorm")
        t.shot(window, "builder-types")
        tasks.locator("a").click()
        equal(highlighted(), ["entry"])
        t.shot(window, "builder-types-highlighted")
        choose("Barbarian")
        content.locator(".content-page-backgrounds li").first.click()
        t.wait()
        t.shot(window, "builder-type")
        page.locator("button", has_text="Next: Descriptor").click()
        t.wait()
        choose("Gloomy")
        step("Species")
        choose("Human")
        # Humans have a second descriptor, which can't be the same
        step("Second Descriptor")
        equal(content.locator("button", has_text="Gloomy").count(), 0)
        choose("Brash")
        step("Focus")
        equal(tasks.inner_text(), "Choose a focus")
        choose("Hunts")
        chart = content.locator(".content-page-chart")
        # What is missing stays visible, and leads to the flowchart
        equal(tasks.inner_text(), "Choose 2 abilities of tier 1 in the flowchart")
        tasks.locator("a").click()
        t.wait(900)
        # The first tier is highlighted
        equal(highlighted(), ["content-page-chart-row"])
        assert content.evaluate("e => e.scrollTop") > 100, "scrolls to the flowchart"
        equal(tasks.is_visible(), True)
        # Only the first tier is chosen now
        equal(content.locator(".content-page-heading .content-page-tag").all_inner_texts(), ["Choose 2"])
        t.shot(window, "builder-focus-open")
        texts = []
        chart.evaluate("e => { e.isSame = true; }")
        equal(chart.locator("path.active").count(), 0)
        for name in ("Hunter’s Determination", "Knowledge of Nature", "Sneak Attack"):
            chart.locator("button", has_text=name).first.click()
            t.wait()
            texts.append(tasks.inner_text().strip())
        equal(texts, ["Choose 1 more ability of tier 1 in the flowchart", "Everything is chosen", "Everything is chosen"])
        # The same looks and arrows as in the window for advancing. The flowchart stays the same element, so it doesn't flash.
        equal(chart.evaluate("e => e.isSame"), True)
        locked = chart.locator("button", has_text="Quarry").first
        equal([chart.locator(".builder-option").count() + chart.locator(".locked").count(), "locked" in locked.get_attribute("class")], [chart.locator("button").count(), True])
        taken = "e => [...new Set([...e.querySelectorAll('path.active')].map(line => e.querySelector(`button[data-uuid=\"${line.dataset.from}\"]`).className))]"
        arrows = chart.evaluate(taken)
        assert all("chosen" in name for name in arrows), arrows
        locked.hover()
        page.wait_for_function("document.querySelector('#tooltip.active')?.innerText.includes('Available from tier')")
        equal(chart.evaluate(taken), arrows)
        # Only two, so the first one is replaced
        equal(chart.locator(".chosen").evaluate_all("list => list.map(e => e.innerText.trim().replace(/\\s+/g, ' '))"), ["Knowledge of Nature", "Sneak Attack"])
        chart.evaluate("e => e.scrollIntoView({block: 'start'})")
        page.mouse.move(5, 5)
        t.wait(700)
        t.shot(window, "builder-focus")

    def numbers():
        step("Pools")
        equal(tasks.locator("a").all_inner_texts(), ["6 points left", "Gloomy: choose a Pool", "Choose a Pool for the Edge"])
        t.shot(window, "builder-pools-open")
        for text, section in (("6 points", "points"), ("Gloomy", "pool-descriptor"), ("Edge", "edge")):
            content.evaluate("e => { for (const animation of e.getAnimations({subtree: true})) animation.finish(); }")
            tasks.locator("a", has_text=text).click()
            equal(highlighted(), [section])
        t.shot(window, "builder-edge-highlighted")
        # The options are centered below their Pools
        centers = "list => list.map(e => { const box = e.getBoundingClientRect(); return Math.round(box.left + box.width / 2); })"
        labels = content.locator(".builder-pool-label").evaluate_all(centers)
        equal(content.locator("[data-section=edge] button").evaluate_all(centers), labels)
        equal(content.locator("[data-section=edge] button").first.evaluate("e => getComputedStyle(e).justifyContent"), "center")
        plus = content.locator(".builder-pool").first.locator("[data-change='1']")
        for _ in range(6):
            plus.click()
            t.wait(250)
        equal(plus.is_disabled(), True)
        choose("Might", content.locator(".builder-chips").nth(0))
        choose("Speed", content.locator(".builder-chips").nth(1))
        t.shot(window, "builder-pools")
        step("Skills")
        t.shot(window, "builder-skills-open")
        choose("History", content.locator(".builder-chips").nth(0))
        choose("Hacking", content.locator(".builder-chips").nth(1))
        own = content.locator(".builder-chips").nth(2)
        # The second time makes it specialized, the third time removes it. Then a skill of the descriptor, too.
        athletics = own.locator("button", has_text="Athletics")
        # The description, and below it what another click does
        read = """e => {
            const tooltip = new DOMParser().parseFromString(e.dataset.tooltipHtml, "text/html");
            const hint = tooltip.querySelector(".builder-hint");
            hint?.querySelectorAll("br").forEach(br => br.replaceWith("\\n"));
            return hint?.textContent ?? null;
        }"""
        hint = lambda skill: own.locator("button", has_text=skill).first.evaluate(read)
        empty = content.locator(".builder-skills .builder-option").evaluate_all("list => list.filter(e => !(e.dataset.tooltipHtml ?? '').includes('<p>')).map(e => e.textContent)")
        equal(empty, [])
        texts = []
        for _ in range(3):
            athletics.click()
            t.wait()
            texts.append((athletics.inner_text().split(), hint("Athletics")))
        specialize = "Choose it again to become specialized\nRequires Tier 2, according to the rules"
        equal(texts, [(["Athletics", "Trained"], specialize), (["Athletics", "Specialized", "(chosen", "×2)"], "Click to remove it"), (["Athletics"], None)])
        # Already trained by the descriptor, so choosing it here is the second time
        equal(hint("History"), specialize)
        own.locator("button", has_text="History").locator(".builder-badge").hover()
        t.wait(900)
        text = page.locator("#tooltip").inner_text().strip()
        assert text.endswith(specialize) and len(text) > len(specialize) + 20, text
        t.shot(page, "builder-skills-tooltip")
        choose("History", own)
        equal(own.locator("button", has_text="History").inner_text().split(), ["History", "Specialized", "(chosen", "×2)"])
        t.shot(window, "builder-skills-specialized")
        choose("Athletics", own)
        # No skills left, so another click removes it
        assert "remove another skill first" in hint("Athletics"), "tooltip without skills left"
        choose("Take another skill")
        choose("Charm", own)
        choose("Riding", content.locator(".builder-chips").last)
        t.shot(window, "builder-skills")
        step("Equipment")
        t.shot(window, "builder-bundle")
        choose("Choose Your Own")
        equal(tasks.locator("a").all_inner_texts(), ["Choose a weapon", "1 expensive item left", "5 moderate items left", "6 inexpensive items left"])
        tasks.locator("a").first.click()
        equal(highlighted(), ["weapons"])
        # One weapon, so another one replaces it. With the bundle, its weapon is used instead.
        # Descriptions wait for a moment, also when the mouse goes from one to the next
        page.mouse.move(5, 5)
        t.wait(700)
        shown = "document.querySelector('#tooltip').classList.contains('active')"
        for weapon in ("Dagger", "Rapier"):
            content.locator(".builder-weapons button", has_text=weapon).first.hover()
            t.wait(150)
            equal((weapon, t.js(shown)), (weapon, False))
            t.wait(700)
            equal((weapon, t.js(shown)), (weapon, True))
        page.mouse.move(5, 5)
        t.wait(100)
        equal(t.js(shown), False)
        choose("Dagger")
        choose("Rapier")
        equal(content.locator(".builder-weapons .chosen").all_inner_texts(), ["Rapier"])
        # Everything else by price. An item can be chosen more than once, but not more than the rules allow.
        moderate = content.locator("[data-section=items-moderate]")
        choose("Backpack", moderate)
        more = moderate.locator("[data-change='1']")
        for _ in range(4):
            more.click()
            t.wait(250)
        # It closes when it's complete, and shows what was chosen
        t.wait(900)
        row = content.locator(".builder-price button[data-category=moderate]")
        assert "5 × Backpack" in row.inner_text(), row.inner_text()
        t.shot(window, "builder-price-closed")
        row.click()
        t.wait(600)
        equal(more.is_disabled(), True)
        choose("Bedroll", moderate)
        equal(moderate.locator("button.chosen").all_inner_texts(), ["Backpack"])
        assert "moderate" not in tasks.inner_text(), "moderate items are chosen"
        moderate.locator("[data-change='-1']").click()
        t.wait()
        equal(tasks.locator("a").all_inner_texts(), ["1 expensive item left", "1 moderate item left", "6 inexpensive items left"])
        t.shot(window, "builder-own-top")
        moderate.scroll_into_view_if_needed()
        t.shot(window, "builder-no-bundle")
        choose("Equipment Bundle")
        equal(content.locator(".builder-cards").count(), 0)
        t.shot(window, "builder-equipment")
        content.locator(".builder-bundle span", has_text="Backpack").hover()
        t.wait(900)
        equal(page.locator("#tooltip").inner_text().strip(), "Price Category: Moderate")
        page.mouse.move(5, 5)
        step("Cyphers")
        choose("Draw 2 cyphers")
        t.wait()
        step("Summary")
        equal(tasks.inner_text().strip(), "Everything is chosen")
        t.shot(window, "builder-summary")
        content.locator(".builder-summary span", has_text="Chainmail").hover()
        t.wait(900)
        assert "Medium armor" in page.locator("#tooltip").inner_text(), "description in the summary"
        page.mouse.move(5, 5)
        assert "CYPHERSYSTEM" not in window.inner_text(), "missing texts"

    def apply():
        equal(t.js("game.actors.getName('Gorm').system.basic.type"), "")
        choose("Create Character", window)
        window.wait_for(state="detached")
        t.wait(800)
        result = t.js("""() => {
            const actor = game.actors.getName('Gorm');
            const {basic, pools, combat, settings, notes, description} = actor.system;
            const names = (type, filter = () => true) => actor.items.filter(item => item.type == type && filter(item)).map(item => item.name).sort();
            return {
                sentence: [basic.descriptor, basic.species, basic.type, basic.focus],
                pools: ['might', 'speed', 'intellect'].map(pool => [pools[pool].value, pools[pool].max, pools[pool].edge]),
                wounds: ['minor', 'moderate', 'major'].map(severity => combat.wounds[severity].max),
                freelyUse: Object.entries(settings.combat.freelyUse).filter(([, use]) => use).map(([key]) => key).sort(),
                abilities: names('ability'), trained: names('skill', item => item.system.basic.rating == 'Trained'),
                specialized: names('skill', item => item.system.basic.rating == 'Specialized'), inabilities: names('skill', item => item.system.basic.rating == 'Inability'), attacks: names('attack'),
                bundle: notes.includes('wineskin') && !notes.toLowerCase().includes('greatsword'), background: description.length > 30, amount: actor.items.size
            };
        }""")
        equal(result, {
            "sentence": ["Gloomy and Brash", "Human", "Barbarian", "Hunts"],
            # 8, +3 of the type, +2 of Gloomy, and 6 points. Brash gives +2 Speed.
            "pools": [[19, 19, 0], [11, 11, 1], [8, 8, 0]], "wounds": [6, 4, 3],
            "freelyUse": ["heavyWeapon", "lightArmor", "mediumArmor", "mediumWeapon"],
            "abilities": ["Frenzy", "Knowledge of Nature", "Sneak Attack", "Wilderness Survival", "Wounded Fury"],
            "trained": ["Athletics", "Charm", "Hacking"], "specialized": ["History"], "inabilities": ["Riding"], "attacks": ["Greatsword"],
            "bundle": True, "background": True, "amount": 21
        })
        # Nothing can be replaced by accident
        equal(page.locator(".pc-build").count(), 0)
        t.shot(page.locator(".pc").first, "builder-sheet")

    t.check("type, descriptors, species, and focus", barbarian)
    t.check("Pools, skills, and equipment", numbers)
    t.check("apply everything", apply)


run(test)
