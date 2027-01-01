"""Special cases of the character builder: superheroes, the real world, bundles, genres, and players."""

import os
import subprocess

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.js("game.settings.set('cyphersystem', 'useSpecies', true)")
    t.reload()
    window = page.locator(".builder-window")
    content = window.locator(".builder-content")
    tasks = window.locator(".builder-tasks")

    # Instead of the photos on Pexels, a picture of the same size. The square of the first photo is red.
    photo = subprocess.run(["convert", "-size", "1600x2000", "xc:blue", "-fill", "red", "-draw", "rectangle 380,240 1259,1119", "jpg:-"], check=True, capture_output=True).stdout
    def send_photo(route):
        route.fulfill(body=photo, content_type="image/jpeg", headers={"Access-Control-Allow-Origin": "*"})
    def use_test_photo(page):
        page.route("https://images.pexels.com/**", send_photo)
    use_test_photo(page)
    # Size of the picture, and the colors of two opposite corners
    SAVED = """async image => {
        await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), {width: image.naturalWidth, height: image.naturalHeight});
        const context = canvas.getContext("2d");
        context.drawImage(image, 0, 0);
        const color = (x, y) => { const [r, g, b] = context.getImageData(x, y, 1, 1).data; return r > 200 && b < 60 ? "red" : "other"; };
        return [canvas.width, canvas.height, color(4, 4), color(395, 395)];
    }"""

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
        t.wait(600)
        ann = page.locator(".cypher-sheet", has=page.locator("[name='system.basic.type']")).last
        equal(ann.locator("[name='system.basic.focus']").count(), 0)
        equal(ann.locator("[name='system.basic.type']").get_attribute("placeholder"), "Profession")
        assert "who" not in ann.locator(".pc-sentence").inner_text(), "focus in the sentence"
        t.shot(ann, "sheet-real-world")
        # It can be turned on again in the settings of the sheet
        t.open_tab(ann, "settings")
        ann.locator("summary", has_text="Rules").click()
        ann.locator("[name='system.settings.general.hasFocus']").set_checked(True, force=True)
        t.wait(600)
        equal(ann.locator("[name='system.basic.focus']").count(), 1)

    def start_over():
        """All choices can be cleared, after a question."""
        t.js("async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document) await app.close({animate: false}); }")
        open_builder("Again")
        button = window.locator("[data-action=startOver]")
        equal(button.count(), 0)
        choose("Barbarian")
        step("Pools")
        content.locator("[data-change='1']").first.click()
        t.wait()
        button.click()
        t.dialog().locator("[data-action=no]").click()
        t.wait()
        assert "Barbarian" in window.locator(".builder-sentence").inner_text(), "choices are kept"
        button.click()
        t.shot(page, "builder-start-over")
        t.dialog().locator("[data-action=yes]").click()
        t.wait(600)
        equal(tasks.inner_text(), "Choose a type")
        equal(button.count(), 0)
        step("Pools")
        equal(tasks.inner_text(), "6 points left")
        window.locator("[data-action=close]").click()
        window.wait_for(state="detached")

    def with_the_type():
        """An ability that the type already gives is marked in the flowchart."""
        t.js("async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document) await app.close({animate: false}); }")
        open_builder("Twin")
        choose("Living God")
        step("Focus")
        choose("Never Says Die")
        equal(content.locator(".content-page-chart button", has_text="Push on Through").locator("small").inner_text(), "Your type already has it")
        window.locator("[data-action=close]").click()
        window.wait_for(state="detached")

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
        equal("Leather jerkin 1" in bundles["Druid"]["items"], True)
        # Rations of the genre, one for each day. No bundle has them as text anymore.
        for name, item in (("Druid", "Iron rations (1 day) 3"), ("Medic", "Survival rations (1 day) 2")):
            assert item in bundles[name]["items"], (name, bundles[name])
            assert any(text.startswith("water for ") for text in bundles[name]["rest"]), (name, bundles[name])
        equal([name for name, bundle in bundles.items() if any("rations" in text for text in bundle["rest"])], [])
        equal("Candle 5" in bundles["Swashbuckler"]["items"], True)
        for name, item in (("Engineer", "Bolt cutter 1"), ("Soldier", "Restraints 1"), ("Survivor", "Duct tape roll (Postapocalypse) 1")):
            assert item in bundles[name]["items"], (name, bundles[name])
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

    def own_equipment():
        """Equipment of the player's choice instead of the bundle, for the genres of the type."""
        open_builder("Leaf")
        choose("Druid")
        step("Equipment")
        # The pictures depend on the interface style, and all of them exist
        pictures = set()
        for style in ("fantasy", "scienceFiction", "standard"):
            t.js("style => game.settings.set('cyphersystem', 'interfaceStyle', style)", style)
            t.reload()
            t.js("game.actors.getName('Leaf').sheet.render({force: true, position: {left: 0, top: 0}})")
            page.locator(".pc-build").click()
            t.wait(600)
            step("Equipment")
            pictures.update(content.locator(".builder-alternatives img").evaluate_all("list => Promise.all(list.map(e => e.decode().then(() => e.src)))"))
            t.shot(window, f"builder-pictures-{style}")
        equal(len(pictures), 6)
        choose("Choose Your Own")
        assert "Kevlar vest" not in content.inner_text(), "other genres"
        choose("Dagger", content.locator(".builder-weapons"))
        # All price categories are open. When one is complete, it closes and the next one moves up.
        opened = lambda: content.locator(".builder-items").evaluate_all("list => list.filter(e => e.checkVisibility()).map(e => e.dataset.section)")
        equal(opened(), ["items-expensive", "items-moderate", "items-inexpensive"])
        content.locator("[data-section=items-expensive] [data-action=chooseItem]").first.click()
        t.wait(900)
        equal(opened(), ["items-moderate", "items-inexpensive"])
        top = lambda name: content.evaluate("(e, name) => e.querySelector(`.builder-price [data-category=${name}]`).getBoundingClientRect().top - e.getBoundingClientRect().top", name)
        assert 0 <= top("expensive") < top("moderate") < 200, (top("expensive"), top("moderate"))
        t.shot(window, "builder-own-next")
        # The whole row opens and closes it, and what is missing opens with the link above
        row = lambda name: content.locator(f".builder-price [data-category={name}]")
        width = row("expensive").evaluate("e => e.getBoundingClientRect().width")
        row("expensive").click(position={"x": width - 20, "y": 10})
        t.wait()
        content.locator("[data-section=items-expensive] .chosen button").first.click()
        t.wait()
        equal(opened(), ["items-expensive", "items-moderate", "items-inexpensive"])
        row("inexpensive").click()
        # It closes smoothly
        equal(content.locator(".builder-price-items").last.evaluate("e => e.getAnimations().length"), 1)
        t.wait(600)
        equal(row("inexpensive").get_attribute("aria-expanded"), "false")
        equal(opened(), ["items-expensive", "items-moderate"])
        choose("Leather jerkin", content.locator("[data-section=items-moderate]"))
        tasks.locator("a", has_text="6 inexpensive").click()
        t.wait()
        choose("Candle", content.locator("[data-section=items-inexpensive]"))
        content.locator("[data-section=items-inexpensive] [data-change='1']").click()
        t.wait()
        t.shot(window, "builder-own-druid")
        step("Summary")
        content.evaluate("e => e.scrollTop = 0")
        t.shot(window, "builder-own-summary")
        assert "2 × Candle" in content.inner_text(), "amount in the summary"
        step("Equipment")
        choose("Equipment Bundle")
        assert "3 × Iron rations (1 day)" in content.locator(".builder-bundle").inner_text(), "amount in the bundle"
        t.shot(window, "builder-druid-bundle")
        choose("Choose Your Own")
        step("Summary")
        choose("Create Character", window)
        window.wait_for(state="detached")
        t.wait(600)
        equal(t.js("""() => {
            const actor = game.actors.getName('Leaf');
            return [actor.items.filter(i => ['attack', 'armor', 'equipment'].includes(i.type)).map(i => i.name + ' ' + (i.system.basic.quantity ?? 1)).sort(), actor.system.notes.includes('appropriate clothing')];
        }"""), [["Candle 2", "Dagger 1", "Leather jerkin 1"], True])

    def cyphers():
        """Two random cyphers, or three with Cypher Use. Only GMs can draw again."""
        open_builder("Hex")
        # Without a type, the step for equipment leads to the types
        step("Equipment")
        equal((tasks.inner_text(), content.inner_text().strip()), ("Choose a type", ""))
        tasks.locator("a").click()
        content.locator(".builder-cards button", has_text="Sorcerer").wait_for()
        t.wait()
        step("Cyphers")
        equal(tasks.inner_text(), "Draw 2 cyphers")
        drawn = lambda: t.js("game.actors.getName('Hex').getFlag('cyphersystem', 'startingCyphers')")
        choose("Draw 2 cyphers")
        t.wait()
        first = drawn()
        equal((len(first), len(set(first)), content.locator(".builder-cypher").count(), tasks.inner_text().strip()), (2, 2, 2, "Everything is chosen"))
        t.shot(window, "builder-cyphers")
        content.locator("[data-action=redrawCypher]").first.hover()
        t.wait()
        tooltip = page.locator("#tooltip")
        equal((tooltip.inner_text().strip(), tooltip.evaluate("e => getComputedStyle(e).backgroundImage + getComputedStyle(e).backgroundColor == 'nonergba(0, 0, 0, 0)'")), ("Draw another cypher instead", False))
        t.shot(page, "builder-cypher-tooltip")
        content.locator("[data-action=redrawCypher]").first.click()
        t.wait()
        second = drawn()
        assert second[0] not in first and second[1] == first[1], (first, second)
        # Starting over keeps them, and a type with a higher limit gets another one
        step("Type")
        choose("Sorcerer")
        choose("Start Over", window)
        page.locator(".cypher-dialog [data-action=yes]").click()
        t.wait(600)
        equal(drawn(), second)
        choose("Sorcerer")
        step("Cyphers")
        choose("Draw 1 cypher")
        t.wait()
        equal((drawn()[:2], len(drawn())), (second, 3))
        step("Summary")
        choose("Create Character", window)
        window.wait_for(state="detached")
        t.wait(600)
        equal(t.js("""() => {
            const actor = game.actors.getName('Hex');
            return [actor.items.filter(i => i.type == 'cypher').length, actor.system.equipment.cypherLimit, actor.system.settings.equipment.cyphers.active, actor.getFlag('cyphersystem', 'startingCyphers') ?? null];
        }"""), [3, 3, True, None])
        # Only standard ones, and manifest ones without the two highest powers
        kinds = t.js("""async () => {
            const {startingCyphers} = await import('/systems/cyphersystem/module/utilities/loot.js');
            const {cypherKind, cypherPower} = await import('/systems/cyphersystem/module/utilities/cypher-types.js');
            const cyphers = await startingCyphers(1000);
            return [...new Set(cyphers.map(c => (cypherKind(c) + ' ' + cypherPower(c)).trim()))].sort();
        }""")
        equal(kinds, ["manifest advanced", "manifest low", "manifest medium", "standard"])
        t.js("game.settings.set('cyphersystem', 'drawCyphers', false)")
        open_builder("Plain Hex")
        equal(window.locator(".builder-steps a", has_text="Cyphers").count(), 0)
        window.locator("[data-action=close]").click()
        window.wait_for(state="detached")
        t.js("game.settings.set('cyphersystem', 'drawCyphers', true)")

    def identity():
        """A name and an uploaded portrait, also for the token."""
        open_builder("New Character")
        # Photos have a spinner while they load
        waiting = []
        hold = lambda route: waiting.append(route)
        page.route("https://images.pexels.com/**", hold)
        step("Name and Portrait")
        field = content.locator("[name=characterName]")
        equal(field.input_value(), "New Character")
        field.fill("")
        field.press("Tab")
        t.wait()
        equal(tasks.inner_text(), "Enter a name")
        sentence = lambda: " ".join(window.locator(".builder-sentence").inner_text().split())
        equal(sentence(), "I am a Descriptor Species Type who Focus")
        content.locator("[name=characterName]").fill("Élodie <b>")
        content.locator("[name=characterName]").press("Tab")
        t.wait()
        equal(sentence(), "Élodie <b> is a Descriptor Species Type who Focus")
        # Photos had a spinner while they loaded
        gallery = content.locator(".portrait-gallery")
        assert len(waiting) == gallery.locator("i:visible").count() > 0, len(waiting)
        t.shot(window, "portrait-gallery-loading")
        page.unroute("https://images.pexels.com/**", hold)
        for route in waiting:
            send_photo(route)
        page.wait_for_function("!document.querySelector('.portrait-gallery .loading')", timeout=60000)
        everything = gallery.locator("button").count()
        pictures = gallery.locator("button img")
        sizes = pictures.evaluate_all("async images => { for (const image of images) await image.decode(); return images.map(image => image.naturalWidth); }")
        equal(sorted(sizes), [280] * len(waiting) + [400] * (everything - len(waiting)))
        equal(gallery.locator("[data-tooltip$='(Pexels)'], [data-tooltip$='(Wikimedia)']").count(), everything)
        t.shot(window, "portrait-gallery")
        # Each portrait has a tag, and the selector shows only those
        seen = {}
        for tag in ("Fantasy", "Modern", "Sci-Fi"):
            content.locator(".builder-portrait-tags button", has_text=tag).click()
            t.wait()
            seen[tag] = set(gallery.locator("button:visible").evaluate_all("list => list.map(e => e.dataset.tooltip)"))
            assert 3 < len(seen[tag]) < everything, (tag, len(seen[tag]))
        equal(len(set.union(*seen.values())), everything)
        content.locator(".builder-portrait-tags button", has_text="All").click()
        t.wait()
        equal(gallery.locator("button:visible").count(), everything)
        gallery.locator("[data-photo='29426270']").click()
        page.wait_for_function("document.querySelector('.builder-portrait img').src.endsWith('/pexels-29426270.webp')")
        portrait = content.locator(".builder-portrait img")
        equal(portrait.evaluate(SAVED), [400, 400, "red", "red"])
        t.wait()
        equal(gallery.locator("[aria-pressed=true]").evaluate_all("list => list.map(e => e.dataset.photo)"), ["29426270"])
        equal(gallery.locator(".loading").count(), 0)
        gallery.locator("button[data-path^='systems/']").last.click()
        t.wait()
        assert "/icons/portraits/" in portrait.get_attribute("src"), "portrait isn't chosen"
        # The last one is far down, and the large version comes into view
        page.wait_for_function("document.querySelector('.builder-content').scrollTop == 0")
        t.shot(window, "builder-portrait-chosen")
        content.locator("[name=portraitFile]").set_input_files({"name": "notes.txt", "mimeType": "text/plain", "buffer": b"no"})
        t.wait()
        assert "isn’t a picture" in t.notifications(), "wrong file"
        content.locator("[name=portraitFile]").set_input_files(f"{os.environ['PORTRAITS']}/barbarian.webp")
        page.wait_for_function("document.querySelector('.builder-portrait img')?.src.includes('/worlds/test/')")
        t.wait()
        equal(content.locator(".builder-portrait img").evaluate("e => e.decode().then(() => e.naturalWidth > 100)"), True)
        t.shot(window, "builder-identity")
        choose("Choose From the Server")
        page.locator("#file-picker").wait_for()
        page.locator("#file-picker [data-action=close]").click()
        step("Summary")
        content.evaluate("e => e.scrollTop = 0")
        t.shot(window, "builder-identity-summary")
        # The bar has the color of the glow, which depends on the interface style
        colors = {}
        for style in ("fantasy", "scienceFiction", "standard"):
            t.js("style => { document.body.className = document.body.className.replace(/cypher-style-\\w+/, 'cypher-style-' + style); }", style)
            t.shot(window, f"builder-bar-{style}")
            colors[style] = tasks.evaluate("e => getComputedStyle(e).backgroundColor")
        equal(len(set(colors.values())), 3)
        # What is missing in all steps, with a link to the place in the step
        equal(tasks.locator("a").all_inner_texts(), ["Choose a type", "Choose a descriptor", "Choose a species", "Choose a focus", "6 points left", "Choose 2 skills", "Draw 2 cyphers"])
        step("Descriptor")
        choose("Appealing")
        equal(sentence(), "Élodie <b> is an Appealing Species Type who Focus")
        step("Summary")
        tasks.locator("a", has_text="2 skills").click()
        content.locator("[data-section=skills]").wait_for()
        t.wait()
        equal(content.locator("[data-section=skills]").evaluate("e => e.getAnimations().length"), 1)
        step("Summary")
        choose("Create Character", window)
        window.wait_for(state="detached")
        t.wait(600)
        equal(t.js("""() => {
            const actor = game.actors.getName('Élodie <b>');
            const isUploaded = src => /^worlds\\/test\\/[^/]+\\.webp$/.test(src);
            return [isUploaded(actor.img), actor.prototypeToken.name, isUploaded(actor.prototypeToken.texture.src)];
        }"""), [True, "Élodie <b>", True])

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
        t.wait(600)
        species = page.locator(".cypher-sheet [name='system.basic.species']")
        equal(species.count(), 0)
        # A character that already has a species keeps it on the sheet
        t.js("game.actors.getName('Plain').update({'system.basic.species': 'Human'})")
        t.wait(600)
        equal(species.input_value(), "Human")

    def genres():
        t.js("game.settings.set('cyphersystem', 'genres', ['space-opera'])")
        t.reload()
        open_builder("Star")
        equal(content.locator("button", has_text="Barbarian").count(), 0)
        equal(content.locator("button", has_text="Android").count(), 1)
        # An open window changes at once
        t.js("game.settings.set('cyphersystem', 'genres', ['postapocalypse'])")
        t.wait(800)
        equal([content.locator("button", has_text=name).count() for name in ("Android", "Dealer")], [0, 1])
        t.js("game.settings.set('cyphersystem', 'genres', ['space-opera'])")
        t.wait(800)
        equal([content.locator("button", has_text=name).count() for name in ("Android", "Dealer")], [1, 0])
        # Very expensive and exorbitant weapons aren't for new characters, unless the bundle has one
        choose("Soldier")
        content.locator(".content-page-edge").scroll_into_view_if_needed()
        equal(content.locator(".content-page-edge").evaluate("e => getComputedStyle(e).borderLeftWidth"), "1px")
        t.shot(window, "builder-edge-separator")
        step("Equipment")
        very_expensive = ["Vacuum assault rifle", "Vacuum pistol", "Heavy blaster rifle", "Heavy blaster pistol", "Monomolecular blade", "Blast cannon"]
        offered = lambda: [name for name in content.locator(".builder-weapons button").all_inner_texts() if name.strip() in very_expensive]
        equal(offered(), ["Vacuum assault rifle"])
        t.shot(window, "builder-bundle-weapon")
        choose("Choose Your Own")
        equal(offered(), [])
        assert content.locator(".builder-weapons button").count() > 5, "other weapons"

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
        own.locator(".builder-steps a", has_text="Cyphers").click()
        own.locator("button", has_text="Draw 2 cyphers").click()
        own.locator(".builder-cypher").first.wait_for()
        equal((own.locator(".builder-cypher").count(), own.locator("[data-action=drawCyphers], [data-action=redrawCypher]").count()), (2, 0))
        # They ask the GM for other ones
        names = lambda: own.locator(".builder-cypher h3").evaluate_all("list => list.map(e => e.firstChild.textContent.trim())")
        before = names()
        requests = own.locator("[data-action=requestCypher]")
        for left in (1, 0):
            requests.first.click()
            own.wait_for_function("left => document.querySelectorAll('[data-action=requestCypher]').length == left", arg=left)
        equal(own.locator(".builder-requested").count(), 2)
        t.shot(own.locator(".builder-window"), "builder-cyphers-requested")
        gm.evaluate("() => { ui.sidebar.changeTab('chat', 'primary'); ui.sidebar.expand(); }")
        cards = gm.locator("#chat .chat-message:has(.roll-card)")
        cards.filter(has_text=before[1]).last.wait_for()
        t.wait(400)
        # The sheets of the characters cover it
        gm.evaluate("async () => { for (const app of [...foundry.applications.instances.values()]) if (app.document?.documentName == 'Actor') await app.close({animate: false}); }")
        t.shot(cards.last, "cypher-request")
        # Twice at the same time only counts once
        gm.locator("#chat .cypher-request").first.locator("a").first.evaluate("button => { button.click(); button.click(); }")
        own.wait_for_function("document.querySelectorAll('.builder-requested').length == 1")
        gm.locator("#chat .cypher-request").first.locator("a").last.click()
        own.wait_for_function("document.querySelectorAll('.builder-requested').length == 0")
        t.wait()
        after = names()
        assert after[0] not in before and after[1] == before[1], (before, after)
        equal(gm.locator("#chat .cypher-request-answer").all_inner_texts(), [f"Replaced with {after[0]}", "Declined"])
        equal(own.locator("[data-action=requestCypher]").count(), 2)
        use_test_photo(t.page)
        own.locator(".builder-steps a", has_text="Name and Portrait").click()
        t.wait()
        # Players can't upload files by default
        equal(own.locator(".builder-portrait-heading button").count(), 0)
        # The GM's browser saves the photo for them
        own.locator(".portrait-gallery [data-photo='6203471']:not(.loading)").click()
        t.page.wait_for_function("document.querySelector('.builder-portrait img').src.endsWith('/pexels-6203471.webp')")
        equal(own.locator(".builder-portrait img").evaluate(SAVED)[:2], [400, 400])
        equal(t.js("game.users.activeGM.query('cyphersystem.savePhoto', {id: 1}).then(() => 'saved', () => 'refused')"), "refused")
        assert "Your GM can add another portrait" in own.locator(".builder-content").inner_text(), "hint without permission"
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

    t.check("superhero with power shifts", superhero)
    t.check("character of the real world", real_world)
    t.check("start over", start_over)
    t.check("ability of the type", with_the_type)
    t.check("equipment bundles", bundles)
    t.check("own equipment", own_equipment)
    t.check("cyphers", cyphers)
    t.check("name and portrait", identity)
    t.check("without species", species)
    t.check("genres of the world", genres)
    t.check("as a player", player)
    t.check("not with the classic rules", classic)


run(test)
