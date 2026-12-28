"""Pages of types, foci, descriptors, species, and lists of abilities in the compendiums."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()

    def open_page():
        t.js("""async () => {
            const entry = await fromUuid('Compendium.cyphersystem.new-cypher-types.JournalEntry.UVYgUwqsYA4lLMrh');
            await entry.sheet.render({force: true, position: {left: 100, top: 0, width: 1050, height: 940}});
        }""")
        t.wait(1500)
        return page.locator(".journal-entry .content-page")

    def barbarian():
        content = open_page()
        equal(content.locator(".content-page-pools b").all_inner_texts(), ["+3", "+1", "–", "+1"])
        equal(content.locator(".content-page-wounds").evaluate_all("list => list.map(e => e.querySelectorAll('i').length)"), [3, 1])
        equal(content.locator(".content-page-ability h3 a").all_inner_texts(), ["Frenzy", "Wilderness Survival", "Wounded Fury"])
        equal(content.locator(".content-page-tag").count(), 2)
        window = page.locator(".journal-entry").first
        assert "Enabler" not in window.locator(".toc").inner_text(), "table of contents"
        t.shot(window, "page-type")
        content.locator("[data-action=chooseBackground]").click()
        equal(content.locator(".chosen").count(), 1)
        for name, selector in (("2", "h2 >> nth=1"),):
            content.locator(selector).evaluate("e => e.scrollIntoView({block: 'start'})")
            t.wait(300)
            t.shot(window, "page-type-" + name)
        assert "CYPHERSYSTEM" not in content.inner_text(), "missing texts"
        content.locator("a", has_text="Frenzy").click()
        page.locator(".item-sheet, .application.item").first.wait_for()
    t.check("page of a type", barbarian)

    def styles():
        for style in ("fantasy", "scienceFiction"):
            t.js("style => game.settings.set('cyphersystem', 'interfaceStyle', style)", style)
            t.reload()
            open_page()
            t.shot(page.locator(".journal-entry").first, "page-type-" + style)
        content = page.locator(".journal-entry .content-page")
        content.locator("h2").last.evaluate("e => e.scrollIntoView({block: 'start'})")
        t.wait(300)
        t.shot(page.locator(".journal-entry").first, "page-type-3")
    t.check("styles", styles)

    def complete():
        """Everything in the text is on the page, or in the numbers of its panel."""
        result = t.js(r"""async () => {
            const {ContentPageSheet} = await import('/systems/cyphersystem/module/forms/content-page-sheet.js');
            const squash = text => text.replace(/\s+/g, '');
            const inPanel = [
                /^(Able to|You can) take \S+ more minor wound/, /^(Add )?\+\d+ to (your )?(Might|Speed|Intellect) Pool$/, /^Add \+\d+ Edge in Pool/,
                /^(Freely|Cannot freely) use (any |all )?((light|medium|heavy)( and (light|medium|heavy))? )?(weapons|armor)$/, /^Gain one weapon of your choice/,
                /^At tier 1, you gain the following abilities:$/, /^You gain (all of )?the following (benefits|characteristics):$/
            ];
            const missing = [];
            const count = {};
            for (const name of ['types', 'foci', 'descriptors', 'species', 'genre-abilities']) {
                for (const entry of await game.packs.get('cyphersystem.new-cypher-' + name).getDocuments()) {
                    const page = entry.pages.contents[0];
                    const sheet = new ContentPageSheet({document: page, mode: 'view', window: {frame: false, positioned: false}});
                    await sheet.render({force: true});
                    if (!sheet.element.querySelector('.content-page')) { missing.push([entry.name, 'not styled']); continue; }
                    count[name] = (count[name] ?? 0) + 1;
                    const shown = squash(sheet.element.textContent);
                    const source = document.createElement('div');
                    source.innerHTML = page.text.content.replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, '$1');
                    for (const block of source.querySelectorAll('p, li, h2, h3, th, td')) {
                        let text = block.textContent.trim();
                        if (inPanel.some(pattern => pattern.test(text))) continue;
                        // These are shown in another way
                        text = text.replace(/^At tier \d and tier \d, choose/, 'Choose').replace(/^One ability from/, 'Choose one ability from').replace(/^Trained in /, '').replace(/^(\+\d+) to your (\w+ or \w+) Pool$/, '$1 $2');
                        if (block.firstElementChild?.nodeName == 'EM' && block.nodeName == 'LI') text = text.replace(':', shown.includes(squash(text)) ? ':' : '');
                        if (block.nodeName == 'H3') text = text.replace(/ \((.*)\)$/, ' $1');
                        const use = text.match(/(?<=^|[.!?)”]\s*)(First action|Last action|Action|Enabler)\.$/)?.[0];
                        const found = shown.includes(squash(text)) || (use && shown.includes(squash(text.slice(0, -use.length))) && shown.includes(squash(use.slice(0, -1))));
                        if (!found) missing.push([entry.name, text.slice(0, 90)]);
                    }
                    for (const img of sheet.element.querySelectorAll('.content-page-ability')) if (!img.querySelector(':scope > img')) missing.push([entry.name, 'picture']);
                    await sheet.close({animate: false});
                }
            }
            return {count, missing: missing.slice(0, 25), total: missing.length};
        }""")
        equal(result, {"count": {"types": 49, "foci": 42, "descriptors": 33, "species": 20, "genre-abilities": 4}, "missing": [], "total": 0})
    t.check("no text is missing on any page", complete)

    def each_kind():
        t.js("game.settings.set('cyphersystem', 'interfaceStyle', 'standard')")
        t.reload()
        for pack, name in (("types", "Android"), ("types", "Living God (Rank 5)"), ("foci", "Changes Shape"), ("descriptors", "Gloomy"), ("species", "Dwarf"), ("species", "Human"),
                           ("foci", "Casts Spells"), ("foci", "Hunts"), ("genre-abilities", "Fantasy Genre Abilities"), ("genre-abilities", "Power Shifts")):
            t.js("""async ([pack, name]) => {
                for (const app of [...foundry.applications.instances.values()]) if (app.document?.documentName == 'JournalEntry') await app.close({animate: false});
                const entry = game.packs.get('cyphersystem.new-cypher-' + pack).index.getName(name);
                await (await fromUuid(entry.uuid)).sheet.render({force: true, position: {left: 100, top: 0, height: 940}});
            }""", [pack, name])
            t.wait(700)
            window = page.locator(".journal-entry").first
            slug = name.split(" (")[0].lower().replace(" ", "-")
            t.shot(window, "page-" + slug)
            equal(window.locator(".content-page").evaluate("e => e.scrollWidth <= e.clientWidth"), True)
            if name in ("Android", "Living God (Rank 5)", "Changes Shape"):
                window.locator("h2").nth(6 if pack == "foci" else 1).evaluate("e => e.scrollIntoView({block: 'start'})")
                t.wait(300)
                t.shot(window, f"page-{slug}-2")
    t.check("pages of each kind", each_kind)

    def flowchart():
        """Which abilities of a focus unlock others."""
        t.js("""async () => {
            for (const app of [...foundry.applications.instances.values()]) if (app.document?.documentName == 'JournalEntry') await app.close({animate: false});
            const entry = game.packs.get('cyphersystem.new-cypher-foci').index.getName('Consorts With the Dead');
            await (await fromUuid(entry.uuid)).sheet.render({force: true, position: {left: 100, top: 0, height: 940}});
        }""")
        t.wait(700)
        window = page.locator(".journal-entry").first
        chart = window.locator(".content-page-chart")
        equal(chart.locator("button").count(), 14)
        equal(chart.locator("path").count(), 18)
        equal(chart.locator("small", has_text="Requires Basic Necromancy").count(), 1)
        chart.evaluate("e => e.scrollIntoView({block: 'start'})")
        chart.locator("button", has_text="Blood Sorcery").hover()
        equal(chart.locator("path.active").count(), 5)
        t.wait(900)
        tooltip = page.locator("#tooltip.active")
        assert "Blood Sorcery" in tooltip.inner_text(), "description in the tooltip"
        box = tooltip.bounding_box()
        node = chart.locator("button", has_text="Blood Sorcery").bounding_box()
        assert box["width"] > 250 and (box["x"] >= node["x"] + node["width"] or box["x"] + box["width"] <= node["x"]), f"place of the tooltip {box}"
        t.shot(page, "page-tooltip")
        t.shot(window, "page-flowchart")
        chart.locator("button", has_text="True Necromancy").click()
        t.wait(1200)
        shown = window.locator(".content-page-ability", has_text="True Necromancy").last.evaluate(
            "e => { const box = e.getBoundingClientRect(); const view = e.closest('.journal-entry').getBoundingClientRect(); return box.top < view.bottom && box.bottom > view.top; }")
        equal(shown, True)
    t.check("flowchart of a focus", flowchart)

    def names_fit():
        """Names and notes fit in every flowchart, in each style."""
        for style in ("fantasy", "scienceFiction", "standard"):
            t.js("style => game.settings.set('cyphersystem', 'interfaceStyle', style)", style)
            t.reload()
            cut = t.js("""async () => {
                const cut = [];
                for (const entry of await game.packs.get('cyphersystem.new-cypher-foci').getDocuments()) {
                    await entry.sheet.render({force: true, position: {left: 100, top: 0, height: 940}});
                    const buttons = [...entry.sheet.element.querySelectorAll('.content-page-chart button')];
                    if (!buttons.length) cut.push([entry.name, 'no flowchart']);
                    for (const button of buttons) {
                        const outer = button.getBoundingClientRect();
                        const range = document.createRange();
                        range.selectNodeContents(button.querySelector('span'));
                        const inner = range.getBoundingClientRect();
                        if (inner.top < outer.top + 2 || inner.bottom > outer.bottom - 2 || inner.right > outer.right - 2) cut.push([entry.name, button.innerText, Math.round(inner.right - outer.right), Math.round(inner.height)]);
                    }
                    await entry.sheet.close({animate: false});
                }
                return cut;
            }""")
            equal((style, cut), (style, []))
    t.check("names fit in the flowcharts", names_fit)

    def contents():
        """Journals open without the list of their contents. It can still be shown."""
        open_page()
        window = page.locator(".journal-entry").first
        equal(window.evaluate("e => e.classList.contains('expanded')"), False)
        window.locator(".collapse-toggle").click()
        t.wait(1200)
        equal(window.evaluate("e => e.classList.contains('expanded')"), True)
    t.check("list of contents", contents)

    def classic():
        t.set_edition(False)
        t.reload()
        open_page()
        equal(page.locator(".content-page").count(), 0)
        assert "Barbarian Abilities" in page.locator(".journal-entry").first.inner_text(), "usual page"
    t.check("classic rules show the usual page", classic)


run(test)
