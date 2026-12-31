"""Importing characters from the official character generator."""

import copy
import json

from harness import equal, run

RATINGS = {"inability": False, "practiced": True, "trained": False, "specialized": False, "expert": False}

# Only the fields that are used, with made-up values
CHARACTER = {
    "export_version": 14, "name": "Mira <b>Vex</b>", "descriptor": "Brash", "second_descriptor": "Clever", "species": "Dwarf",
    "character_type": "Barbarian", "focus": "Blazes With Fire", "tier": 2, "effort": 2, "experience_points": 3,
    "might": 12, "might_pool": 16, "might_edge": 1, "speed": 11, "speed_pool": 11, "speed_edge": 0,
    "intellect": 9, "intellect_pool": 9, "intellect_edge": 0, "speed_defense": "trained",
    "recovery_adj": 1, "resource_points": 4, "money": 7, "cypher_carrying_capacity": 3,
    "wounds": {"minor_wounds": 2, "minor_wounds_max": 6, "moderate_wounds": 0, "moderate_wounds_max": 4, "major_wounds": 0, "major_wounds_max": 3},
    "shield_wounds": {"minor_wounds": 1, "moderate_wounds": 0, "major_wounds": 0},
    "skills": [
        {**RATINGS, "name": "Athletics", "trained": True, "specialized": True, "asset": 0},
        {**RATINGS, "name": "Juggling", "description": "With __knives__ & <img src=x onerror=alert(1)>", "inability": True, "practiced": False},
        {**RATINGS, "name": "Freely use all weapons", "is_proficiency": True, "proficiency_categories": ["all"]},
        {**RATINGS, "name": "Freely use light and medium armor", "is_proficiency": True, "proficiency_categories": ["light", "medium"]}
    ],
    "abilities": [
        {"name": "Frenzy", "description": "Old text", "cost": "1", "additional_cost": "+", "pool": "Intellect"},
        {"name": "Homemade Trick", "description": "Mine", "cost": 2, "additional_cost": "+", "pool": ["Speed"]},
        {"name": "Axe Fan", "effects": [{"kind": "weapon_damage_bonus", "amount": 1}]}
    ],
    "weapons": [{"name": "Medium handgun", "type": "Medium", "damage": 5, "skill": "trained", "stat": "Speed", "distance": "Immediate"},
                {"name": "Tooth", "type": "Light", "damage": 2, "skill": "practiced", "stat": "Speed", "distance": "Immediate"}],
    "cyphers": [{"name": "Repair", "display_name": "Repairbot", "level": 7, "kind": "Manifest Cypher"},
                {"name": "Odd Thing", "level": 3, "kind": "Manifest Cypher", "form": "Pill"}],
    "artifacts": [{"name": "Butane Lighter", "level": 4, "form": "Disposable lighter", "description": "A flame", "depletion": "1 in 1d100 (empty)"}],
    "tier_improvements": [{"effort": {}}, {"edge": {"pool": "might"}, "skill": None}],
    "equipment_rich_text": "A medium handgun (with 10 bullets)\nchainmail armor\na shield\nthree torches\n50 feet (16 m) of rope\n"
                           "Dragonhide coat\na rusted knife\na backpack\ntwo handaxes\nan old battered shield\na sheath for a knife\na bone spear"
}


