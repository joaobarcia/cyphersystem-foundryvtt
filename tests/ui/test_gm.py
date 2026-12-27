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
        dialog = t.dialog()
        dialog.locator("[name=damage]").fill("12")
        dialog.locator("button[data-action=ok]").click()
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
        dialog = t.dialog()
        dialog.locator("[name=severity]").select_option("major")
        dialog.locator("button[data-action=shield]").click()
        t.wait(600)
        equal(t.js("game.actors.getName('Tess').items.getName('Buckler').system.shield.major.value"), 1)
        equal(t.wounds(), [1, 1, 0])
        assert "Broken" in sheet.inner_text(), "shield not shown as broken"
        t.shot(sheet, "gm-broken-shield")
    t.check("shield takes a major wound and breaks", shield)

    def treat_minor():
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        dialog = t.dialog()
        t.shot(dialog, "gm-treatment")
        dialog.locator("button[data-action=quick]").click()
        t.wait(700)
        equal(t.wounds(), [0, 1, 0])
    t.check("treat a minor wound without a roll", treat_minor)

    def rally():
        t.open_tab(sheet, "healing")
        button = sheet.locator("[data-action=rally][data-severity=moderate]")
        hint = button.evaluate("e => e.title || e.dataset.tooltipText")
        equal(hint, "Spend 5 Might points to remove a moderate wound")
        button.click()
        t.wait(500)
        equal((t.wounds(), might()), ([0, 0, 0], 5))
    t.check("rally from a moderate wound", rally)

    def treat_moderate():
        take("moderate", 1)
        t.open_tab(sheet, "healing")
        sheet.locator("[data-action=treatment]").click()
        dialog = t.dialog()
        dialog.locator("[name=severity]").select_option("moderate")
        dialog.locator("button[data-action=allInOne]").click()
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
