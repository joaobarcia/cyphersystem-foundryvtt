"""The compendiums with content of the new Cypher."""

import re

from harness import equal, run

PACKS = {
    "types": 49, "foci": 42, "descriptors": 33, "species": 20, "genre-abilities": 4,
    "abilities": 697, "skills": 58, "cyphers": 198, "equipment": 210,
}


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js("Actor.create({name: 'Tess', type: 'pc'})")
    item = lambda name: t.js("name => game.actors.getName('Tess').items.getName(name)?.toObject().system", name)

    def complete():
        equal(t.js("""async names => {
            const sizes = {};
            for (const name of names) sizes[name] = (await game.packs.get('cyphersystem.new-cypher-' + name).getDocuments()).length;
            return sizes;
        }""", list(PACKS)), PACKS)
    t.check("compendiums are complete", complete)

    t.js("() => { ui.sidebar.expand(); ui.sidebar.changeTab('compendium', 'primary'); }")
    t.wait()
    page.locator("#compendium .folder-header", has_text="Cypher (2026)").click()
    t.wait()
    t.shot(page.locator("#sidebar"), "content-compendiums")
    t.js("ui.sidebar.collapse()")

    def links():
        # Links in the text, and in the data for applying an entry to a character
        equal(t.js("""async names => {
            const broken = [];
            let count = 0;
            for (const name of names) {
                const documents = await game.packs.get('cyphersystem.new-cypher-' + name).getDocuments();
                for (const document of documents) {
                    const text = JSON.stringify(document.toObject());
                    for (const [uuid, pack, id] of text.matchAll(/Compendium\\.(cyphersystem\\.[a-z-]+)\\.\\w+\\.(\\w+)/g)) {
                        count++;
                        if (!game.packs.get(pack)?.index.has(id)) broken.push(document.name + ' ' + uuid);
                    }
                }
            }
            return (count > 2000) ? broken : ['only ' + count + ' links'];
        }""", list(PACKS)), [])
    t.check("all links work", links)

    def icons():
        equal(t.js("""async () => {
            const missing = [];
            for (const pack of ['equipment', 'cyphers']) {
                const items = await game.packs.get('cyphersystem.new-cypher-' + pack).getDocuments();
                for (const item of items) {
                    const icons = Object.values(item.flags.cyphersystem.icons ?? {});
                    for (const icon of [item.img, ...icons]) {
                        const response = await fetch(icon, {method: 'HEAD'});
                        if (!response.ok || !icon.startsWith('icons/')) missing.push(item.name);
                    }
                }
            }
            return missing;
        }"""), [])
    t.check("equipment and cyphers have icons", icons)

    def cypher_kinds():
        equal(t.js("""async () => {
            const cyphers = await game.packs.get('cyphersystem.new-cypher-cyphers').getDocuments();
            const count = kind => cyphers.filter(cypher => cypher.flags.cyphersystem.cypherKind == kind).length;
            return [count('nonstandard'), count('powerBoost'), cyphers.filter(cypher => cypher.system.basic.type[0] == 2).length];
        }"""), [21, 9, 103])
    t.check("types of cyphers", cypher_kinds)

    def data():
        flags = lambda pack, name: t.js("""async ([pack, name]) => {
            const documents = await game.packs.get('cyphersystem.new-cypher-' + pack).getDocuments();
            return documents.find(document => document.name == name).flags.cyphersystem;
        }""", [pack, name])
        barbarian = flags("types", "Barbarian")
        equal(barbarian["genres"], ["dungeon-fantasy", "swords-and-sorcery"])
        equal(barbarian["changes"]["pools"], {"might": 3, "speed": 1})
        equal(barbarian["changes"]["wounds"], {"minor": 3, "moderate": 1})
        equal(barbarian["changes"]["freelyUse"], ["mediumWeapon", "heavyWeapon", "lightArmor", "mediumArmor"])
        equal(len(barbarian["changes"]["abilities"]), 3)
        equal(flags("descriptors", "Gloomy")["changes"]["choosePool"], {"points": 2, "from": ["speed", "might"]})
        equal(len(flags("species", "Naron")["changes"]["skills"]), 2)
        equal({a["tier"] for a in flags("foci", "Hunts")["changes"]["abilities"]}, {1, 2, 3, 4, 5, 6})
        equal(flags("cyphers", "Adhesion Bomb")["names"],
              {"standard": "Adhesion Bomb", "fantasy": "Scroll of Web", "scienceFiction": "Restraint Grenade"})
    t.check("genres, changes, and names are saved", data)

    def open_entry(pack, name):
        t.js("""async ([pack, name]) => {
            for (const app of foundry.applications.instances.values()) if (app.document?.documentName == 'JournalEntry') await app.close({animate: false});
            const entry = (await game.packs.get('cyphersystem.new-cypher-' + pack).getDocuments()).find(entry => entry.name == name);
            await entry.sheet.render({force: true, position: {left: 20, top: 20, width: 620, height: 880}});
        }""", [pack, name])
        sheet = page.locator(".journal-sheet").last
        sheet.locator("a.content-link").first.wait_for()
        t.wait(500)
        return sheet

    actor = t.open_sheet("Tess", "skills")
    t.js("game.actors.getName('Tess').sheet.setPosition({left: 680, top: 20})")

    def shown(name):
        """Dropping an item opens its tab."""
        row = actor.locator(".tab.active li.item", has_text=re.compile(name, re.I)).first
        row.wait_for()
        page.wait_for_function("e => e.classList.contains('dropped')", arg=row.element_handle())
        inside = row.evaluate("e => { const [row, tab] = [e, e.closest('.tab')].map(e => e.getBoundingClientRect()); return row.top >= tab.top && row.bottom <= tab.bottom; }")
        equal(inside, True)
        t.shot(actor, "content-dropped")
        return actor.locator(".tab.active").get_attribute("data-tab")

    def drag(pack, name, links):
        sheet = open_entry(pack, name)
        t.shot(page, "content-" + name.lower().replace(" ", "-"))
        for link in links:
            sheet.locator("a.content-link", has_text=link).first.drag_to(actor.locator(".window-content"), target_position={"x": 300, "y": 40})
            page.wait_for_function("name => game.actors.getName('Tess').items.some(i => i.name.toLowerCase() == name.toLowerCase())", arg=link)
            equal((link, shown(link)), (link, "combat" if link in ("greatsword", "chainmail") else "skills"))

    def barbarian():
        drag("types", "Barbarian", ["Frenzy", "Wounded Fury", "greatsword", "chainmail"])
        equal(item("Frenzy")["basic"], {"cost": "1+", "pool": "Intellect"})
        equal(item("Greatsword")["basic"]["damage"], 6)
        equal(item("Chainmail")["basic"]["type"], "medium armor")
    t.check("drag from a type", barbarian)

    t.check("drag from a focus", lambda: drag("foci", "Blazes With Fire", ["Shroud of Flame", "Gentle Warmth"]))

    def brash():
        drag("descriptors", "Brash", ["initiative"])
        assert item("Initiative")["settings"]["general"]["initiative"], "not an initiative skill"
        equal(item("Initiative")["settings"]["rollButton"]["pool"], "Speed")
    t.check("drag from a descriptor", brash)

    def cypher():
        t.js("game.packs.get('cyphersystem.new-cypher-cyphers').render(true, {left: 20, top: 20})")
        directory = page.locator(".application.compendium-directory, .application.compendium").last
        directory.wait_for()
        t.wait(500)
        directory.locator(".folder-header", has_text="Manifest Cyphers").click()
        t.wait(300)
        t.shot(page, "content-cyphers")
        directory.locator(".directory-item.entry", has_text="Darksight").drag_to(actor.locator(".window-content"), target_position={"x": 300, "y": 40})
        page.wait_for_function("game.actors.getName('Tess').items.some(i => i.name == 'Darksight')")
        equal(item("Darksight")["basic"]["level"], "6")
        equal(shown("Darksight"), "items")
        # Equipment asks for the quantity first
        t.open_tab(actor, "skills")
        for _ in range(2):
            t.js("""async () => {
                const rope = (await game.packs.get('cyphersystem.new-cypher-equipment').getDocuments()).find(item => item.name == 'Rope');
                const sheet = game.actors.getName('Tess').sheet;
                sheet._onDropItem({preventDefault: () => {}, target: sheet.element}, {type: 'Item', uuid: rope.uuid});
            }""")
            t.dialog().locator("button[data-action=move]").click()
            equal(shown("Rope"), "items")
            t.wait(500)
            t.open_tab(actor, "skills")
        equal(item("Rope")["basic"]["quantity"], 2)
    t.check("drag a cypher", cypher)

    def pay():
        actor.locator("li.item", has_text="Gentle Warmth").click(position={"x": 300, "y": 14})
        t.roll_dialog().locator("[data-action=pay]").first.click()
        t.wait(700)
        equal(t.js("game.actors.getName('Tess').system.pools.intellect.value"), 7)
    t.check("pay for an ability", pay)
    t.shot(actor, "content-sheet")

    def stunstick():
        t.js("""async () => {
            const items = await game.packs.get('cyphersystem.new-cypher-equipment').getDocuments();
            await game.actors.getName('Tess').createEmbeddedDocuments('Item', [items.find(i => i.name == 'Stunstick').toObject()]);
        }""")
        equal(item("Stunstick")["basic"]["damage"], 0)
    t.check("special damage is kept", stunstick)

    def ranged():
        pools = t.js("""async () => {
            const items = await game.packs.get('cyphersystem.new-cypher-equipment').getDocuments();
            return ['Bow', 'Heavy rifle', 'Hammer', 'Broadsword'].map(name => items.find(i => i.name == name).system.settings.rollButton.pool);
        }""")
        equal(pools, ["Speed", "Speed", "Pool", "Pool"])
    t.check("ranged weapons use Speed", ranged)

    def pictures():
        missing = t.js("""async () => {
            const missing = [];
            for (const pack of game.packs.filter(pack => pack.collection.startsWith('cyphersystem.new-cypher-'))) {
                for (const entry of await pack.getDocuments()) {
                    const picture = entry.img ?? entry.flags.cyphersystem.icon;
                    if (!picture?.startsWith('icons/')) missing.push(entry.name);
                }
            }
            return missing;
        }""")
        equal(missing, [])
        for pack in ("abilities", "types"):
            t.js("pack => game.packs.get('cyphersystem.new-cypher-' + pack).render(true, {left: 20, top: 20})", pack)
            directory = page.locator(".application.compendium-directory, .application.compendium").last
            directory.locator("[data-entry-id] img").first.wait_for()
            t.wait(500)
            t.shot(directory, "content-pictures-" + pack)
            equal(directory.locator("[data-entry-id]:not(:has(img)), [data-entry-id] i").count(), 0)
            t.js("pack => game.packs.get('cyphersystem.new-cypher-' + pack).apps.forEach(app => app.close({animate: false}))", pack)
    t.check("every entry has a picture", pictures)

    def cypher_style():
        def set_style(style):
            t.js("style => game.settings.set('cyphersystem', 'cypherStyle', style)", style)
            t.reload()
        shown = lambda: t.js("(({name, img}) => [name, img])(game.actors.getName('Tess').items.get(id))".replace("id", repr(bomb)))
        saved = lambda: t.js("game.actors.getName('Tess').items.get(id)._source.name".replace("id", repr(bomb)))
        bomb = t.js("""async () => {
            const cypher = (await game.packs.get('cyphersystem.new-cypher-cyphers').getDocuments()).find(i => i.name == 'Adhesion Bomb');
            return (await game.actors.getName('Tess').createEmbeddedDocuments('Item', [cypher.toObject()]))[0].id;
        }""")
        equal(shown()[0], "Adhesion Bomb")

        set_style("fantasy")
        equal(shown(), ["Scroll of Web", "icons/sundries/scrolls/scroll-bound-white-tan.webp"])
        equal(saved(), "Adhesion Bomb")
        sheet = t.open_sheet("Tess", "items")
        row = sheet.locator("li.item", has_text="Scroll of Web")
        equal(row.locator(".standard-name").inner_text(), "Adhesion Bomb")
        t.shot(sheet, "content-cypher-style")
        # The chat has both names, and the description doesn't list them again
        row.click(button="right")
        t.new_message(page.locator("#context-menu .context-item", has_text="Send to Chat").click)
        message = page.locator(".chat-message").last
        assert "Scroll of Web" in message.inner_text() and "Adhesion Bomb" in message.inner_text(), message.inner_text()
        assert "Genre Items" not in message.inner_text()
        message.scroll_into_view_if_needed()
        t.wait(500)
        t.shot(message, "content-cypher-chat")

        # Saving the sheet of the item keeps the standard name
        t.js("id => game.actors.getName('Tess').items.get(id).sheet.render(true)", bomb)
        item_sheet = page.locator(".application.item-sheet").last
        item_sheet.wait_for()
        equal(item_sheet.locator("[name=name]").input_value(), "Scroll of Web")
        equal(item_sheet.locator("[name='system.basic.level']").count(), 0)
        t.js("id => game.actors.getName('Tess').items.get(id).update({'system.basic.level': '8'})", bomb)
        t.wait()
        equal(t.js("id => game.actors.getName('Tess').items.get(id).system.basic.level", bomb), "8")
        equal(saved(), "Adhesion Bomb")
        t.js("id => game.actors.getName('Tess').items.get(id).sheet.close({animate: false})", bomb)

        # The compendium can be searched by both names
        t.js("game.packs.get('cyphersystem.new-cypher-cyphers').render(true, {left: 20, top: 20})")
        directory = page.locator(".application.compendium-directory, .application.compendium").last
        for text in ("adhesion", "scroll of web"):
            directory.locator("input[type=search]").fill(text)
            t.wait(600)
            assert "Scroll of Web · Adhesion Bomb" in directory.locator(".directory-list").inner_text(), text
        t.shot(directory, "content-cypher-search")

        set_style("scienceFiction")
        equal(shown()[0], "Restraint Grenade")
        t.js("id => game.actors.getName('Tess').items.get(id).update({name: 'Sticky Surprise'})", bomb)
        equal([shown()[0], saved()], ["Sticky Surprise", "Sticky Surprise"])
        set_style("standard")
        equal(shown()[0], "Sticky Surprise")
    t.check("cyphers have the name and picture of the chosen style", cypher_style)

    def settings():
        t.js("game.settings.sheet.render({force: true})")
        window = page.locator("#settings-config")
        window.locator("nav [data-tab=system], button[data-tab=system]").first.click()
        t.wait()
        groups = window.locator(".cypher-settings")
        equal(groups.locator("legend").all_inner_texts(), ["New Cypher (2026)", "Other Settings"])
        equal(groups.first.locator("[name], [data-key]").evaluate_all("list => list.map(e => (e.name || e.dataset.key).split('.')[1])"),
              ["editionChecklistMenu", "genresMenu", "interfaceStyle", "cypherStyle", "useSpecies", "drawCyphers", "sheetCustomizationMenu", "treatmentTime", "roundActions", "skipFollowUp", "showGMBar"])
        t.shot(window, "content-settings")
        window.locator("input[type=search]").fill("dice tray")
        t.wait(600)
        equal([group.is_visible() for group in groups.all()], [False, True])
        t.js("game.settings.sheet.close({animate: false})")
    t.check("settings of the new Cypher have their own group", settings)

    def genres():
        # A compendium with a genre that the system doesn't know
        t.js("""async () => {
            const pack = await foundry.documents.collections.CompendiumCollection.createCompendium({label: 'Western', type: 'Item'});
            const create = (name, genres) => Item.create({name, type: 'equipment', flags: {cyphersystem: {genres}}}, {pack: pack.collection});
            await create('Haunted saddle', ['weird-west']);
            await create('Moon saddle', ['space-opera']);
            if (!game.users.getName('Pat')) await User.create({name: 'Pat', role: 1});
        }""")
        t.reload()
        gm = t.page
        t.wait(1500)
        gm.evaluate("game.settings.sheet.render({force: true})")
        window = gm.locator("#settings-config")
        window.locator("nav [data-tab=system], button[data-tab=system]").first.click()
        t.wait()
        window.locator("[data-key='cyphersystem.genresMenu']").click()
        dialog = gm.locator("#cypher-genres")
        boxes = dialog.locator(".genre-list label")
        boxes.first.wait_for()
        equal([name.strip() for name in boxes.all_inner_texts()], ["Real World", "Fantasy", "Dungeon Fantasy", "Swords & Sorcery", "Epic Fantasy",
              "Science Fiction", "Hard Science Fiction", "Space Opera", "Postapocalypse", "Superheroes", "Weird West"])
        # The box of a group is for all of its genres
        fantasy = boxes.get_by_text("Fantasy", exact=True).locator("input")
        checked = lambda: dialog.locator("[name=genre]:checked").evaluate_all("list => list.map(box => box.value)")
        fantasy.check()
        equal(checked(), ["dungeon-fantasy", "swords-and-sorcery", "epic-fantasy"])
        boxes.filter(has_text="Epic Fantasy").locator("input").uncheck()
        equal(fantasy.evaluate("box => [box.checked, box.indeterminate]"), [False, True])
        t.shot(dialog, "content-genre-groups")
        boxes.filter(has_text="Epic Fantasy").locator("input").check()
        equal(fantasy.is_checked(), True)
        fantasy.uncheck()
        equal(checked(), [])
        boxes.filter(has_text="Weird West").locator("input").check()
        boxes.filter(has_text="Real World").locator("input").check()
        t.shot(dialog, "content-genres")
        dialog.locator("button[type=submit]").click()
        t.wait(800)
        chosen = "[...game.settings.get('cyphersystem', 'genres')].sort()"
        equal(gm.evaluate(chosen), ["real-world", "weird-west"])

        player = t.login("Pat")
        t.wait(2500)
        equal(player.evaluate(chosen), ["real-world", "weird-west"])
        listed = """name => {
            const names = [];
            const add = node => { names.push(...node.entries.map(entry => entry.name)); node.children.forEach(add); };
            add(game.packs.find(pack => pack.collection == name || pack.metadata.label == name).tree);
            return names;
        }"""
        names = lambda page, pack: page.evaluate(listed, pack)
        equal(names(player, "Western"), ["Haunted saddle"])
        equal(names(gm, "Western"), ["Haunted saddle"])
        # The GM can show everything
        gm.evaluate("game.packs.get('cyphersystem.new-cypher-equipment').render(true, {left: 20, top: 20})")
        listed_gm = gm.locator(".application.compendium-directory [data-entry-id]")
        filter_button = gm.locator(".cypher-genre-filter")
        filter_button.wait_for()
        for text, amount in (("Show All Genres", 60), ("Filter by Selected Genres", 210)):
            equal([filter_button.count(), filter_button.inner_text().strip(), listed_gm.count()], [1, text, amount])
            t.shot(gm.locator(".application.compendium-directory"), "content-genres-gm-" + text.split()[0].lower())
            filter_button.click()
            t.wait(600)
        equal(listed_gm.count(), 60)
        gm.evaluate("game.packs.get('cyphersystem.new-cypher-types').render(true)")
        t.wait(600)
        equal(filter_button.count(), 1)  # nothing is hidden in the types
        gm.evaluate("async () => { for (const pack of game.packs) for (const app of pack.apps) await app.close({animate: false}); }")
        equipment = names(player, "cyphersystem.new-cypher-equipment")
        equal(["Crowbar" in equipment, "Advanced scanner" in equipment, len(equipment)], [True, False, 60])
        equal(len(names(player, "cyphersystem.new-cypher-types")), 49)  # there are none for the real world
        # The search only finds what is in the lists, but links still work
        found = "name => Object.values(game.documentIndex.lookup(name, {limit: 50})).flat().map(result => result.entry.name)"
        equal([player.evaluate(found, "saddle"), sorted(gm.evaluate(found, "saddle"))], [["Haunted saddle"], ["Haunted saddle", "Moon saddle"]])
        equal(player.evaluate("fromUuidSync('Compendium.cyphersystem.new-cypher-equipment.Item.NYxoDNeylAAAlaHo').name"), "Advanced scanner")
        # The window changes at once, and its own search stays filtered
        player.evaluate("game.packs.get('cyphersystem.new-cypher-equipment').render(true, {left: 20, top: 20})")
        directory = player.locator(".application.compendium-directory, .application.compendium").last
        directory.wait_for()
        scanner = directory.locator("[data-entry-id=NYxoDNeylAAAlaHo]")
        equal(scanner.count(), 0)
        gm.evaluate("game.settings.set('cyphersystem', 'genres', ['space-opera'])")
        t.wait(1200)
        equal(scanner.count(), 1)
        t.shot(directory, "content-genres-player")
        gm.evaluate("game.settings.set('cyphersystem', 'genres', [])")
        t.wait(1200)
        equal(len(names(player, "cyphersystem.new-cypher-equipment")), 210)
        # Foundry can't load anymore if a user is deleted while they are connected
        player.context.close()
        t.page = gm
        gm.wait_for_function("!game.users.getName('Pat').active")
        gm.evaluate("""async () => {
            await game.packs.find(pack => pack.metadata.label == 'Western').deleteCompendium();
            await game.users.getName('Pat').delete();
        }""")
        gm.evaluate("ui.sidebar.changeTab('compendium', 'primary')")
    t.check("players only see the chosen genres", genres)

    def classic():
        listed = lambda: t.js("document.querySelectorAll('#compendium [data-pack^=\\'cyphersystem.new-cypher-\\']').length")
        equal(listed(), len(PACKS))  # with the book, but without the lists of genre abilities
        equal(page.locator("#compendium [data-pack='cyphersystem.new-cypher-genre-abilities']").count(), 0)
        t.set_edition(False)
        t.reload()
        t.js("() => { ui.sidebar.expand(); ui.sidebar.changeTab('compendium', 'primary'); }")
        t.wait()
        equal(listed(), 0)
        text = page.locator("#compendium").inner_text()
        assert "Cypher (2026)" not in text and "Cypher System" in text, text
    t.check("hidden with the classic rules", classic)


run(test)
