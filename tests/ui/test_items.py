"""Items on the character sheet of the new Cypher: their menu, icons, and use, and the smaller parts of the sheet."""

from example import create_tess
from harness import equal, run


def test(t):
    page = create_tess(t)
    equal(t.js("game.actors.getName('Tess').system.settings.general.itemButtons"), "menu")
    set_buttons = lambda choice: t.js("choice => game.actors.getName('Tess').update({'system.settings.general.itemButtons': choice})", choice)
    set_buttons("hover")
    sheet = t.open_sheet("Tess")

    def move_mouse_away():
        page.mouse.move(5, 900)
        t.wait(300)

    def menu():
        has = lambda name: t.js("name => !!game.actors.getName('Tess').items.getName(name)", name)
        def choose(name, entry):
            # A menu that is still closing would take the click
            page.wait_for_function("!document.querySelector('#context-menu')")
            sheet.locator("li.item", has_text=name).first.click(button="right")
            page.locator("#context-menu .context-item", has_text=entry).click()
        t.open_tab(sheet, "items")
        # The menu only opens when it's chosen in the settings of the character, and then replaces the buttons
        backpack = sheet.locator("li.item", has_text="Backpack").first
        edit_button = backpack.locator("[data-action=itemEdit]")
        style = lambda: edit_button.evaluate("e => [getComputedStyle(e).visibility, getComputedStyle(e).opacity]")
        for choice, away, over in (("always", ["visible", "1"], ["visible", "1"]), ("hover", ["visible", "0"], ["visible", "1"])):
            set_buttons(choice)
            move_mouse_away()
            equal((choice, style()), (choice, away))
            backpack.hover()
            t.wait(300)
            equal((choice, style()), (choice, over))
            backpack.click(button="right")
            t.wait(300)
            equal((choice, page.locator("#context-menu").count()), (choice, 0))
        set_buttons("menu")
        t.wait()
        backpack.hover()
        t.wait(300)
        equal(edit_button.is_visible(), False)
        # The column of the buttons is gone, only the "+" is left, and the headers are still above their columns
        for tab in ("skills", "combat", "items"):
            t.open_tab(sheet, tab)
            widths = sheet.locator(f".tab.{tab} .items-list > li.item > .item-controls").evaluate_all("list => [...new Set(list.map(e => Math.round(e.getBoundingClientRect().width)))]")
            equal((tab, widths), (tab, [24]))
            crooked = sheet.locator(f".tab.{tab} .items-list").evaluate_all("""lists => lists.flatMap(list => {
                const middle = (row, column) => { const box = row.querySelector(':scope > ' + column)?.getBoundingClientRect(); return box && box.left + box.width / 2; };
                const [header, ...rows] = list.querySelectorAll(':scope > li.item');
                return ['.item-quantity', '.ability-cost', '.attack-type'].flatMap(column => rows
                    .filter(row => middle(header, column) != null && middle(row, column) != null && Math.abs(middle(header, column) - middle(row, column)) > 1)
                    .map(row => column + ' ' + row.innerText));
            })""")
            equal((tab, crooked), (tab, []))
            if tab == "combat":
                t.js("""() => {
                    const items = game.actors.getName('Tess').items;
                    items.getName('Chainmail').update({name: 'Enchanted Armor', 'system.active': true, 'system.favorite': true});
                    items.getName('Battleaxe').update({name: 'Enchanted Axe', 'system.favorite': true});
                }""")
                t.wait()
                for name in ("Enchanted Armor", "Enchanted Axe"):
                    row = sheet.locator(".tab.combat li.item", has_text=name).first
                    assert row.locator(".item-name").bounding_box()["height"] < 30, f"{name} needs two lines"
                    middle = lambda e: (lambda box: box["x"] + box["width"] / 2)(e.bounding_box())
                    row.hover(position={"x": 400, "y": 14})
                    t.wait(200)
                    equal((row.locator(".row-action").is_visible(), row.locator(".item-quantity").is_visible()), (True, True))
                    assert abs(middle(row.locator(".row-action")) - middle(row)) < 1, "icon not in the middle"
                    t.shot(sheet, "sheet-menu-attack")
            move_mouse_away()
            t.shot(sheet, f"sheet-menu-{tab}")
            if tab == "combat":
                t.js("""() => {
                    const items = game.actors.getName('Tess').items;
                    items.getName('Enchanted Armor').update({name: 'Chainmail', 'system.favorite': false});
                    items.getName('Enchanted Axe').update({name: 'Battleaxe', 'system.favorite': false});
                }""")
                t.wait()
        t.open_tab(sheet, "items")
        t.shot(sheet, "sheet-menu-mode")
        entries = lambda: [text.strip() for text in page.locator("#context-menu .context-item").all_inner_texts()]
        backpack.click(button="right")
        equal(entries(), ["Edit", "Pin at the Top", "Send to Chat", "Give to…", "Archive", "Delete"])
        # The row stays highlighted while its menu is open
        page.locator("#context-menu .context-item").last.hover()
        t.wait(300)
        background = lambda name: sheet.locator("li.item", has_text=name).first.evaluate("e => getComputedStyle(e).backgroundColor")
        equal((background("Backpack") != "rgba(0, 0, 0, 0)", background("Rope")), (True, "rgba(0, 0, 0, 0)"))
        t.shot(page.locator("body"), "sheet-menu-open")
        backpack.click(button="right")
        t.wait(300)
        equal(background("Rope"), "rgba(0, 0, 0, 0)")
        move_mouse_away()
        equal((page.locator("#context-menu").count(), background("Backpack")), (0, "rgba(0, 0, 0, 0)"))
        value = lambda path: t.js("path => foundry.utils.getProperty(game.actors.getName('Tess').items.getName('Backpack').system, path)", path)
        for entry, path, result in (("Pin at the Top", "favorite", True), ("Unpin", "favorite", False), ("Archive", "archived", True), ("Unarchive", "archived", False)):
            choose("Backpack", entry)
            t.wait()
            equal((entry, value(path)), (entry, result))
            # The star is in front of the name, and the arrow stays in its place
            stars = sheet.locator("li.item .fa-star:visible")
            if path == "favorite": equal(stars.count(), 1 if result else 0)
            if entry == "Pin at the Top":
                star = stars.first.bounding_box()
                arrow, other = [sheet.locator("li.item", has_text=name).first.locator(".item-angle").bounding_box() for name in ("Backpack", "Rope")]
                equal((arrow["x"], arrow["x"] < star["x"] < arrow["x"] + 40), (other["x"], True))
                t.shot(sheet, "sheet-menu-star")
        choose("Backpack", "Edit")
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Backpack').sheet.rendered"), True)
        t.js("game.actors.getName('Tess').items.getName('Backpack').sheet.close({animate: false})")
        choose("Rope", "Delete")
        t.dialog().locator("button[data-action=no]").click()
        t.wait()
        equal(has("Rope"), True)
        choose("Rope", "Delete")
        t.dialog().locator("button[data-action=yes]").click()
        t.wait()
        equal(has("Rope"), False)
        cypher_type = lambda name: sheet.locator("li.item", has_text=name).first.locator(".cypher-type").inner_text().strip()
        t.js("""async () => {
            const cyphers = await game.packs.get('cyphersystem.new-cypher-cyphers').getDocuments();
            const items = ['Berserk', 'Calm Sniper', 'Area Boost'].map(name => cyphers.find(cypher => cypher.name == name).toObject());
            await game.actors.getName('Tess').createEmbeddedDocuments('Item', items);
        }""")
        t.wait()
        names = ("Berserk", "Calm Sniper", "Adhesion Bomb", "Area Boost")
        equal([cypher_type(name) for name in names], ["standard", "nonstandard", "manifest (medium)", "power boost"])
        t.js("game.actors.getName('Tess').items.getName('Instant Healing').update({'flags.cyphersystem.power': 'advanced'})")
        t.wait()
        equal(cypher_type("Instant Healing"), "manifest (advanced)")
        too_wide = sheet.locator(".cypher-type").evaluate_all("list => list.filter(e => e.scrollWidth > e.clientWidth).map(e => e.innerText)")
        equal(too_wide, [])
        t.shot(sheet, "sheet-cypher-types")
        # The type is only changed in the window of the cypher
        equal(sheet.locator("[data-action=toggleCypherType]").count(), 0)
        t.new_message(lambda: choose("Backpack", "Send to Chat"))

        # The buttons of the row do the same
        set_buttons("hover")
        t.wait()
        row = sheet.locator("li.item", has_text="Backpack").first
        quantity = lambda: t.js("game.actors.getName('Tess').items.getName('Backpack').system.basic.quantity")
        before = quantity()
        row.hover()
        t.new_message(row.locator("[data-action=itemToChat]").click)
        row.locator("[data-action=itemRemove]").click()
        t.dialog().locator("button[data-action=no]").click()
        t.wait()
        equal((has("Backpack"), quantity()), (True, before))
        row_height = lambda name: round(sheet.locator("li.item", has_text=name).first.bounding_box()["height"])
        assert abs(row_height("Adhesion Bomb") - row_height("Backpack")) < 3, "buttons in two lines"
    t.check("menu of an item", menu)

    def scrolling():
        # Showing a description keeps the scroll position of every tab
        t.js("game.actors.getName('Tess').createEmbeddedDocuments('Item', ['skill', 'attack', 'cypher'].flatMap(type => Array.from({length: 20}, (_, i) => ({name: `Test ${type} ${i}`, type, system: {basic: {identified: true}}}))))")
        t.wait()
        for tab, name in (("skills", "Test skill 15"), ("combat", "Test attack 15"), ("items", "Test cypher 15")):
            t.open_tab(sheet, tab)
            row = sheet.locator(f".tab.{tab} li.item", has_text=name).first
            row.scroll_into_view_if_needed()
            position = lambda: sheet.locator(f".tab.{tab}").evaluate("e => e.scrollTop")
            before = position()
            assert before > 0, tab
            for _ in range(2):
                row.locator(".item-name a").click()
                t.wait()
                equal((tab, position()), (tab, before))
        t.js("(tess => tess.deleteEmbeddedDocuments('Item', tess.items.filter(item => item.name.startsWith('Test ')).map(item => item.id)))(game.actors.getName('Tess'))")
        t.wait()
    t.check("descriptions keep the scroll position", scrolling)

    def attack_icons():
        t.open_tab(sheet, "combat")
        for name, icon in (("Battleaxe", "fa-swords"), ("Dagger", "fa-swords"), ("Bow", "fa-crosshairs")):
            row = sheet.locator(".tab.combat li.item[data-action*=Roll]", has_text=name).first
            row.hover(position={"x": 260, "y": 14})
            action = row.locator(".row-action")
            equal((name, action.is_visible(), action.inner_text(), action.locator("i").get_attribute("class")), (name, True, "attack", f"fas {icon}"))
            t.shot(sheet, f"sheet-attack-{name}")
    t.check("attacks have their own icons", attack_icons)

    def currencies():
        fields = sheet.locator(".pc-currencies label")
        set_currency = lambda data: (t.js("data => game.actors.getName('Tess').update({'system.settings.equipment.currency': data})", data), t.wait())
        height = lambda: sheet.locator(".pc-currencies").bounding_box()["height"]
        amounts = {f"quantity{number}": amount for number, amount in enumerate((125000, 40, 7, 0, 12, 3), 1)}
        t.open_tab(sheet, "items")
        names = ["Adamantine", "Mithral", "Platinum", "Gold", "Silver", "Copper"]
        for number in range(1, 7):
            set_currency({"active": True, "numberCategories": number, **amounts})
            equal([text.strip() for text in fields.locator("span").all_inner_texts()], ["Shins"] if number == 1 else names[-number:])
            equal([field.input_value() for field in fields.locator("input").all()], [str(amounts[f"quantity{n}"]) for n in range(number, 0, -1)])
            assert height() < 60, height()
            equal(fields.locator("input").evaluate_all("list => list.filter(e => e.scrollWidth > e.clientWidth + 1).length"), 0)
            move_mouse_away()
            t.shot(sheet, f"sheet-currencies-{number}")
        fields.locator("input").nth(3).fill("9")
        fields.locator("input").nth(3).press("Tab")
        t.wait()
        equal(t.js("game.actors.getName('Tess').system.settings.equipment.currency.quantity3"), 9)
        set_currency({"numberCategories": 3, "labelCategory1": "Imperial Trade Crowns", "labelCategory2": "Favors of the Guild"})
        equal(fields.locator("span").all_inner_texts(), ["Gold", "Favors of the Guild", "Imperial Trade Crowns"])
        t.shot(sheet, "sheet-currencies-long")
        set_currency({"hideLabels": True})
        equal((fields.locator("span").count(), fields.last.get_attribute("title")), (0, "Imperial Trade Crowns"))
        set_currency({"active": False})
        equal(fields.count(), 0)
        t.open_tab(sheet, "combat")
    t.check("currencies", currencies)

    def depletion():
        t.open_tab(sheet, "items")
        def use(text):
            t.js("""async text => {
                const tess = game.actors.getName('Tess');
                await tess.items.getName('Ray Emitter')?.delete();
                await tess.update({'system.settings.equipment.artifacts.active': true});
                await tess.createEmbeddedDocuments('Item', [{name: 'Ray Emitter', type: 'artifact', system: {basic: {identified: true, depletion: text}}}]);
            }""", text)
            t.wait()
            sheet.locator("li.item", has_text="Ray Emitter").click(position={"x": 290, "y": 14})
            t.wait(500)
            return t.js("""() => {
                const message = game.messages.contents.at(-1);
                const note = new DOMParser().parseFromString(message.content, 'text/html').querySelector('.roll-card-note').textContent;
                return [note, message.rolls[0]?.formula ?? null, message.rolls[0]?.total ?? null, game.actors.getName('Tess').items.getName('Ray Emitter').system.archived];
            }""")
        # The results are certain: a d6 is never higher than 6 and never lower than 1
        for text, formula, depleted in (("1-6 in [[/r d6 # Depletion roll]]", "1d6", True), ("6 in 1d6", "1d6", True), ("0 in [[/r d20]]", "1d20", False)):
            note, rolled, total, archived = use(text)
            equal((rolled, archived), (formula, depleted))
            assert f"depletion roll {total}" in note and ("depleted" in note) == depleted, note
        t.open_chat()
        t.wait(500)
        t.shot(page.locator("#chat .chat-message").last, "chat-depletion")
        for text in ("—", "", "1 in 1d00"):
            note, rolled, total, archived = use(text)
            equal((rolled, archived, "deplet" in note), (None, False, False))
        t.js("game.actors.getName('Tess').items.getName('Ray Emitter').delete()")
        t.wait()
        t.open_tab(sheet, "combat")
    t.check("using an artifact rolls for depletion", depletion)

    def portrait():
        # It's next to the name and the Pools, which stay readable and clickable
        picture, name, pools = [sheet.locator(which).bounding_box() for which in (".pc-top .profile-img", ".pc-name", ".pc-pools")]
        content = sheet.locator(".window-content").bounding_box()
        assert picture["x"] > content["x"] and picture["y"] > content["y"], "reaches the edge of the sheet"
        assert picture["x"] + picture["width"] < name["x"] + 4, "reaches the name"
        assert picture["y"] + picture["height"] < pools["y"] + 4, "reaches the Pools"
        for which in (".pc-name textarea", "input[name='system.pools.might.value']"):
            sheet.locator(which).click()
            equal(sheet.locator(which).evaluate("e => e == document.activeElement"), True)
    t.check("the portrait fades into the sheet", portrait)

    def settings():
        t.open_tab(sheet, "settings")
        tab = sheet.locator(".tab.settings")
        equal(tab.locator(".pc-settings-title").inner_text(), "Settings")
        sections = tab.locator("details")
        equal(sections.locator("summary").all_inner_texts(), ["Character", "Lists", "Names of Lists", "Display", "Optional Rules"])
        equal(sections.evaluate_all("list => list.map(e => e.open)"), [True, False, False, False, False])
        options = tab.locator(".pc-option")
        few = options.count()
        t.js("""game => globalThis.game.actors.getName('Tess').update({'system.settings': {
            general: {additionalPool: {active: true}, tags: {active: true}, customSheetDesign: true, background: {image: 'plain red'}},
            combat: {stress: {active: true}}, equipment: {currency: {active: true, numberCategories: 3}, cyphers: {active: true}, materials: {active: true}}
        }})""")
        t.js("game.settings.set('cyphersystem', 'sheetCustomizationBackgroundImage', 'plain red')")
        t.wait()
        equal(options.count(), few + 6)
        equal(sheet.locator("[class*='plain red']").count(), 0)  # only the Classic UI has custom designs
        equal(sheet.locator(".background-image.cypher-blue").count(), 1)
        # Every option has a description
        hints = tab.locator(".pc-hint").evaluate_all("list => list.map(e => e.title || e.dataset.tooltipText || '')")
        equal([hint for hint in hints if len(hint) < 20 or "CYPHERSYSTEM" in hint], [])
        equal(options.evaluate_all("list => list.filter(e => !e.querySelector('.pc-hint')).length"), 0)
        # Only the icon shows it
        tooltip = lambda: page.locator("#tooltip.active").count()
        options.first.locator(".pc-option-label > span").hover()
        t.wait(700)
        equal(tooltip(), 0)
        options.first.locator(".pc-hint").hover()
        t.wait(700)
        equal(tooltip(), 1)
        t.shot(page, "sheet-settings-hint")
        move_mouse_away()
        # Sections stay open while options are changed, and all of them can be changed
        for number in range(5):
            section = sections.nth(number)
            if number > 0: section.locator("summary").click()
            section.locator("summary").scroll_into_view_if_needed()
            wide = section.evaluate("e => [...e.querySelectorAll('*')].filter(c => c.getBoundingClientRect().right > e.getBoundingClientRect().right + 1).length")
            equal(wide, 0)
            section.locator("summary").evaluate("e => e.scrollIntoView()")
            move_mouse_away()
            t.shot(sheet, f"sheet-settings-{number}")
        # Changing an option doesn't scroll
        box = tab.locator("[name='system.settings.equipment.currency.active']")
        box.scroll_into_view_if_needed()
        for _ in range(2):
            before = [tab.evaluate("e => e.scrollTop"), box.bounding_box()["y"]]
            assert before[0] > 200, before
            box.click()
            t.wait()
            equal([tab.evaluate("e => e.scrollTop"), box.bounding_box()["y"]], before)
        tab.locator("[name='system.settings.general.showPrice']").select_option("both")
        t.wait()
        tab.locator("[name='system.settings.equipment.currency.labelCategory2']").fill("Marks")
        tab.locator("[name='system.settings.equipment.currency.labelCategory2']").press("Tab")
        t.wait()
        tab.locator("[name='system.settings.combat.stress.active']").uncheck()
        t.wait()
        equal(t.js("(({general, equipment, combat}) => [general.showPrice, equipment.currency.labelCategory2, combat.stress.active])(game.actors.getName('Tess').system.settings)"), ["both", "Marks", False])
        equal(sections.evaluate_all("list => list.map(e => e.open)"), [True] * 5)
        # The fields that the Classic UI has, except for the design and the damage track
        t.js("game.actors.getName('Tess').update({'system.settings.combat.stress.active': true, 'system.settings.equipment.currency.numberCategories': 6})")
        t.wait()
        names = tab.locator("[name^='system.']").evaluate_all("list => list.map(e => e.name)")
        equal(len(names), len(set(names)))
        equal(len(names), 71)
        cut_off = sheet.locator("nav.sheet-tabs a").evaluate_all("list => list.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.innerText)")
        equal(cut_off, [])
        t.shot(sheet, "sheet-settings-tags")
        t.js("""game => globalThis.game.actors.getName('Tess').update({'system.settings': {
            general: {additionalPool: {active: false}, tags: {active: false}, customSheetDesign: false, showPrice: 'none'},
            combat: {stress: {active: false}}, equipment: {currency: {active: false}, materials: {active: false}}
        }})""")
        t.wait()
        t.open_tab(sheet, "healing")
        equal(sheet.locator(".tab.healing > .pc-actions").evaluate_all("list => list.map(e => getComputedStyle(e).borderTopStyle)"), ["none", "solid", "solid"])
        t.shot(sheet, "sheet-healing-lines")
        t.open_tab(sheet, "combat")
    t.check("title of the settings, and lines in the healing tab", settings)

    def missing_texts():
        # Texts that aren't in the language file show their key. Foundry translates "data-tooltip" when it's shown.
        equal(sheet.evaluate("sheet => [...new Set(sheet.outerHTML.replace(/data-tooltip=\"[^\"]*\"/g, '').match(/CYPHERSYSTEM\\.\\w+/g))]"), [])
    t.check("no missing texts", missing_texts)


run(test)
