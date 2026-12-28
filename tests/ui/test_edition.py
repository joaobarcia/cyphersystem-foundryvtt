"""Switching the rules edition as a GM does it, and the checklist for characters made with the older rules."""

from harness import equal, run


def test(t):
    gm = t.login("Gamemaster")
    window = gm.locator("#cypher-rules-edition")
    checklist = gm.locator("#cypher-edition-checklist")
    get = lambda key: t.js("key => game.settings.get('cyphersystem', key)", key)

    def open_window():
        t.js("game.settings.sheet.render({force: true})")
        settings = gm.locator("#settings-config")
        settings.locator("nav [data-tab=system], button[data-tab=system]").first.click()
        t.wait()
        return settings

    def switch():
        with gm.expect_navigation(wait_until="domcontentloaded", timeout=15000):
            window.locator("button[type=submit]").click()
        t.wait_until_ready()

    def defaults():
        return [get("damageRules"), get("showButtonsOnHover"), get("itemMacrosUseAllInOne")]

    def row(name):
        return checklist.locator(".edition-section", has=gm.locator("h3", has_text=name))

    def findings(name):
        return row(name).locator("dt").all_inner_texts()

    def empty_world():
        t.js("Actor.deleteDocuments(game.actors.map(actor => actor.id))")
        settings = open_window()
        equal(settings.locator(".cypher-settings").first.is_visible(), False)
        t.shot(settings, "edition-settings-classic")
        settings.locator("[data-key='cyphersystem.rulesEditionMenu']").click()
        window.wait_for()
        equal(window.locator("dl").count(), 0)
        t.shot(window, "edition-empty")
        switch()
        equal(defaults(), ["c2", True, True])
        equal(checklist.count(), 0)
        t.js("game.settings.set('cyphersystem', 'showButtonsOnHover', false)")
        t.reload()
        equal(get("showButtonsOnHover"), False)  # the GM's own choice stays
        settings = open_window()
        settings.locator("[data-key='cyphersystem.rulesEditionMenu']").click()
        t.shot(window, "edition-to-classic")
        switch()
        equal(defaults(), ["classic", False, False])
    t.check("switch a new world and back", empty_world)

    def old_campaign():
        t.js("""async () => {
            await Actor.create([
                {name: 'Knight', type: 'pc', system: {basic: {tier: 2}, combat: {recoveries: {roll: '1d6+4'}, damageTrack: {state: 'Impaired'}}}},
                {name: 'Fine', type: 'pc', system: {basic: {tier: 2}, combat: {recoveries: {roll: '1d6 + 2'}}}},
                {name: 'Dragon', type: 'npc', system: {combat: {damage: 8}}},
                {name: 'Wolf', type: 'npc', system: {combat: {damage: 4}}},
                {name: 'Rat', type: 'npc', system: {combat: {damage: 3}}},
                {name: 'Dog', type: 'companion', system: {combat: {damage: 5}}}
            ]);
            const [knight, fine] = ['Knight', 'Fine'].map(name => game.actors.getName(name));
            await knight.createEmbeddedDocuments('Item', [
                {name: 'Bow', type: 'attack', system: {basic: {type: 'medium weapon', damage: 4, modifier: 'hindered', steps: 1}}},
                {name: 'Dagger', type: 'attack', system: {basic: {type: 'light weapon', damage: 2}}},
                {name: 'Old Axe', type: 'attack', system: {basic: {type: 'heavy weapon', damage: 6}}},
                {name: 'Plate', type: 'armor', system: {basic: {type: 'heavy armor', rating: 3}}},
                {name: 'Practiced in Armor', type: 'ability'},
                {name: 'Shield', type: 'equipment'},
                {name: 'Speed Defense', type: 'skill', system: {basic: {rating: 'Trained'}}}
            ]);
            await knight.items.getName('Old Axe').update({'system.archived': true});
            await fine.createEmbeddedDocuments('Item', [
                {name: 'Knife', type: 'attack', system: {basic: {type: 'light weapon', damage: 2, modifier: 'eased', steps: 1}}}
            ]);
            // Tags have no basic data
            await game.actors.getName('Knight').createEmbeddedDocuments('Item', [{name: 'Disguised', type: 'tag'}]);
            const wolf = game.actors.getName('Wolf');
            await Scene.create({name: 'Forest', tokens: [
                {name: 'Alpha', actorId: wolf.id, x: 0, y: 0, delta: {system: {combat: {damage: 9}}}},
                {name: 'Wolf', actorId: wolf.id, x: 100, y: 0}
            ]});
        }""")
        open_window().locator("[data-key='cyphersystem.rulesEditionMenu']").click()
        window.wait_for()
        found = window.locator("dl").last.inner_text()
        assert "Knight" in found and "Fine" not in found and "3 creatures" in found, found
        equal(window.locator("select").evaluate_all("list => list.map(select => [select.name, select.value])"),
              [["interfaceStyle", "standard"], ["cypherStyle", "standard"]])
        window.locator("[name=interfaceStyle]").select_option("fantasy")
        window.locator("[name=cypherStyle]").select_option("scienceFiction")
        assert "Item Style" in window.inner_text() and "CYPHERSYSTEM." not in window.inner_text(), window.inner_text()
        t.shot(window, "edition-to-new")
        switch()
        checklist.wait_for()
        equal([get("interfaceStyle"), get("cypherStyle")], ["fantasy", "scienceFiction"])
        equal(t.js("document.body.classList.contains('cypher-style-fantasy')"), True)
        equal(findings("Knight"), ["Not freely used", "Weapons", "Wounds", "Recovery", "Shields", "Skills"])
        equal(row("Fine").count(), 0)
        entries = row("Knight").inner_text()
        assert "hindered by 1" in entries and "Practiced in Armor" in entries and "Old Axe" not in entries, entries
        t.shot(checklist, "edition-checklist")
        checklist.locator("summary").first.click()
        t.wait()
        t.shot(checklist, "edition-checklist-explanations")
        checklist.locator("summary").first.click()
    t.check("switch an old campaign", old_campaign)

    def edit():
        row("Knight").locator("a", has_text="Plate").click()
        sheet = gm.locator(".application.actor").last
        box = sheet.locator("[name='system.settings.combat.freelyUse.heavyArmor']")
        box.wait_for()
        box.check()
        sheet.locator("[name='system.settings.combat.freelyUse.mediumWeapon']").check()
        t.wait(700)
        equal(findings("Knight"), ["Weapons", "Wounds", "Recovery", "Shields", "Skills"])
        t.js("game.actors.getName('Knight').sheet.close({animate: false})")
        row("Knight").locator("a", has_text="Speed Defense").click()
        gm.locator(".application.item-sheet [name='system.settings.general.defense']").wait_for()
        t.js("""async () => {
            const knight = game.actors.getName('Knight');
            await knight.items.getName('Speed Defense').sheet.close({animate: false});
            await knight.items.getName('Speed Defense').update({'system.settings.general.defense': 'dodge'});
            await knight.update({'system.combat.wounds.minor.value': 1, 'system.combat.recoveries.bonus': 2});
        }""")
        t.wait(700)
        equal(findings("Knight"), ["Weapons", "Shields"])
    t.check("the list updates while editing", edit)

    def creatures():
        section = checklist.locator(".edition-creatures")
        section.locator("summary").click()
        t.wait()
        equal(section.locator("a").all_inner_texts(), ["Dragon", "Dog", "Wolf"])
        t.shot(checklist, "edition-creatures")
        section.locator("[data-action=setSeverities]").click()
        section.wait_for(state="detached")
        severity = "actor => actor.system.combat.damageSeverity"
        equal(t.js(f"['Dragon', 'Wolf', 'Rat', 'Dog'].map(name => game.actors.getName(name)).map({severity})"),
              ["major", "moderate", "minor", "moderate"])
        equal(t.js(f"game.scenes.getName('Forest').tokens.map(token => token.actor).map({severity})"), ["major", "moderate"])
        equal(t.js("game.actors.getName('Dragon').system.combat.damage"), 8)
    t.check("wounds of creatures from their damage", creatures)

    def done():
        row("Knight").locator("[data-action=toggleDone]").check()
        t.wait(600)
        equal(row("Knight").locator("dl").count(), 0)
        t.shot(checklist, "edition-done")
        t.reload()
        equal(checklist.count(), 0)  # only opens by itself once
        settings = open_window()
        t.shot(settings, "edition-settings")
        settings.locator("[data-key='cyphersystem.editionChecklistMenu']").click()
        checklist.wait_for()
        equal(row("Knight").locator("[data-action=toggleDone]").is_checked(), True)
        t.js("game.actors.getName('Knight').delete()")
        checklist.locator(".edition-finished").wait_for()
    t.check("checked characters", done)

    def player():
        t.js("async () => { if (!game.users.getName('Pat')) await User.create({name: 'Pat', role: 1}); }")
        t.login("Pat")
        settings = t.js("""async () => { await game.settings.sheet.render({force: true});
            return document.querySelectorAll('#settings-config [data-key*=dition]').length; }""")
        equal(settings, 0)
        t.page = gm
    t.check("players can't change the edition", player)


run(test)
