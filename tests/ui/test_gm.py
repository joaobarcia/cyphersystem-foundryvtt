"""Wounds, pool damage, block rolls, shields, treatment, and rallying as the GM."""

from harness import equal, run


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js("""async () => {
        const tess = await Actor.create({name: 'Tess', type: 'pc'});
        await tess.createEmbeddedDocuments('Item', [
            {name: 'Chainmail', type: 'armor', system: {basic: {type: 'medium armor'}}},
            {name: 'Buckler', type: 'armor', system: {basic: {type: 'shield'}}},
            {name: 'Medicine', type: 'skill', system: {basic: {rating: 'Trained'}, settings: {general: {defense: 'treatment'}}}}
        ]);
        await Actor.create({name: 'Ogre', type: 'npc'});
    }""")
    t.open_chat()
    sheet = t.open_sheet("Tess", "combat")
    t.shot(sheet, "gm-combat-tab")
    might = lambda: t.js("game.actors.getName('Tess').system.pools.might.value")

    def take(severity, times):
        for _ in range(times):
            sheet.locator(f"[data-action=takeWound][data-severity={severity}] .pc-label").click()
            t.wait()

    def overflow():
        take("minor", 4)
        equal(t.wounds(), [3, 1, 0])
    t.check("wounds overflow to the next severity", overflow)

    def clear():
        sheet.locator("[data-action=toggleWoundBox][data-severity=minor][data-box='1']").click()
        t.wait()
        equal(t.wounds(), [0, 1, 0])
    t.check("clear wound boxes", clear)

    def pool_damage():
        sheet.locator("[data-action=poolDamage]").click()
        dialog = page.locator("#cypher-pool-damage")
        dialog.locator("[name=damage]").fill("12")
        dialog.locator("[name=damage]").press("Tab")
        t.wait(300)
        dialog.locator("button[type=submit]").click()
        t.wait(500)
        equal((t.wounds(), might()), ([1, 1, 0], 0))
    t.check("excess pool damage becomes a wound", pool_damage)
    t.js("game.actors.getName('Tess').update({'system.pools.might.value': 10})")

    def block():
        sheet.locator("[data-defense=block]").click()
        dialog = t.roll_dialog()
        dialog.locator("label[for=roll-assets-1]").click()
        t.wait()
        t.shot(dialog, "gm-roll-dialog")
        t.new_message(dialog.locator("[data-action=roll]").first.click)
        data = t.roll_data()
        equal((data["pool"], data["difficultyModifierTotal"]), ("Might", 3))
    t.check("block with the All-in-One Roll", block)

    def shield():
        page.locator(".blocked-wound:visible").last.click()
        dialog = page.locator("#cypher-blocked-attack")
        dialog.wait_for()
        results = lambda: dialog.locator(".blocked-attack-choices > span").all_inner_texts()
        equal(dialog.locator("button[type=submit]").all_inner_texts(), ["Reduce wound level", "Shield takes it"])
        equal(results(), ["You take no wound", "Buckler takes a minor wound"])
        dialog.locator("label[for=blocked-major]").click()
        t.wait()
        equal(results(), ["You take a moderate wound", "Buckler takes the wound and breaks"])
        t.shot(dialog, "gm-blocked")
        dialog.locator("button[value=shield]").click()
        t.wait(600)
        equal(t.js("game.actors.getName('Tess').items.getName('Buckler').system.shield.major.value"), 1)
        equal(t.wounds(), [1, 1, 0])
        assert "Broken" in sheet.inner_text(), "shield not shown as broken"
        t.shot(sheet, "gm-broken-shield")
    t.check("shield takes a major wound and breaks", shield)

    def treat_minor():
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        dialog = t.roll_dialog()
        equal(dialog.locator("[name=severity]:disabled").evaluate_all("list => list.map(e => e.value)"), ["major"])
        assert "No roll needed" in dialog.inner_text(), "wrong preview"
        t.shot(dialog, "gm-treatment")
        dialog.locator("button[type=submit]").click()
        t.wait(700)
        equal(t.wounds(), [0, 1, 0])
    t.check("treat a minor wound without a roll", treat_minor)

    def rally():
        t.open_tab(sheet, "healing")
        button = sheet.locator("[data-action=rally][data-severity=moderate]")
        hint = button.evaluate("e => e.title || e.dataset.tooltipText")
        equal(hint, "Spend 5 Might points to remove a moderate wound (Edge doesn’t apply)")
        minor = sheet.locator(".pc-action[data-severity=minor]")
        equal(minor.evaluate("e => e.title || e.dataset.tooltipText"), "You have no minor wound to remove")
        minor.click()
        t.shot(sheet, "gm-rally")
        button.click()
        t.wait(500)
        equal((t.wounds(), might()), ([0, 0, 0], 5))
        equal(sheet.locator("[data-action=rally]").count(), 0)
        take("moderate", 1)
        t.js("game.actors.getName('Tess').update({'system.pools.might.value': 4})")
        t.wait()
        hint = sheet.locator(".pc-action[data-severity=moderate]").evaluate("e => e.title || e.dataset.tooltipText")
        equal(hint, "You don’t have enough Might points.")
        t.js("game.actors.getName('Tess').update({'system.pools.might.value': 5, 'system.combat.wounds.moderate.value': 0})")
        t.wait()
    t.check("rally from a moderate wound", rally)

    def treat_moderate():
        take("moderate", 1)
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        dialog = t.roll_dialog()
        assert "Difficulty 3\nTime: ten minutes" in dialog.inner_text().replace("\n\n", "\n"), "wrong preview"  # the only wound is already chosen
        t.shot(dialog, "gm-treatment-moderate")
        dialog.locator("button[type=submit]").click()
        page.locator("#cypher-treatment").wait_for(state="detached")
        roll = t.roll_dialog()
        t.js("() => { CONFIG.Dice.randomUniform = () => 0.03; }")  # rolls a 20
        t.new_message(roll.locator("[data-action=roll]").first.click)
        data = t.roll_data()
        equal((data["baseDifficulty"], data["skillLevel"], data["finalDifficulty"]), (3, 1, 2))
        page.locator(".remove-treated-wound:visible").last.click()
        t.wait(500)
        equal(t.wounds(), [0, 0, 0])
    t.check("treat a moderate wound with the All-in-One Roll", treat_moderate)

    def shield_sheet():
        t.js("game.actors.getName('Tess').items.getName('Buckler').sheet.render(true)")
        item = page.locator(".application.item-sheet").last
        item.locator("[name='system.shield.minor.max']").wait_for()
        t.shot(item, "gm-shield-sheet")
    t.check("shield sheet", shield_sheet)

    def npc_sheet():
        npc = t.open_sheet("Ogre")
        npc.locator("[name='system.combat.damageSeverity']").wait_for()
        t.shot(npc, "gm-npc-sheet")
    t.check("npc sheet", npc_sheet)


run(test)
