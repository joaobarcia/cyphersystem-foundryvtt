"""Building a new character of the new Cypher step by step."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.js("game.settings.set('cyphersystem', 'useSpecies', true)")
    t.reload()
    window = page.locator(".builder-window")
    content = window.locator(".builder-content")

    def open_builder(name):
        t.js("""async name => {
            const actor = await Actor.create({name, type: 'pc', ownership: {default: 3}});
            await actor.sheet.render({force: true, position: {left: 0, top: 0}});
        }""", name)
        page.locator(".pc-build").last.click()
        window.wait_for()
        t.wait(600)

    def step(name):
        window.locator(".builder-steps a", has_text=name).first.click()
        t.wait()

    def choose(name, within=None):
        (within or content).locator("button", has_text=name).first.click()
        t.wait()

    def barbarian():
        open_builder("Gorm")
        t.shot(window, "builder-types")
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
        choose("Hunts")
        chart = content.locator(".content-page-chart")
        for name in ("Hunter’s Determination", "Knowledge of Nature", "Sneak Attack"):
            chart.locator("button", has_text=name).first.click()
            t.wait()
        # Only two, so the first one is replaced
        equal(chart.locator(".chosen").evaluate_all("list => list.map(e => e.innerText.trim().replace(/\\s+/g, ' '))"), ["Knowledge of Nature", "Sneak Attack"])
        chart.evaluate("e => e.scrollIntoView({block: 'start'})")
        page.mouse.move(5, 5)
        t.wait(700)
        t.shot(window, "builder-focus")

    def numbers():
        step("Pools")
        plus = content.locator(".builder-rows > div").first.locator("[data-change='1']")
        for _ in range(6):
            plus.click()
            t.wait(250)
        equal(plus.is_disabled(), True)
        choose("Might", content.locator(".builder-chips").nth(0))
        choose("Speed", content.locator(".builder-chips").nth(1))
        t.shot(window, "builder-pools")
        step("Skills")
        choose("History", content.locator(".builder-chips").nth(0))
        choose("Hacking", content.locator(".builder-chips").nth(1))
        own = content.locator(".builder-chips").nth(2)
        # The second time makes it specialized, the third time removes it. Then a skill of the descriptor, too.
        athletics = own.locator("button", has_text="Athletics")
        texts = []
        for _ in range(3):
            athletics.click()
            t.wait()
            texts.append(athletics.inner_text().split())
        equal(texts, [["Athletics", "Trained"], ["Athletics", "Specialized"], ["Athletics"]])
        choose("History", own)
        equal(own.locator("button", has_text="History").inner_text().split(), ["History", "Specialized"])
        choose("Athletics", own)
        choose("Take another skill")
        choose("Charm", own)
        choose("Riding", content.locator(".builder-chips").last)
        t.shot(window, "builder-skills")
        step("Equipment")
        choose("Remove the bundle")
        equal(window.locator(".builder-footer").inner_text().split("\n")[0], "Choose a weapon")
        # One weapon, so another one replaces it. With the bundle, its weapon is used instead.
        choose("Dagger")
        choose("Rapier")
        equal(content.locator(".builder-cards .chosen").all_inner_texts(), ["Rapier"])
        t.shot(window, "builder-no-bundle")
        choose("Take the bundle")
        equal(content.locator("button", has_text="Remove the bundle").count(), 1)
        equal(content.locator(".builder-cards").count(), 0)
        t.shot(window, "builder-equipment")
        content.locator(".builder-bundle span", has_text="Backpack").hover()
        t.wait(900)
        equal(page.locator("#tooltip").inner_text().strip(), "Price Category: Moderate")
        page.mouse.move(5, 5)
        step("Summary")
        equal(content.locator(".builder-open").count(), 0)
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
            "bundle": True, "background": True, "amount": 18
        })
        # Nothing can be replaced by accident
        equal(page.locator(".pc-build").count(), 0)
        t.shot(page.locator(".pc").first, "builder-sheet")

    def superhero():
        t.js("async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document) await app.close({animate: false}); }")
        open_builder("Zeal")
        choose("Living God")
        step("Second Focus")
        step("Powers")
        content.locator("[data-action=chooseOrigin]").first.click()
        t.wait()
        rows = content.locator(".builder-rows > div")
        for row in (0, 0, 0, 1, 1, 2):
            rows.nth(row).locator("[data-change='1']").click()
            t.wait(250)
        equal(content.locator("[data-change='1']:not(:disabled)").count(), 0)
        content.evaluate("e => e.scrollTop = 0")
        t.shot(window, "builder-powers")

        # The choices are still there after the window was closed or the page was loaded again
        window.locator("[data-action=close]").click()
        t.reload()
        t.js("game.actors.getName('Zeal').sheet.render({force: true, position: {left: 0, top: 0}})")
        page.locator(".pc-build").click()
        t.wait(600)
        assert "Living God" in window.locator(".builder-sentence").inner_text(), "choices are gone"
        step("Summary")
        t.shot(window, "builder-open")
        choose("Create Character", window)
        window.wait_for(state="detached")
        t.wait(800)
        equal(t.js("""() => {
            const actor = game.actors.getName('Zeal');
            return [actor.system.basic.type, actor.items.filter(item => item.type == 'power-shift').map(item => item.system.basic.shifts).sort(), actor.system.pools.might.max, actor.items.some(item => item.name == 'Adhesive Mobility')];
        }"""), ["Living God", [1, 2, 3], 18, True])

    def real_world():
        t.js("async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document) await app.close({animate: false}); }")
        open_builder("Ann")
        choose("Real-World Character")
        content.locator("[name=profession]").fill("Lawyer")
        content.locator("[name=profession]").press("Tab")
        t.wait()
        equal(window.locator(".builder-steps a", has_text="Focus").count(), 0)
        t.shot(window, "builder-profession")
        step("Skills")
        assert "3 left" in content.inner_text(), "skill for the profession"
        step("Summary")
        choose("Create Character", window)
        window.wait_for(state="detached")
        equal(t.js("game.actors.getName('Ann').system.basic.type"), "Lawyer")

    def with_the_type():
        """An ability that the type already gives is marked in the flowchart."""
        t.js("async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document) await app.close({animate: false}); }")
        open_builder("Twin")
        choose("Living God")
        step("Focus")
        choose("Never Says Die")
        equal(content.locator(".content-page-chart button", has_text="Push on Through").locator("small").inner_text(), "Your type already has it")
        window.locator("[data-action=close]").click()

    def bundles():
        """Everything of the bundles that is in the compendium becomes an item, with its quantity."""
        bundles = t.js("""async () => {
            const {readBundle} = await import('/systems/cyphersystem/module/utilities/equipment-bundle.js');
            const types = await game.packs.get('cyphersystem.new-cypher-types').getDocuments();
            return Object.fromEntries(types.map(type => {
                const {items, rest, weapon} = readBundle(type);
                return [type.name, {items: items.map(({uuid, amount}) => fromUuidSync(uuid).name + ' ' + amount), rest, weapon}];
            }));
        }""")
        for name, bundle in bundles.items():
            assert not any("@" in text or "}" in text for text in bundle["rest"] + [bundle["weapon"]]), name
        equal("Dagger 2" in bundles["Rogue"]["items"], True)
        equal("Arrows (12) 2" in bundles["Archer"]["items"], True)
        equal(bundles["Cleric"]["weapon"], "a mace or hammer")
        equal([name for name in bundles["Cleric"]["items"] if name in ("Mace 1", "Hammer 1")], [])
        equal(bundles["Fighter"]["weapon"], "a sword")

        # Only weapons that can be used freely, one of them for the bundle
        open_builder("Mender")
        choose("Cleric")
        step("Equipment")
        assert "a mace or hammer" in content.inner_text(), "weapon of the bundle"
        equal(content.locator("h4").all_inner_texts(), ["Light", "Medium"])
        choose("Mace")
        choose("Hammer")
        equal(content.locator(".builder-cards .chosen").all_inner_texts(), ["Hammer"])
        t.shot(window, "builder-cleric")
        # A kind of weapon of any weight
        step("Type")
        choose("Choose another")
        choose("Axe Fighter")
        step("Equipment")
        medium = content.locator(".builder-cards").nth(1)
        equal(medium.locator("button").all_inner_texts(), ["Battleaxe"])
        equal(content.locator("h4").all_inner_texts(), ["Light", "Medium"])
        window.locator("[data-action=close]").click()
        window.wait_for(state="detached")

    def species():
        """Without species in the world, a draft that already has one ignores it."""
        open_builder("Plain")
        step("Species")
        choose("Human")
        equal(window.locator(".builder-steps a", has_text="Second Descriptor").count(), 1)
        t.js("game.settings.set('cyphersystem', 'useSpecies', false)")
        t.reload()
        t.js("game.actors.getName('Plain').sheet.render({force: true, position: {left: 0, top: 0}})")
        page.locator(".pc-build").click()
        t.wait(600)
        equal(window.locator(".builder-steps a", has_text="Species").count(), 0)
        equal(window.locator(".builder-steps a", has_text="Second Descriptor").count(), 0)
        assert "Human" not in window.locator(".builder-sentence").inner_text(), "species in the sentence"
        step("Summary")
        choose("Create Character", window)
        window.wait_for(state="detached")
        equal(t.js("game.actors.getName('Plain').system.basic.species"), "")

    def genres():
        t.js("game.settings.set('cyphersystem', 'genres', ['space-opera'])")
        t.reload()
        open_builder("Star")
        equal(content.locator("button", has_text="Barbarian").count(), 0)
        equal(content.locator("button", has_text="Android").count(), 1)

    def player():
        """Players can build their own characters."""
        t.js("""async () => {
            const pat = await User.create({name: 'Pat', role: 1});
            const actor = await Actor.create({name: 'Mine', type: 'pc', ownership: {[pat.id]: 3}});
            await Actor.create({name: 'Other', type: 'pc', ownership: {default: 2}});
        }""")
        gm = t.page
        own = t.login("Pat")
        t.wait(500)
        t.js("game.actors.getName('Other').sheet.render({force: true})")
        t.wait(800)
        equal(own.locator(".pc-build").count(), 0)
        t.js("async () => { await game.actors.getName('Other').sheet.close({animate: false}); await game.actors.getName('Mine').sheet.render({force: true, position: {left: 0, top: 0}}); }")
        own.locator(".pc-build").click()
        own.locator(".builder-cards button", has_text="Android").click()
        t.wait()
        own.locator(".builder-steps a", has_text="Summary").click()
        t.wait()
        own.locator("button", has_text="Create Character").click()
        own.locator(".builder-window").wait_for(state="detached")
        t.wait(600)
        equal(t.js("[game.actors.getName('Mine').system.basic.type, game.actors.getName('Mine').items.size > 5]"), ["Android", True])
        t.page = gm

    def classic():
        t.set_edition(False)
        t.reload()
        t.js("async () => { const actor = await Actor.create({name: 'Old', type: 'pc'}); await actor.sheet.render({force: true}); }")
        t.wait(800)
        equal(page.locator(".pc-build").count(), 0)

    t.check("type, descriptors, species, and focus", barbarian)
    t.check("Pools, skills, and equipment", numbers)
    t.check("apply everything", apply)
    t.check("superhero with power shifts", superhero)
    t.check("character of the real world", real_world)
    t.check("ability of the type", with_the_type)
    t.check("equipment bundles", bundles)
    t.check("without species", species)
    t.check("genres of the world", genres)
    t.check("as a player", player)
    t.check("not with the classic rules", classic)


run(test)
