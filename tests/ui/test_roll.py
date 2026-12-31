"""The All-in-One Roll window."""

from harness import equal, run


def test(t):
    t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js("""async () => {
        const tess = await Actor.create({name: 'Tess', type: 'pc', system: {
            basic: {effort: 2}, pools: {speed: {value: 10, max: 10, edge: 1}}
        }});
        await tess.createEmbeddedDocuments('Item', [{name: 'Dagger', type: 'attack', system: {basic: {type: 'light weapon', damage: 2}}}]);
    }""")

    def open_roll(data):
        t.js("""data => {
            const tess = game.actors.getName('Tess');
            game.cyphersystem.rollEngineMain({actorUuid: tess.uuid, itemID: tess.items.getName(data.item)?.id, skipDialog: false, ...data});
        }""", data)
        return t.roll_dialog()

    def choose(dialog, name, value):
        dialog.locator(f"label[for=roll-{name}-{value}]").click()
        t.wait()

    def disabled(dialog, name):
        return dialog.locator(f"input[name={name}]:disabled").evaluate_all("inputs => inputs.map(input => input.value)")

    def rows(dialog):
        names = dialog.locator(".roll-engine-numbers input").evaluate_all("inputs => inputs.map(input => input.name)")
        return list(dict.fromkeys(names))

    def attack():
        dialog = open_roll({"item": "Dagger", "pool": "Pool", "damage": 2})
        equal(rows(dialog), ["pool", "assets", "effortToEase", "effortDamage"])
        choose(dialog, "pool", "Speed")
        choose(dialog, "assets", 1)
        choose(dialog, "effortDamage", 1)
        equal(disabled(dialog, "effortToEase"), ["2"])
        equal(dialog.locator(".roll-engine-points-left").inner_text(), "You will have 8 Speed points left.")
        equal(dialog.locator("[data-action=roll]").inner_text().strip(), "Roll for 5 damage")
        equal(dialog.locator("[data-action=pay]").count(), 1)
        equal(dialog.locator(".roll-engine-title img").get_attribute("src"), t.js("game.actors.getName('Tess').items.getName('Dagger').img"))
        equal(dialog.locator("[data-action=roll] .cypher-die").count(), 1)
        t.shot(dialog, "roll-attack")
        t.new_message(dialog.locator("[data-action=roll]").click)
        data = t.roll_data()
        equal([data[key] for key in ("pool", "assets", "effortToEase", "effortDamage", "costTotal")], ["Speed", 1, 0, 1, 2])
        equal(t.js("game.actors.getName('Tess').system.pools.speed.value"), 8)
    t.check("attack with a choice of the Pool", attack)

    def skill():
        t.js("""async () => {
            const system = {basic: {rating: 'Trained'}, settings: {rollButton: {pool: 'Might'}}};
            await game.actors.getName('Tess').createEmbeddedDocuments('Item', [{name: 'Athletics', type: 'skill', system}]);
        }""")
        sheet = t.open_sheet("Tess", "skills")
        sheet.locator("li.item", has_text="Athletics").click(position={"x": 300, "y": 14})
        dialog = t.roll_dialog()
        equal(rows(dialog), ["pool", "assets", "effortToEase"])
        equal(dialog.locator("input[name=pool]:checked").get_attribute("value"), "Might")
        t.shot(dialog, "roll-skill")
        choose(dialog, "pool", "Speed")
        t.new_message(dialog.locator("[data-action=roll]").click)
        data = t.roll_data()
        equal([data["pool"], data["skillLevel"]], ["Speed", 1])
        t.js("game.actors.getName('Tess').sheet.close({animate: false})")
    t.check("skill with another Pool", skill)

    def weapons():
        t.js("""async () => {
            const attack = (name, type, pool = 'Pool') => ({name, type: 'attack', system: {basic: {type}, settings: {rollButton: {pool}}}});
            await game.actors.getName('Tess').createEmbeddedDocuments('Item', [
                attack('Mace', 'medium weapon'), attack('Greataxe', 'heavy weapon'), attack('Blast', 'special ability'), attack('Rapier', 'medium weapon', 'Speed')
            ]);
        }""")
        sheet = t.open_sheet("Tess", "combat")
        for name, pool in {"Dagger": "Speed", "Mace": "Might", "Greataxe": "Might", "Blast": None, "Rapier": "Speed"}.items():
            sheet.locator("li.item", has_text=name).click(position={"x": 300, "y": 14})
            selected = t.roll_dialog().locator("input[name=pool]:checked")
            equal((name, selected.get_attribute("value") if selected.count() else None), (name, pool))
            t.js("[...foundry.applications.instances.values()].find(app => app.element?.querySelector('.roll-engine')).close({animate: false})")
            t.wait()
        t.js("game.actors.getName('Tess').sheet.close({animate: false})")
    t.check("weapons have a usual Pool", weapons)

    def not_enough():
        t.js("game.actors.getName('Tess').update({'system.pools.speed.value': 1})")
        dialog = open_roll({"item": "Dagger", "pool": "Speed", "damage": 2})
        roll = dialog.locator("[data-action=roll]")
        equal(roll.is_enabled(), True)
        choose(dialog, "effortToEase", 1)
        equal(dialog.locator(".roll-engine-not-enough").inner_text(), "2 Speed points (not enough)")
        equal(roll.is_enabled(), False)
        assert "disabled" in dialog.locator("[data-action=pay]").get_attribute("class"), "can pay"
        t.shot(dialog, "roll-not-enough")
        choose(dialog, "effortToEase", 0)
        equal(roll.is_enabled(), True)
        t.new_message(roll.click)
    t.check("not enough points", not_enough)

    def more_options():
        dialog = open_roll({"pool": "Intellect", "title": "Lore"})
        equal(rows(dialog), ["assets", "effortToEase"])
        equal(dialog.locator("[data-action=pay]").count(), 0)
        equal(dialog.locator("[data-action=roll]").inner_text().strip(), "Roll")
        options = dialog.locator(".roll-engine-options")
        equal(options.is_visible(), False)
        dialog.locator("[data-action=toggleMore]").click()
        t.wait()
        options.locator("[name=skillLevel]").select_option("1")
        t.wait()
        dialog.locator("[data-action=toggleMore]").click()
        t.wait()
        equal(options.is_visible(), False)
        assert "+1" in dialog.locator(".roll-engine-modifiers").inner_text()
        t.new_message(dialog.locator("[data-action=roll]").click)
        data = t.roll_data()
        equal([data[key] for key in ("pool", "skillLevel", "difficultyModifierTotal")], ["Intellect", 1, 1])
    t.check("hidden options are used", more_options)


    def several_rolls():
        t.js("game.actors.getName('Tess').update({'system.pools.speed.value': 10})")
        dialog = open_roll({"pool": "Speed", "title": "Grenade"})
        choose(dialog, "effortToEase", 1)
        dialog.locator("[data-action=toggleMore]").click()
        t.wait()
        dialog.locator("[name=moreRolls]").check()
        t.wait()
        dialog.locator("[data-action=toggleMore]").click()
        t.wait()
        t.new_message(dialog.locator("[data-action=roll]").click)
        available = lambda: t.js("(({system}) => [system.basic.effort, system.pools.speed.edge])(game.actors.getName('Tess'))")
        equal(available(), [1, 0])
        dialog = open_roll({"pool": "Speed", "title": "Grenade"})
        equal(dialog.locator("[name=moreRolls]").is_visible(), True)
        t.shot(dialog, "roll-several")
        t.new_message(dialog.locator("[data-action=roll]").click)
        equal(available(), [2, 1])
    t.check("several rolls in one action", several_rolls)

    def small_screen():
        size = t.page.viewport_size
        t.page.set_viewport_size({"width": 1366, "height": 768})
        dialog = open_roll({"item": "Dagger", "pool": "Speed", "damage": 2})
        dialog.locator("[data-action=toggleMore]").click()
        t.wait()
        box = dialog.bounding_box()
        t.page.mouse.move(box["x"] + 60, box["y"] + 300)
        t.page.mouse.wheel(0, 3000)
        t.wait()
        t.shot(dialog, "roll-small-screen")
        bottom = dialog.locator("[name=moreRolls]").bounding_box()
        assert bottom["y"] + bottom["height"] < box["y"] + box["height"], (bottom, box)
        dialog.locator("[name=moreRolls]").check()
        t.wait()
        position = dialog.locator(".roll-engine").evaluate("element => element.scrollTop")
        assert position > 0, "jumped to the top after a change"
        dialog.locator("[data-action=toggleMore]").click()
        t.wait()
        t.js("[...foundry.applications.instances.values()].find(app => app.element?.querySelector('.roll-engine')).close({animate: false})")
        t.page.set_viewport_size(size)
    t.check("all options can be reached on a small screen", small_screen)

    def default():
        setting = lambda: t.js("game.settings.get('cyphersystem', 'itemMacrosUseAllInOne')")
        equal(setting(), True)
        t.set_edition(False)
        t.reload()
        equal(setting(), False)
    t.check("opens by default with the new Cypher", default)


run(test)
