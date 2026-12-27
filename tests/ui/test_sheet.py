"""Layout of the character sheet: header, tabs, and buttons that appear with the mouse."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js("""async () => {
        const tess = await Actor.create({name: 'Tess', type: 'pc', img: 'icons/svg/mystery-man.svg', system: {
            settings: {combat: {freelyUse: {mediumWeapon: true, heavyWeapon: true, mediumArmor: true}}},
            basic: {descriptor: 'Brash', type: 'Barbarian', focus: 'Blazes With Fire', tier: 2, effort: 2, xp: 3},
            equipment: {resourcePoints: 4},
            pools: {might: {value: 11, max: 14, edge: 1}, speed: {value: 9, max: 10, edge: 0}, intellect: {value: 6, max: 8, edge: 0}},
            combat: {wounds: {minor: {value: 2}, moderate: {value: 1}}}
        }});
        const items = {
            abilities: ['Frenzy', 'Shroud of Flame', 'Gentle Warmth'],
            skills: ['Initiative', 'Athletics', 'Stealth', 'Perception', 'Healing'],
            cyphers: ['Adhesion Bomb', 'Instant Healing'],
            equipment: ['Battleaxe', 'Dagger', 'Bow', 'Chainmail', 'Shield', 'Rope', 'Backpack']
        };
        for (const [name, wanted] of Object.entries(items)) {
            const documents = await game.packs.get('cyphersystem.new-cypher-' + name).getDocuments();
            await tess.createEmbeddedDocuments('Item', documents.filter(d => wanted.includes(d.name)).map(d => d.toObject()));
        }
        const update = (name, data) => tess.items.getName(name)?.update(data);
        await update('Initiative', {'system.basic.rating': 'Trained'});
        await update('Athletics', {'system.basic.rating': 'Specialized'});
    }""")
    system = lambda path: t.js("path => foundry.utils.getProperty(game.actors.getName('Tess').system, path)", path)
    sheet = t.open_sheet("Tess")

    def move_mouse_away():
        page.mouse.move(5, 900)
        t.wait(300)

    def header():
        inputs = sheet.locator(".pc-sentence input").evaluate_all("list => list.map(e => e.value)")
        equal(inputs, ["Brash", "Barbarian", "Blazes With Fire"])
        equal(sheet.locator(".pc-facts input").evaluate_all("list => list.map(e => e.value)"), ["2", "2", "3", "4"])
        equal(sheet.locator(".pc-pool-value").evaluate_all("list => list.map(e => e.value)"), ["11", "9", "6"])
        equal(sheet.locator(".pc-wounds .wound-box.filled").count(), 3)
        tops = sheet.locator(".pc-wounds .wound-boxes").evaluate_all("list => new Set(list.map(e => Math.round(e.getBoundingClientRect().top))).size")
        equal(tops, 1)
        cut_off = sheet.locator(".pc-sentence input, .pc-pools input, .pc-facts input").evaluate_all("list => list.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.name)")
        equal(cut_off, [])
    t.check("header", header)

    def tabs():
        for tab in ("skills", "combat", "items", "advancement"):
            t.open_tab(sheet, tab)
            move_mouse_away()
            t.shot(sheet, f"sheet-{tab}")
            if tab == "skills":
                text = sheet.inner_text()
                assert "Athletics" in text and "Frenzy" in text, text
        t.open_tab(sheet, "combat")
        sheet.locator(".pc-recoveries").scroll_into_view_if_needed()
        sheet.locator(".tab.combat").evaluate("e => e.scrollTo(0, e.scrollHeight)")
        move_mouse_away()
        t.shot(sheet, "sheet-combat-end")
    t.check("tabs", tabs)

    def skill_levels():
        t.open_tab(sheet, "skills")
        lefts = sheet.locator("#Skill .item-quantity").evaluate_all("list => [...new Set(list.map(e => Math.round(e.getBoundingClientRect().left)))]")
        equal(len(lefts), 1)
        name = sheet.locator("#Skill li.item:not(.item-header) .item-name").first.bounding_box()
        assert lefts[0] - name["x"] < 200, (lefts, name)
    t.check("levels of skills are a column close to the names", skill_levels)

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
        for tab in ("skills", "combat", "items"):
            t.open_tab(sheet, tab)
            wrapped = sheet.locator(f".tab.{tab} li.item .item-controls").evaluate_all("list => list.filter(e => new Set([...e.children].map(c => Math.round(c.getBoundingClientRect().top / 8))).size > 1).map(e => e.closest('li').innerText)")
            equal(wrapped, [])
    t.check("star next to the other buttons", favorite)

    def tooltips():
        t.open_tab(sheet, "skills")
        equal(sheet.locator("[title]:not([title=''])").count(), 0)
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
        die = lambda: row.locator(".row-die").is_visible()
        equal((shown(), die()), (False, True))
        t.wait()
        row.locator(".row-die").hover()
        equal(shown(), "Roll")
        t.wait()
        t.shot(sheet, "sheet-die")
        row.get_by_text("Athletics").hover()
        equal((shown(), die()), ("Show Description", False))
        move_mouse_away()
        equal(shown(), False)
    t.check("tooltips appear without delay", tooltips)

    def menu():
        has = lambda name: t.js("name => !!game.actors.getName('Tess').items.getName(name)", name)
        def choose(name, entry):
            sheet.locator("li.item", has_text=name).first.click(button="right")
            page.locator("#context-menu .context-item", has_text=entry).click()
        t.open_tab(sheet, "items")
        choose("Rope", "Delete")
        t.dialog().locator("button[data-action=no]").click()
        t.wait()
        equal(has("Rope"), True)
        choose("Rope", "Delete")
        t.dialog().locator("button[data-action=yes]").click()
        t.wait()
        equal(has("Rope"), False)
        choose("Adhesion Bomb", "Fantastic")
        t.wait()
        equal(t.js("game.actors.getName('Tess').items.getName('Adhesion Bomb').system.basic.type[1]"), 1)
        t.new_message(lambda: choose("Backpack", "Send to Chat"))
    t.check("menu of an item", menu)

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

    def rows():
        def rolls(row):
            row.click(position={"x": 260, "y": 14})
            text = t.roll_dialog().inner_text()
            t.js("() => { for (const a of foundry.applications.instances.values()) if (a.constructor.name.includes('RollEngine')) a.close({animate: false}); }")
            t.wait()
            return text
        for tab, name in (("skills", "Athletics"), ("skills", "Frenzy"), ("combat", "Battleaxe"), ("combat", "Dodge")):
            t.open_tab(sheet, tab)
            assert name in rolls(sheet.locator(f".tab.{tab} li.item", has_text=name).first), name
        t.open_tab(sheet, "skills")
        sheet.locator("li.item", has_text="Frenzy").get_by_text("Frenzy").click()
        t.wait()
        equal(sheet.locator(".tab.skills li.item-desc").count(), 1)
        equal(page.locator(".roll-engine").count(), 0)
        t.open_tab(sheet, "items")
        sheet.locator("li.item", has_text="Backpack").click(position={"x": 260, "y": 14})
        t.wait()
        equal(sheet.locator(".tab.items li.item-desc").count(), 1)
        t.open_tab(sheet, "combat")
    t.check("a click on a row rolls or shows the description", rows)

    def defenses():
        rows = sheet.locator("li.item:is([data-action=defenseRoll], [data-action=initiativeRoll])").evaluate_all("list => list.map(e => e.innerText.trim().split(/\\s+/))")
        equal(rows, [["Block", "+2"], ["Dodge", "−2"], ["Initiative", "+1"]])
        t.js("game.actors.getName('Tess').update({'system.combat.wounds.major.value': 1})")
        t.wait()
        equal(sheet.locator(".pc-wounds-effect").inner_text(), "All actions hindered (−1)")
        assert "+1" in sheet.locator("li.item", has_text="Block").first.inner_text(), "wounds not included"
    t.check("defenses include skills, armor, and wounds", defenses)

    def additional_pool():
        t.js("""game.actors.getName('Tess').update({
            'system.settings.general.additionalPool': {active: true, label: 'Luck', hasEdge: true}, 'system.pools.additional': {value: 3, max: 5}
        })""")
        t.wait()
        equal(sheet.locator(".pc-pool").count(), 4)
        t.shot(sheet, "sheet-four-pools")
    t.check("additional pool", additional_pool)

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


run(test)
