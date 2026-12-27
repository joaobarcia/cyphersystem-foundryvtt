"""Dodge rolls and recoveries."""

from harness import equal, run


def test(t):
    t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js("""async () => {
        const tess = await Actor.create({name: 'Tess', type: 'pc'});
        await tess.createEmbeddedDocuments('Item', [{name: 'Chainmail', type: 'armor', system: {basic: {type: 'medium armor'}}}]);
    }""")
    sheet = t.open_sheet("Tess", "combat")
    dodge_button = sheet.locator("[data-defense=dodge]")

    def dodge(expected):
        t.wait()
        t.new_message(lambda: dodge_button.click(modifiers=["Alt"]))
        data = t.roll_data()
        equal((data["pool"], data["difficultyModifierTotal"]), ("Speed", expected))

    def dodge_dialog():
        dodge_button.click()
        dialog = t.roll_dialog()
        dialog.locator("label[for=roll-assets-1]").click()
        t.wait()
        t.new_message(dialog.locator("[data-action=roll]").first.click)
        equal(t.roll_data()["difficultyModifierTotal"], -1)

    t.check("medium armor hinders dodge by 2", lambda: dodge(-2))
    t.check("dodge with an asset in the All-in-One Roll", dodge_dialog)
    t.js("""game.actors.getName('Tess').createEmbeddedDocuments('Item', [
        {name: 'Evade', type: 'skill', system: {basic: {rating: 'Expert'}, settings: {general: {defense: 'dodge'}}}}
    ])""")
    t.check("dodge with an expert skill", lambda: dodge(1))
    t.js("game.actors.getName('Tess').items.getName('Chainmail').update({'system.active': false})")
    t.check("dodge without armor", lambda: dodge(3))
    t.js("game.actors.getName('Tess').update({'system.combat.wounds.moderate.value': 3})")
    t.check("dodge while hindered by wounds", lambda: dodge(2))

    def recover(kind, before, after, formula="1d6 + 1"):
        t.js("""([minor, moderate, major]) => game.actors.getName('Tess').update({
            'system.combat.wounds.minor.value': minor,
            'system.combat.wounds.moderate.value': moderate,
            'system.combat.wounds.major.value': major
        })""", before)
        t.wait()
        sheet.locator("[data-action=recoveryRoll]").click()
        dialog = t.dialog()
        dialog.locator("select").select_option(kind)
        t.new_message(dialog.locator("button[data-action=ok]").click)
        t.wait()
        equal((t.wounds(), t.js("game.messages.contents.at(-1).rolls[0].formula")), (after, formula))

    t.check("one-hour recovery", lambda: recover("oneHour", [2, 3, 0], [2, 2, 0]))
    t.check("ten-minute recovery", lambda: recover("tenMinutes", [2, 3, 0], [0, 3, 0]))
    t.check("recovery as Last action", lambda: recover("lastAction", [1, 0, 0], [1, 0, 0], "1d6 + 3"))

    def none_left():
        t.js("game.actors.getName('Tess').update({'system.combat.recoveries.tenHours': true})")
        t.wait()
        sheet.locator("[data-action=recoveryRoll]").click()
        t.wait(500)
        equal(t.page.locator("dialog.application").count(), 0)
        assert "recovery" in t.notifications(), "no warning"
    t.check("no recoveries left", none_left)

    def new_day():
        t.js("game.actors.getName('Tess').update({'system.combat.recoveries.tenHours': false})")
        recover("tenHours", [2, 3, 1], [2, 0, 1])
        equal(t.js("Object.values(game.actors.getName('Tess').system.combat.recoveries).filter(value => value === true).length"), 0)
    t.check("ten-hour recovery starts a new day", new_day)


run(test)