def test(t):
    gm = t.login("Gamemaster")
    window = gm.locator("#cypher-character-import")
    button = gm.locator("#actors .cypher-import")

    def open_actors():
        t.js("() => { ui.sidebar.expand(); ui.sidebar.changeTab('actors', 'primary'); }")
        t.wait()

    def choose(content):
        text = content if isinstance(content, str) else json.dumps(content)
        window.locator("input[type=file]").set_input_files({"name": "character.json", "mimeType": "application/json", "buffer": text.encode()})
        t.wait(700)

    def classic():
        open_actors()
        equal(button.count(), 0)
        t.set_edition(True)
        t.reload()
        open_actors()
        equal(button.count(), 1)
        equal(button.inner_text().strip(), "Import Character")
        [outer, inner] = [button.bounding_box(), button.locator("img").bounding_box()]
        assert inner["height"] > 30 and outer["y"] < inner["y"] and inner["y"] + inner["height"] < outer["y"] + outer["height"], [outer, inner]
        button.hover()
        gm.wait_for_function("document.querySelector('#tooltip.active')?.innerText == 'From the Cypher Character Builder'")
        t.wait(300)
        t.shot(gm, "import-button")
    t.check("the button is only there with the new Cypher", classic)

    def wrong_files():
        button.click()
        window.wait_for()
        t.shot(window, "import-start")
        count = t.js("game.actors.size")
        choose({"name": "Mira", "type": "pc", "system": {}, "items": []})
        assert "This is the Foundry export" in window.inner_text() and "MCG Character" in window.locator(".import-error").inner_text()
        t.shot(window, "import-foundry")
        choose("%PDF-1.7")
        assert "isn’t an “MCG Character”" in window.inner_text(), window.inner_text()
        choose({"name": "something else"})
        assert "isn’t an “MCG Character”" in window.inner_text()
        equal(t.js("game.actors.size"), count)
        t.errors.clear()  # they are also in the console
    t.check("other files", wrong_files)

    def character():
        choose(CHARACTER)
        window.locator("h2", has_text="was imported").wait_for()
        t.shot(window, "import-result")
        mira = t.js("""() => {
            const {system, name} = game.actors.find(actor => actor.name.startsWith('Mira'));
            const {basic, pools, combat, equipment, settings} = system;
            return {name, basic, might: pools.might, wounds: combat.wounds, bonus: combat.recoveries.bonus, equipment, currency: settings.equipment.currency,
                freelyUse: settings.combat.freelyUse, artifacts: settings.equipment.artifacts.active};
        }""")
        equal([mira["basic"][key] for key in ["descriptor", "species", "type", "focus", "tier", "effort", "xp"]],
              ["Brash and Clever Dwarf", "", "Barbarian", "Blazes With Fire", 2, 2, 3])
        equal(mira["basic"]["advancement"], {"stats": False, "effort": False, "edge": True, "skill": False, "other": False})
        equal(mira["might"], {"value": 12, "max": 16, "edge": 1})
        equal([mira["wounds"]["minor"]["value"]] + [mira["wounds"][key]["max"] for key in ["minor", "moderate", "major"]], [2, 6, 4, 3])
        equal([mira["bonus"], mira["equipment"], mira["currency"]["quantity1"]], [1, {"cypherLimit": 3, "resourcePoints": 4}, 7])
        equal(mira["freelyUse"], {"mediumWeapon": True, "heavyWeapon": True, "lightArmor": True, "mediumArmor": True, "heavyArmor": False})
        equal(mira["artifacts"], True)
    t.check("values of the character", character)

    def items():
        found = t.js("""() => Object.fromEntries(game.actors.find(actor => actor.name.startsWith('Mira')).items
            .map(({name, type, img, system}) => [name, {type, img, basic: system.basic, description: system.description, shield: system.shield}]))""")
        equal(sorted(found), sorted(["Athletics", "Juggling", "Frenzy", "Homemade Trick", "Axe Fan", "Medium handgun", "Tooth", "Repair",
              "Odd Thing", "Butane Lighter", "Chainmail armor", "Shield", "Torches", "50 feet (16 m) of rope", "Dragonhide coat", "Rusted knife", "Backpack", "Handaxes", "Old battered shield", "Sheath for a knife", "Bone spear"]))
        equal([found["Athletics"]["basic"]["rating"], found["Juggling"]["basic"]["rating"]], ["Specialized", "Inability"])
        assert "<strong>knives</strong>" in found["Juggling"]["description"] and "<img" not in found["Juggling"]["description"], found["Juggling"]
        assert "Old text" not in found["Frenzy"]["description"]
        equal(found["Homemade Trick"]["basic"], {"cost": "2+", "pool": "Speed"})
        gun = found["Medium handgun"]["basic"]
        equal([gun["damage"], gun["range"], gun["notes"], gun["skillRating"]], [5, "long range", "with 10 bullets", "Trained"])
        equal([found["Tooth"]["basic"]["type"], found["Tooth"]["basic"]["steps"]], ["light weapon", 1])
        equal([found["Repair"]["basic"]["level"], found["Odd Thing"]["basic"]["type"]], ["7", [2, 0]])
        equal([found["Butane Lighter"]["basic"]["level"], found["Butane Lighter"]["basic"]["depletion"]], ["4", "1 in 1d100"])
        equal([found["Chainmail armor"]["basic"]["type"], found["Shield"]["shield"]["minor"]["value"]], ["medium armor", 1])
        equal([found["Torches"]["basic"]["quantity"], found["Dragonhide coat"]["type"]], [3, "equipment"])
        equal([(found[name]["type"], found[name]["basic"]["type"], found[name]["basic"]["notes"]) for name in ["Rusted knife", "Handaxes", "Old battered shield"]],
              [("attack", "light weapon", ""), ("attack", "light weapon", "×2"), ("armor", "shield", "")])
        equal([found["Sheath for a knife"]["type"], found["Bone spear"]["type"]], ["equipment", "equipment"])
        assert not [name for name in found if "item-bag" in found[name]["img"]], found
    t.check("items", items)

    def checks():
        equal(window.locator("dt, dd a").all_inner_texts(),
              ["Armor?", "Dragonhide coat", "Now weapons", "Rusted knife", "Handaxes", "Weapons?", "Sheath for a knife", "Bone spear",
               "Only some weapons", "Axe Fan", "Missing skills", "Speed Defense: trained"])
        window.locator("dd a").first.click()
        gm.locator(".application.item-sheet").wait_for()
    t.check("what to check", checks)

    def species():
        t.js("game.settings.set('cyphersystem', 'useSpecies', true)")
        t.reload()
        open_actors()
        button.click()
        minimal = copy.deepcopy({key: CHARACTER[key] for key in ["character_type", "might_pool", "descriptor", "species"]})
        minimal["name"] = "Bare"
        choose(minimal)
        window.locator("h2", has_text="was imported").wait_for()
        equal(window.locator("dt").count(), 0)
        equal(t.js("(({descriptor, species}) => [descriptor, species])(game.actors.getName('Bare').system.basic)"), ["Brash", "Dwarf"])
    t.check("species with its own field, and missing values", species)

    def player():
        t.js("User.create({name: 'Pat', role: 1})")
        t.login("Pat")
        open_actors()
        equal(t.page.locator("#actors .cypher-import").count(), 0)
        t.page = gm
    t.check("players who can't create characters", player)


run(test)
