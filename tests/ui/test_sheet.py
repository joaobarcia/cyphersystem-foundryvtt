"""Layout of the character sheet: header, tabs, and buttons that appear with the mouse."""

from example import create_tess
from harness import equal, run


def test(t):
    page = create_tess(t)
    equal(t.js("game.actors.getName('Tess').system.settings.general.itemButtons"), "menu")
    set_buttons = lambda choice: t.js("choice => game.actors.getName('Tess').update({'system.settings.general.itemButtons': choice})", choice)
    set_buttons("hover")
    system = lambda path: t.js("path => foundry.utils.getProperty(game.actors.getName('Tess').system, path)", path)
    sheet = t.open_sheet("Tess")

    def move_mouse_away():
        page.mouse.move(5, 900)
        t.wait(300)

    def header():
        inputs = sheet.locator(".pc-sentence input").evaluate_all("list => list.map(e => e.value)")
        equal(inputs, ["Brash", "Barbarian", "Blazes With Fire"])
        # "an" depends on the descriptor
        article = sheet.locator(".pc-sentence label").first
        for descriptor, text in (("Appealing", "is an"), ("Honorable", "is an"), ("Unique", "is a"), ("", "is a"), ("Brash", "is a")):
            sheet.locator("[name='system.basic.descriptor']").fill(descriptor)
            sheet.locator("[name='system.basic.descriptor']").press("Tab")
            t.wait()
            equal((descriptor, article.inner_text()), (descriptor, text))
        equal(sheet.locator(".sheet-header .pc-facts input").evaluate_all("list => list.map(e => e.value)"), ["2", "3"])
        labels = sheet.locator(".pc-advancement-numbers label").evaluate_all("list => list.map(e => e.textContent.trim())")
        equal(labels, ["Effort", "Resource Points", "Recovery roll bonus"])
        equal(sheet.locator(".pc-advancement-numbers input").evaluate_all("list => list.map(e => e.value)"), ["2", "4", "0"])
        equal(sheet.locator(".pc-pool-value").evaluate_all("list => list.map(e => e.value)"), ["11", "9", "6"])
        equal(sheet.locator(".pc-wounds .wound-box.filled").count(), 3)
        lefts = sheet.locator(".pc-wounds .wound-boxes").evaluate_all("list => new Set(list.map(e => Math.round(e.getBoundingClientRect().left))).size")
        equal(lefts, 1)
        cut_off = sheet.locator(".pc-sentence input, .pc-pools input, .pc-facts input").evaluate_all("list => list.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.name)")
        equal(cut_off, [])
    t.check("header", header)

    def tabs():
        for tab in ("skills", "combat", "healing", "items", "advancement"):
            t.open_tab(sheet, tab)
            move_mouse_away()
            t.shot(sheet, f"sheet-{tab}")
            if tab == "skills":
                text = sheet.inner_text()
                assert "Athletics" in text and "Frenzy" in text, text
        t.open_tab(sheet, "combat")
        sheet.locator(".tab.combat").evaluate("e => e.scrollTo(0, e.scrollHeight)")
        move_mouse_away()
        t.shot(sheet, "sheet-combat-end")
    t.check("tabs", tabs)

    def skill_levels():
        t.open_tab(sheet, "skills")
        lefts = sheet.locator("#Skill .item-quantity").evaluate_all("list => [...new Set(list.map(e => Math.round(e.getBoundingClientRect().left)))]")
        equal(len(lefts), 1)
    t.check("levels of skills are a column", skill_levels)

    def no_alt():
        titles = sheet.locator("[data-tooltip-text]").evaluate_all("list => list.map(e => e.dataset.tooltipText).filter(title => /alt.click/i.test(title))")
        equal(titles, [])
        sheet.locator("li.item", has_text="Athletics").locator("[data-action=itemDelete]").click(modifiers=["Alt"], force=True)
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Athletics').system.archived"), True)
        t.js("game.actors.getName('Tess').items.getName('Athletics').update({'system.archived': false})")
        sheet.locator("[data-action=rollPool]").first.click(modifiers=["Alt"], force=True)
        page.locator(".roll-engine").first.wait_for()
        t.js("[...foundry.applications.instances.values()].find(app => app.element?.querySelector('.roll-engine')).close({animate: false})")
    t.check("the Alt key does nothing", no_alt)

    def favorite():
        t.open_tab(sheet, "skills")
        row = sheet.locator("#Skill li.item", has_text="Healing")
        row.hover()
        row.locator(".item-controls [data-action=itemFavorite]").click()
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Healing').system.favorite"), True)
        move_mouse_away()
        opacity = lambda name, action: sheet.locator("#Skill li.item", has_text=name).locator(f"[data-action={action}]").evaluate("e => getComputedStyle(e).opacity")
        equal((opacity("Healing", "itemFavorite"), opacity("Healing", "itemEdit"), opacity("Stealth", "itemFavorite")), ("1", "0", "0"))
        sheet.locator("li.item", has_text="Athletics").hover()
        t.wait()
        equal(opacity("Athletics", "itemEdit"), "1")
        t.shot(sheet, "sheet-hover-skill")
        # Between the buttons, the mouse must not be over the row, because then the die would appear
        gaps = sheet.locator("li.item", has_text="Athletics").locator(".item-controls").evaluate("""controls => {
            const boxes = [...controls.children].map(e => e.getBoundingClientRect());
            return boxes.slice(1).filter((box, i) => box.left - boxes[i].right > 0.1).length;
        }""")
        equal(gaps, 0)
        for tab in ("skills", "combat", "items"):
            t.open_tab(sheet, tab)
            wrapped = sheet.locator(f".tab.{tab} li.item .item-controls").evaluate_all("list => list.filter(e => new Set([...e.children].map(c => Math.round(c.getBoundingClientRect().top / 8))).size > 1).map(e => e.closest('li').innerText)")
            equal(wrapped, [])
    t.check("star next to the other buttons", favorite)

    def tooltips():
        t.open_tab(sheet, "skills")
        edit = sheet.locator("#Skill li.item", has_text="Athletics").locator("[data-action=itemEdit]")
        shown = lambda: t.js("game.tooltip.tooltip.classList.contains('active') && game.tooltip.tooltip.textContent")
        move_mouse_away()
        equal(shown(), False)
        t.js("() => { window.tooltipDelay = null; document.addEventListener('pointerenter', e => { if (e.target.dataset?.action != 'itemEdit') return; const start = performance.now(); const check = () => document.querySelector('#tooltip.active') ? window.tooltipDelay = performance.now() - start : requestAnimationFrame(check); check(); }, {capture: true}); }")
        edit.hover()
        t.wait()
        equal(shown(), "Open Item Sheet")
        assert t.js("window.tooltipDelay") < 200, t.js("window.tooltipDelay")
        row = sheet.locator("#Skill li.item", has_text="Athletics")
        row.hover(position={"x": 260, "y": 14})
        die = lambda: row.locator(".row-action").is_visible()
        equal((shown(), die(), row.locator(".row-action").inner_text()), (False, True, "roll"))
        t.wait()
        row.locator(".row-action").hover()
        equal(shown(), False)
        t.wait()
        t.shot(sheet, "sheet-die")
        row.get_by_text("Athletics").hover()
        equal((shown(), die()), (False, False))
        # Tabs, the header, and everything else on the sheet
        for selector in ("nav [data-tab=notes]", ".pc-pool a.pc-label", ".pc-wounds [title]", ".window-header [data-action=close]"):
            element = sheet.locator(selector).first.element_handle()
            if not element: continue
            move_mouse_away()
            element.hover()
            assert shown(), selector
            equal(element.get_attribute("title") or "", "")
        move_mouse_away()
        equal(shown(), False)
    t.check("tooltips appear without delay", tooltips)

    def edit():
        sheet.locator("[name='system.pools.might.value']").fill("8")
        sheet.locator("[name='system.pools.might.value']").press("Tab")
        t.wait()
        equal(system("pools.might.value"), 8)
        sheet.locator("[data-action=incField][data-field='system.pools.might.value']").click()
        t.wait()
        equal(system("pools.might.value"), 9)
        sheet.locator("[data-action=resetPool][data-field='system.pools.might']").click()
        t.wait()
        equal(system("pools.might.value"), 14)
        t.open_tab(sheet, "advancement")
        sheet.locator("[name='system.basic.advancement.edge']").check()
        t.wait()
        equal(system("basic.advancement.edge"), True)
        sheet.locator("[data-action=resetAdvancement]").click()
        t.wait()
        equal(system("basic.advancement.edge"), False)
    t.check("edit pools and advancements", edit)

    def hover():
        t.open_tab(sheet, "combat")
        button = sheet.locator("li.item", has_text="Battleaxe").locator("[data-action=itemEdit]")
        opacity = lambda: button.evaluate("e => getComputedStyle(e).opacity")
        move_mouse_away()
        equal(opacity(), "0")
        button.hover()
        t.wait(300)
        equal(opacity(), "1")
        # The type and the notes have their own columns
        row = sheet.locator("li.item", has_text="Battleaxe")
        equal(row.locator(".attack-type").inner_text(), "medium")
        assert "(" not in row.inner_text(), row.inner_text()
        t.shot(sheet, "sheet-hover")
        sheet.locator("li.item", has_text="Dagger").hover(position={"x": 430, "y": 14})
        t.wait(300)
        t.shot(sheet, "sheet-die-attack")
        sheet.locator(".pc-pool").first.hover()
        t.wait(300)
        t.shot(sheet, "sheet-hover-pool")
        sheet.locator(".pc-wound").first.hover()
        t.wait(300)
        t.shot(sheet, "sheet-hover-wound")
        t.open_tab(sheet, "items")
        move_mouse_away()
        t.wait()
        opacities = sheet.locator(".tab.items [data-action=itemCreate]").evaluate_all("list => list.map(e => getComputedStyle(e).opacity)")
        equal(set(opacities), {"1"})
        t.open_tab(sheet, "combat")
    t.check("buttons appear with the mouse", hover)

    def weapon_icon():
        axe = sheet.locator("li.item", has_text="Battleaxe")
        equal((axe.get_attribute("data-action"), axe.locator("[data-action=itemRoll]").count()), ("itemRoll", 0))
        axe.locator(".item-icon").click()
        dialog = t.roll_dialog()
        assert "Battleaxe" in dialog.inner_text(), "wrong roll"
        t.js("() => { for (const a of foundry.applications.instances.values()) if (a.constructor.name.includes('RollEngine')) a.close({animate: false}); }")
        t.wait()
    t.check("roll with the picture of a weapon", weapon_icon)

    def pictures():
        t.open_tab(sheet, "skills")
        for name in ("Athletics", "Frenzy"):
            row = sheet.locator(".tab.skills li.item", has_text=name).first
            equal(row.locator(".item-icon img").get_attribute("src"), t.js(
                "name => game.actors.getName('Tess').items.getName(name).img", name))
    t.check("skills and abilities show their picture", pictures)

    def rows():
        def rolls(row):
            row.click(position={"x": min(260, row.bounding_box()["width"] - 5), "y": 14})
            text = t.roll_dialog().inner_text()
            t.js("() => { for (const a of foundry.applications.instances.values()) if (a.constructor.name.includes('RollEngine')) a.close({animate: false}); }")
            t.wait()
            return text
        for tab, name in (("skills", "Athletics"), ("skills", "Frenzy"), ("combat", "Battleaxe")):
            t.open_tab(sheet, tab)
            assert name in rolls(sheet.locator(f".tab.{tab} li.item", has_text=name).first), name
        assert "Dodge" in rolls(sheet.locator("[data-defense=dodge]")), "Dodge"
        t.open_tab(sheet, "skills")
        sheet.locator("li.item", has_text="Frenzy").get_by_text("Frenzy").click()
        t.wait()
        equal(sheet.locator(".tab.skills li.item-desc").count(), 1)
        equal(page.locator(".roll-engine").count(), 0)
        t.open_tab(sheet, "items")
        sheet.locator("li.item", has_text="Backpack").get_by_text("Backpack").click()
        t.wait()
        equal(sheet.locator(".tab.items li.item-desc").count(), 1)
        t.open_tab(sheet, "combat")
    t.check("a click on a row rolls, a click on the name shows the description", rows)

    def use():
        item = lambda name, path: t.js("([name, path]) => foundry.utils.getProperty(game.actors.getName('Tess').items.getName(name), path)", [name, path])
        def click(tab, name, label):
            t.open_tab(sheet, tab)
            row = sheet.locator(f".tab.{tab} li.item", has_text=name).first
            row.hover(position={"x": 290, "y": 14})
            t.wait(200)
            equal((row.locator(".row-action").is_visible(), row.locator(".row-action").inner_text()), (True, label.lower()))
            t.shot(sheet, f"sheet-use-{name}")
            row.click(position={"x": 290, "y": 14})
            t.wait(500)
        t.js("game.actors.getName('Tess').update({'system.settings.combat.ammo.active': true})")
        t.js("game.actors.getName('Tess').createEmbeddedDocuments('Item', [{name: 'Arrows', type: 'ammo', system: {basic: {quantity: 1}}}])")
        t.wait()
        note = lambda: t.js("""() => {
            const message = new DOMParser().parseFromString(game.messages.contents.at(-1).content, 'text/html');
            return message.querySelector('.roll-card-title').textContent.trim() + ': ' + message.querySelector('.roll-card-note').textContent;
        }""")
        messages = lambda: t.js("game.messages.size")

        click("items", "Backpack", "Use")
        equal((note(), item("Backpack", "system.basic.quantity")), ("Backpack: Used, 0 left, Equipment", 0))
        t.js("game.actors.getName('Tess').items.getName('Backpack').update({'system.basic.quantity': 1})")
        ammo_tab = sheet.locator("li.item", has_text="Arrows").first.evaluate("e => e.closest('.tab').dataset.tab")
        click(ammo_tab, "Arrows", "Use")
        equal((note(), item("Arrows", "system.basic.quantity")), ("Arrows: Used, 0 left, Ammo", 0))
        count = messages()
        click(ammo_tab, "Arrows", "Use")
        equal(messages(), count)
        click("items", "Instant Healing", "Use")
        assert "Instant Healing: Used, Cypher" in note(), note()
        equal(item("Instant Healing", "system.archived"), True)
        row = sheet.locator("li.item", has_text="Instant Healing").first
        equal(row.get_attribute("data-action"), "clickItemDescription")
        equal(row.locator(".item-name").evaluate("e => [getComputedStyle(e).opacity, getComputedStyle(e).textDecorationLine]"), ["0.45", "line-through"])
        t.js("game.actors.getName('Tess').items.getName('Frenzy').update({'system.archived': true})")
        t.open_tab(sheet, "skills")
        frenzy = sheet.locator("li.item", has_text="Frenzy").first
        equal(frenzy.locator(".item-name").evaluate("e => getComputedStyle(e).textDecorationLine"), "line-through")
        move_mouse_away()
        t.shot(sheet, "sheet-archived")
        t.js("game.actors.getName('Tess').items.getName('Frenzy').update({'system.archived': false})")

        active = item("Chainmail", "system.active")
        armor_tab = sheet.locator("li.item", has_text="Chainmail").first.evaluate("e => e.closest('.tab').dataset.tab")
        click(armor_tab, "Chainmail", "Unequip" if active else "Equip")
        equal(item("Chainmail", "system.active"), not active)
        equipped = lambda: sheet.locator("li.item", has_text="Chainmail").first.locator(".armor-equipped").count() == 1
        equal(equipped(), not active)
        chainmail = sheet.locator("li.item", has_text="Chainmail").first
        equal(chainmail.locator(".attack-type, .item-quantity").all_inner_texts(), ["medium", "+2/−2"])
        number_left = lambda name: sheet.locator("li.item", has_text=name).first.locator(".item-quantity").bounding_box()["x"]
        equal(number_left("Chainmail"), number_left("Battleaxe"))
        middle = lambda e: (lambda box: box["x"] + box["width"] / 2)(e.bounding_box())
        for name in ["Chainmail", "Battleaxe"]:
            row = sheet.locator("li.item", has_text=name).first
            assert abs(middle(row.locator(".row-action")) - middle(row)) < 1, "not in the middle"
            assert abs(middle(row.locator(".item-quantity")) - middle(row)) < 4, "number not in the middle"
        t.js("game.actors.getName('Tess').items.getName('Chainmail').update({'system.basic.notes': 'encumbers as light armor'})")
        chainmail.locator(".item-name a").click()
        t.wait()
        equal(sheet.locator(".armor-note").inner_text().lower(), "encumbers as light armor")
        t.shot(sheet.locator(".armor-list"), "sheet-armor-note")
        chainmail.locator(".item-name a").click()
        t.js("game.actors.getName('Tess').items.getName('Chainmail').update({'system.basic.notes': ''})")
        t.wait()
        t.js("game.actors.getName('Tess').updateEmbeddedDocuments('Item', ['Chainmail', 'Shield'].map(name => ({_id: game.actors.getName('Tess').items.getName(name).id, 'system.active': name == 'Shield'})))")
        t.wait()
        order = sheet.locator("li.item[data-action=itemUse]").evaluate_all("list => list.map(e => e.querySelector('.item-name').innerText.trim().split(' ')[0]).filter(name => ['Chainmail', 'Shield'].includes(name))")
        equal(order, ["Shield", "Chainmail"])
        # The wounds of a shield are in its row, and clicks there don't unequip it
        wounds = sheet.locator("li.item", has_text="Shield").locator(".shield-wounds").first
        state = lambda: [item("Shield", "system.shield.minor.value"), item("Shield", "system.active")]
        before = state()[0]
        wounds.locator(".wound-box[data-severity=minor]:not(.filled)").first.click()
        t.wait()
        equal(state(), [before + 1, True])
        wounds.locator(".wound-box[data-severity=minor]").nth(2).click()
        t.wait()
        equal(state(), [3, True])
        t.js("before => game.actors.getName('Tess').items.getName('Shield').update({'system.shield.minor.value': before + 1})", before)
        t.wait()
        wounds.locator(".shield-severity").first.click()
        t.wait()
        equal(state(), [before + 1, True])
        sheet.locator("li.item", has=t.page.locator(".shield-wounds")).first.locator(".item-name a").click()
        t.wait()
        equal(state(), [before + 1, True])
        t.shot(sheet, "sheet-equipped")
        t.js("value => game.actors.getName('Tess').items.getName('Shield').update({'system.shield.minor.value': value})", before)
        t.js("active => game.actors.getName('Tess').updateEmbeddedDocuments('Item', ['Chainmail', 'Shield'].map(name => ({_id: game.actors.getName('Tess').items.getName(name).id, 'system.active': name == 'Shield' || !active})))", active)
        t.wait()
        click(armor_tab, "Chainmail", "Equip" if active else "Unequip")
        equal(equipped(), active)
        t.js("""async () => {
            const tess = game.actors.getName('Tess');
            await tess.items.getName('Instant Healing').update({'system.archived': false});
            await tess.items.getName('Arrows').delete();
            await tess.update({'system.settings.combat.ammo.active': false});
        }""")
        t.open_tab(sheet, "combat")
    t.check("a click on a row uses the item", use)

    def defenses():
        rows = sheet.locator(".tab.combat .pc-action").evaluate_all("list => list.map(e => e.innerText.trim().split(/\\s+/))")
        equal(rows, [["Block", "(+2)"], ["Dodge", "(−2)"], ["Initiative", "(+1)"]])
        hints = sheet.locator(".tab.combat .pc-action").evaluate_all("list => list.map(e => e.title || e.dataset.tooltipText)")
        equal(hints, ["Roll Might eased by 2 steps", "Roll Speed hindered by 2 steps", "Roll Speed eased by 1 step"])
        t.js("game.actors.getName('Tess').update({'system.combat.wounds.major.value': 1})")
        t.wait()
        equal(sheet.locator(".pc-wounds-effect").inner_text(), "Hindered by 1")
        assert "+1" in sheet.locator("[data-defense=block]").inner_text(), "wounds not included"
    t.check("defenses include skills, armor, and wounds", defenses)

    def reasons():
        def modifiers(row):
            row.click(position={"x": 5, "y": 14})
            dialog = t.roll_dialog()
            text = dialog.locator(".roll-engine-modifiers").inner_text()
            equal(dialog.locator("[name=difficultyModifier]").input_value(), "0")
            t.shot(dialog, "roll-reasons")
            t.js("() => { for (const a of foundry.applications.instances.values()) if (a.constructor.name.includes('RollEngine')) a.close({animate: false}); }")
            t.wait()
            return text
        text = modifiers(sheet.locator("[data-defense=block]"))
        assert "+2 Armor" in text and "Situational" not in text, text
        text = modifiers(sheet.locator("li.item", has_text="Dagger"))
        assert "+1 Light weapon" in text and "Situational" not in text, text
    t.check("the roll window shows what eases or hinders", reasons)

    def pool_title():
        sheet.locator(".pc-pool a.pc-label").nth(1).click()
        dialog = t.roll_dialog()
        equal(dialog.locator(".roll-engine-title").inner_text().strip(), "Speed")
        t.shot(dialog, "roll-pool")
        t.new_message(dialog.locator("[data-action=roll]").click)
        equal(page.locator("#sidebar .roll-card-title").last.evaluate("e => e.textContent.trim()"), "Speed")
    t.check("a roll of a Pool has its name", pool_title)

    def long_names():
        height = lambda: sheet.locator(".pc-top").bounding_box()["height"]
        before = height()
        names = {"descriptor": "Strong-Willed", "type": "Enhanced Hero (Rank 2)", "focus": "Reveres a Supernatural Force"}
        old = t.js("(({descriptor, type, focus}) => ({descriptor, type, focus}))(game.actors.getName('Tess').system.basic)")
        change = lambda basic: t.js("basic => game.actors.getName('Tess').update({system: {basic}})", basic)
        change(names)
        t.wait()
        cut_off = sheet.locator(".pc-top :is(input, textarea)").evaluate_all("list => list.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.name)")
        equal(cut_off, [])
        assert abs(height() - before) < 12, (before, height())
        t.shot(sheet, "sheet-long-names")
        change(old)
        t.wait()
    t.check("the longest names of the rules fit", long_names)

    def name_lines():
        name = sheet.locator(".pc-name textarea")
        one_line = name.bounding_box()["height"]
        name.fill("Sir Bartholomew Montgomery-Featherstonehaugh III")
        name.press("Enter")
        t.wait()
        equal(t.js("game.actors.getName('Sir Bartholomew Montgomery-Featherstonehaugh III')?.name.length"), 48)
        assert name.bounding_box()["height"] > one_line * 1.2, "a long name should have two lines"
        name.fill("Tess")
        name.press("Enter")
        t.wait()
        equal(t.js("game.actors.getName('Tess')?.name"), "Tess")
        equal(name.bounding_box()["height"], one_line)
    t.check("a long name has several lines, and Enter saves it", name_lines)

    def ability_cost():
        t.js("""async () => {
            const tess = game.actors.getName("Tess");
            await tess.update({"system.settings.abilities.spellSettings.active": true, "system.settings.abilities.labelCategory2": "Tricks"});
            const ability = (name, cost, pool, sorting) => ({name, type: "ability", system: {basic: {cost, pool}, settings: {general: {sorting}}}});
            await tess.createEmbeddedDocuments("Item", [
                ability("Cost A", "3", "Intellect", "Ability"), ability("Cost B", "1+", "Pool", "Ability"), ability("Cost C", "0", "Might", "Ability"),
                ability("Cost D", "2", "Speed", "AbilityTwo"), ability("Cost E", "4", "XP", "Spell")]);
        }""")
        t.open_tab(sheet, "skills")
        t.wait()
        row = lambda name: sheet.locator(".abilities-list > .item", has_text=name)
        costs = [row("Cost " + letter).locator(".ability-cost").inner_text() for letter in "ABCDE"]
        equal(costs, ["3 Intellect", "1+ Any Pool", "", "2 Speed", "4 XP"])
        assert "(" not in row("Cost A").inner_text(), row("Cost A").inner_text()
        left = lambda locator: round(locator.bounding_box()["x"])
        equal(left(row("Cost A").locator(".ability-cost")), left(sheet.locator("#Ability .item-header .ability-cost")))
        equal(left(row("Cost E").locator(".ability-cost")), left(sheet.locator("#Spell .item-header .ability-cost")))
        skills = sheet.locator("#Skill .item-quantity")
        equal(skills.first.inner_text(), "Rating")
        text_left = lambda locator: round(locator.evaluate("e => {const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().x}"))
        cost = text_left(row("Cost A").locator(".ability-cost"))
        equal([text_left(skills.nth(i)) for i in range(2)], [cost, cost])
        skills.first.scroll_into_view_if_needed()
        t.shot(sheet, "sheet-ability-cost")
        t.js("""async () => {
            const tess = game.actors.getName("Tess");
            await tess.deleteEmbeddedDocuments("Item", tess.items.filter(item => item.name.startsWith("Cost ")).map(item => item.id));
        }""")
        t.wait()
    t.check("the cost of abilities has its own column", ability_cost)

    def wound_row():
        wounds = lambda: t.js("game.actors.getName('Tess').system.combat.wounds.minor.value")
        t.js("game.actors.getName('Tess').update({'system.combat.wounds.minor.value': 0})")
        t.wait()
        row = sheet.locator(".pc-wound").first
        width = row.bounding_box()["width"]
        for position in (4, width - 4):
            row.click(position={"x": position, "y": 12})
            t.wait()
        equal(wounds(), 2)
        t.shot(sheet, "sheet-wound-row")
        row.locator(".wound-box").first.click()
        t.wait()
        equal(wounds(), 0)
        # A box also fills those before it, or clears those after it
        for box, amount in ((2, 3), (1, 1)):
            row.locator(".wound-box").nth(box).click()
            t.wait()
            equal(wounds(), amount)
        row.locator(".wound-box").first.click()
        major = sheet.locator(".pc-wound .wound-box[data-severity=major]")
        state = lambda: t.js("(({wounds, damageTrack}) => [wounds.major.value, damageTrack.state])(game.actors.getName('Tess').system.combat)")
        major.nth(2).click()
        t.wait()
        equal(state(), [3, "Dead"])
        major.first.click()
        t.wait()
        equal(state(), [0, "Hale"])
    t.check("a click on the row adds a wound, a click on a box doesn't add another", wound_row)

    def many_wounds():
        extra = lambda amount: t.js("""amount => game.actors.getName('Tess').update({
            'system.combat.wounds.minor.extra': amount, 'system.combat.wounds.moderate.extra': amount, 'system.combat.wounds.major.extra': amount
        })""", amount)
        points = "(value => game.actors.getName('Tess').update({'system.pools.might': value, 'system.pools.speed': value, 'system.pools.intellect': value}))"
        before = t.js("(({might, speed, intellect}) => ({might, speed, intellect}))(game.actors.getName('Tess').toObject().system.pools)")
        t.js(points, {"value": 28, "max": 28, "edge": 10})
        # The largest font size of Foundry
        font = lambda scale: t.js("async fontScale => { await game.settings.set('core', 'uiConfig', {...game.settings.get('core', 'uiConfig'), fontScale}); }", scale)
        font(9)
        extra(3)
        t.wait()
        equal(sheet.locator(".pc-wounds .wound-box").count(), 18)
        sheet.locator(".pc-pool").first.hover()
        t.wait(300)
        t.shot(sheet, "sheet-many-wounds")
        outside = sheet.evaluate("""sheet => {
            const right = (e) => e.getBoundingClientRect().right;
            const pools = [...sheet.querySelectorAll('.pc-pool')].filter(pool => pool.scrollWidth > pool.clientWidth + 1).length;
            const lines = new Set([...sheet.querySelectorAll('.pc-wound')].map(e => Math.round(e.getBoundingClientRect().height))).size;
            return [pools, right(sheet.querySelector('.pc-wounds')) <= right(sheet.querySelector('.pc-stats')) + 1, lines];
        }""")
        equal(outside, [0, True, 1])
        font(5)
        t.js("pools => game.actors.getName('Tess').update({system: {pools}})", before)
        extra(0)
        t.wait()
    t.check("six wounds of each severity fit", many_wounds)

    def additional_pool():
        t.js("""game.actors.getName('Tess').update({
            'system.settings.general.additionalPool': {active: true, label: 'Luck', hasEdge: true}, 'system.pools.additional': {value: 3, max: 5}
        })""")
        t.wait()
        equal(sheet.locator(".pc-pool").count(), 4)
        tops = sheet.locator(".pc-pool").evaluate_all("list => new Set(list.map(e => Math.round(e.getBoundingClientRect().top))).size")
        equal(tops, 2)
        t.shot(sheet, "sheet-four-pools")
    t.check("additional pool", additional_pool)

    def pools():
        """Not less than 0 points with the new Cypher."""
        sheet = t.open_sheet("Tess", "skills")
        might = sheet.locator(".pc-pool-value").first
        value = lambda: [might.input_value(), t.js("game.actors.getName('Tess').system.pools.might.value")]
        before = value()[1]
        for entered, expected in (("-3", 0), ("-1", 0), ("2", 2)):
            might.fill(entered)
            might.press("Tab")
            t.wait(500)
            equal(value(), [str(expected), expected])
        t.js("game.actors.getName('Tess').update({'system.pools.might.value': -5, 'system.teen.pools.speed.value': -5})")
        t.wait()
        equal([value()[1], t.js("game.actors.getName('Tess').system.teen.pools.speed.value")], [0, 0])
        t.js("value => game.actors.getName('Tess').update({'system.pools.might.value': value})", before)
    t.check("pools never have less than 0 points", pools)

    def classic():
        t.set_edition(False)
        t.reload()
        t.js("game.settings.set('cyphersystem', 'showButtonsOnHover', false)")
        old = t.open_sheet("Tess", "combat")
        t.shot(old, "sheet-classic-combat")
        equal(old.locator(".pc-wounds, [data-action=defenseRoll]").count(), 0)
        equal(old.locator(".damage-track-select").count(), 1)
        equal(old.locator("[data-action=recoveryRoll]").count(), 1)
    t.check("classic rules", classic)

    def teen_portrait():
        t.js("Actor.create({name: 'Teena', type: 'pc', system: {basic: {unmaskedForm: 'Teen'}, settings: {general: {gameMode: 'Unmasked'}}}})")
        t.wait()
        t.open_sheet("Teena").locator(".profile-img").click()
        picker = t.page.locator("#file-picker")
        picker.locator("input[name=file]").fill("icons/svg/sun.svg")
        picker.locator("button[type=submit]").click()
        t.wait(800)
        equal(t.js("(({img, system}) => [system.teen.basic.img, img])(game.actors.getName('Teena'))"), ["icons/svg/sun.svg", "icons/svg/mystery-man.svg"])
        t.js("game.actors.getName('Teena').sheet.close({animate: false})")
    t.check("portrait of a teen character", teen_portrait)

    def recursions():
        t.js("Actor.create({name: 'Stranger', type: 'pc', system: {settings: {general: {gameMode: 'Strange'}}}})")
        t.wait()
        equal(t.open_sheet("Stranger").locator("nav [data-tab=tags]").get_attribute("data-tooltip"), "CYPHERSYSTEM.Recursions")
        t.js("game.actors.getName('Stranger').sheet.close({animate: false})")
    t.check("the tab of a Strange character is called Recursions", recursions)


run(test)
