"""Makes the pictures of the help page (docs/index.html) in the given styles, and writes the lists of settings into it.
Called by ../help.sh. The names of the checks are printed, so that a picture that is missing isn't overlooked."""

import base64
import html
import os
import re
import subprocess
import sys

from harness import run

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(HERE, "../../docs")

# Each interface style has a world with fitting genres, and a character and enemies from it
WORLDS = {
    "standard": {
        "genres": ["superheroes"], "cypherStyle": "standard", "name": "Red Sentinel", "portrait": "vigilante",
        "basic": {"descriptor": "Mysterious", "type": "Vigilante", "focus": "Moves Like the Wind"},
        "items": {"abilities": ["Fleet of Foot", "Nimble", "Sneak Attack"], "skills": ["Initiative", "Athletics", "Stealth", "Perception", "Intimidation"],
                  "cyphers": ["Adhesion Bomb", "Instant Healing"], "equipment": ["Nightstick", "Hunting knife", "Light handgun", "Kevlar vest", "Handcuffs", "Flashlight"]},
        "attack": "Nightstick", "enemies": ["Crime Boss", "Doctor Dread", "Wrath"], "builderType": "Vigilante"
    },
    "fantasy": {
        "genres": ["dungeon-fantasy", "swords-and-sorcery", "epic-fantasy"], "cypherStyle": "fantasy", "name": "Sigrun Ashmane", "portrait": "barbarian",
        "basic": {"descriptor": "Brash", "type": "Barbarian", "focus": "Blazes With Fire"},
        "items": {"abilities": ["Frenzy", "Shroud of Flame", "Gentle Warmth"], "skills": ["Initiative", "Athletics", "Stealth", "Perception", "Healing"],
                  "cyphers": ["Adhesion Bomb", "Instant Healing"], "equipment": ["Battleaxe", "Dagger", "Bow", "Chainmail", "Shield", "Rope", "Backpack"]},
        "attack": "Battleaxe", "enemies": ["Skeleton", "Ogre", "Giant Rat"], "builderType": "Archer"
    },
    "scienceFiction": {
        "genres": ["space-opera"], "cypherStyle": "scienceFiction", "name": "Nova Kade", "portrait": "starpilot",
        "basic": {"descriptor": "Clever", "type": "Starpilot", "focus": "Fuses Flesh and Steel"},
        "items": {"abilities": ["Defensive Cybernetics", "Audacious Blast", "Redline Maneuver"], "skills": ["Initiative", "Piloting spacecraft", "Hacking", "Perception", "Mechanics"],
                  "cyphers": ["Adhesion Bomb", "Instant Healing"], "equipment": ["Medium blaster pistol", "Apex edge knife", "Lightweight body armor", "Communicator", "Carryall"]},
        "attack": "Medium blaster pistol", "enemies": ["Synthetic Person", "Storm Marine", "Space Rat"], "builderType": "Starpilot"
    },
    "horror": {
        "genres": ["postapocalypse"], "cypherStyle": "standard", "name": "Ash Mercer", "portrait": "survivor",
        "basic": {"descriptor": "Tough", "type": "Survivor", "focus": "Never Says Die"},
        "items": {"abilities": ["Determination", "Despite My Wounds", "Enhanced Scavenging"], "skills": ["Initiative", "Scavenging", "Stealth", "Perception", "Outdoor survival"],
                  "cyphers": ["Adhesion Bomb", "Instant Healing"], "equipment": ["Machete", "Handaxe", "Baseball bat", "Leather jacket", "Gas mask"]},
        "attack": "Machete", "enemies": ["Zombie", "Zombie Hulk", "Marauder"], "builderType": "Survivor"
    }
}


def picture(target, style, name, more=(0, 0, 0), height=None):
    """more: additional space at the sides, at the top, and at the bottom. height: only the upper part."""
    folder = f"{DOCS}/pictures/{style}"
    os.makedirs(folder, exist_ok=True)
    box = target.bounding_box()
    side, top, bottom = more
    clip = {"x": box["x"] - side, "y": box["y"] - top, "width": box["width"] + 2 * side, "height": (height or box["height"]) + top + bottom}
    png = target.page.screenshot(animations="disabled", clip=clip)
    subprocess.run(["convert", "png:-", "-quality", "84", f"webp:{folder}/{name}.webp"], input=png, check=True)


def prepare(t, style):
    """A new world for this style, instead of the one before"""
    world = WORLDS[style]
    with open(f"{os.environ['PORTRAITS']}/{world['portrait']}.webp", "rb") as file:
        portrait = "data:image/webp;base64," + base64.b64encode(file.read()).decode()
    t.js("""async ([style, world, img]) => {
        for (const collection of [game.combats, game.actors, game.messages]) for (const document of [...collection]) await document.delete();
        await game.settings.set('cyphersystem', 'genres', world.genres);
        await game.settings.set('cyphersystem', 'cypherStyle', world.cypherStyle);
        await game.settings.set('cyphersystem', 'interfaceStyle', style);
    }""", [style, world, portrait])
    t.reload()
    missing = t.js("""async ([world, img]) => {
        const missing = [];
        const find = async (name, wanted) => {
            const documents = await game.packs.get('cyphersystem.' + name).getDocuments();
            return wanted.map(name => documents.find(document => document.name == name || document._source.name == name) ?? (missing.push(name), null)).filter(Boolean);
        };
        const hero = await Actor.create({name: world.name, type: 'pc', img, ownership: {default: 3}, system: {
            settings: {combat: {freelyUse: {mediumWeapon: true, heavyWeapon: true, mediumArmor: true}}},
            basic: {...world.basic, tier: 2, effort: 2, xp: 3},
            equipment: {resourcePoints: 4},
            pools: {might: {value: 11, max: 14, edge: 1}, speed: {value: 9, max: 10, edge: 0}, intellect: {value: 6, max: 8, edge: 0}},
            combat: {wounds: {minor: {value: 2}, moderate: {value: 1}}}
        }});
        for (const [name, wanted] of Object.entries(world.items)) {
            await hero.createEmbeddedDocuments('Item', (await find('new-cypher-' + name, wanted)).map(document => document.toObject()));
        }
        const [initiative, second] = world.items.skills.map(name => hero.items.getName(name));
        await initiative?.update({'system.basic.rating': 'Trained'});
        await second?.update({'system.basic.rating': 'Specialized'});
        await Actor.create({name: 'New Character', type: 'pc'});
        const enemies = [];
        for (const {id} of await find('older-creatures', world.enemies)) {
            enemies.push(await game.actors.importFromCompendium(game.packs.get('cyphersystem.older-creatures'), id));
        }
        const combat = await Combat.create({active: true});
        await combat.createEmbeddedDocuments('Combatant', [hero, ...enemies].map((actor, i) =>
            ({actorId: actor.id, name: actor.name, img: actor.img, initiative: 17 - 3 * i})));
        // The enemies get their own initiative. The character is next after the first of them.
        await combat.combatants.find(combatant => combatant.actorId == hero.id).update({initiative: 30});
        await enemies[0]?.update({'system.pools.health.value': Math.ceil(enemies[0].system.pools.health.max / 2)});
        return missing;
    }""", [world, portrait])
    assert not missing, missing


def pictures(t, page, style):
    world = WORLDS[style]
    t.check(f"{style}: world", lambda: prepare(t, style))
    take = lambda target, name, **options: (page.mouse.move(700, 948), t.wait(300), picture(target, style, name, **options))
    check = lambda name, function: t.check(f"{style}: {name}", function)
    close_all = lambda: (t.js("() => Promise.all([...foundry.applications.instances.values()].filter(a => a.hasFrame && a.id != 'chat').map(a => a.close({animate: false}))).then(() => {})"), t.wait(300))

    def sheet():
        window = t.open_sheet(world["name"], "skills")
        take(window, "sheet")
        t.open_tab(window, "combat")
        # With the mouse over the first attack, which shows that a click uses it
        window.locator(".attacks-list > li.item:not(.item-header)").first.hover(position={"x": 330, "y": 14})
        t.wait(500)
        picture(window, style, "combat")
    check("sheet", sheet)

    def roll():
        window = t.open_sheet(world["name"], "combat")
        window.locator("li.item", has_text=world["attack"]).click(position={"x": 330, "y": 14})
        dialog = t.roll_dialog()
        take(dialog, "roll")
        t.js("() => { CONFIG.Dice.randomUniform = () => 1 - (17 - 0.5) / 20; }")
        t.open_chat()
        t.new_message(dialog.locator("[data-action=roll]").first.click)
        take(page.locator("#chat .chat-message").last, "chat")
    check("roll", roll)

    def advance():
        window = t.open_sheet(world["name"], "advancement")
        window.locator("[data-action=advanceCharacter]").click()
        t.wait(800)
        take(page.locator(".application.cyphersystem").last, "advance")
    check("advance", advance)
    close_all()

    def builder():
        t.open_sheet("New Character").locator(".pc-build").click()
        window = page.locator(".builder-window")
        window.wait_for()
        t.wait(600)
        window.locator("[data-action=chooseEntry]", has_text=world["builderType"]).first.click()
        t.wait(600)
        take(window, "builder")
    check("builder", builder)
    close_all()

    def loot():
        take(page.locator("#cypher-bar"), "gm-panel")
        page.locator("#cypher-bar button", has_text="Generate Loot").click()
        t.wait(800)
        window = page.locator("#loot")
        for _ in range(2):
            window.locator("[data-action=changeAmount]").last.click()
        window.locator("[data-action=rollItems]").click()
        t.wait(800)
        take(window, "loot")
    check("loot", loot)
    close_all()

    def book():
        t.js("""async () => {
            const pack = game.packs.get('cyphersystem.new-cypher-book');
            await pack.getIndex();
            const book = await pack.getDocument(pack.index.contents[0]._id);
            await book.sheet.render({force: true, position: {width: 900, height: 700, left: 60, top: 60}, pageId: book.pages.getName('Healing Wounds')?.id});
        }""")
        t.wait(1200)
        take(page.locator(".journal-entry, .journal-sheet").last, "book")
    check("book", book)
    close_all()

    def entries():
        # The cypher has a different name and picture in some styles
        for name, pack, entry in (("cypher", "new-cypher-cyphers", "Adhesion Bomb"), ("creature", "older-creatures", world["enemies"][1])):
            t.js("""async ([pack, name]) => {
                const documents = await game.packs.get('cyphersystem.' + pack).getDocuments();
                const entry = documents.find(document => [document.name, document._source.name].includes(name));
                await entry.sheet.render({force: true, position: {left: 60, top: 60}});
            }""", [pack, entry])
            t.wait(1000)
            take(page.locator(".application.sheet").last, name)
            close_all()
    check("entries", entries)

    def focus():
        t.js("""async name => {
            const pack = game.packs.get('cyphersystem.new-cypher-foci');
            await pack.getIndex();
            const journal = await pack.getDocument(pack.index.getName(name)._id);
            await journal.sheet.render({force: true, position: {height: 700, left: 60, top: 60}});
        }""", world["basic"]["focus"])
        t.wait(1000)
        take(page.locator(".journal-entry, .journal-sheet").last, "focus")
    check("focus", focus)
    close_all()

    def combat():
        t.js("async () => { if (!game.combat.started) await game.combat.startCombat(); ui.sidebar.expand(); ui.combat.activate(); }")
        t.wait(800)
        rows = page.locator("#combat li.combatant")
        if not page.locator("#combat li.cypher-follow-up").count():
            rows.last.drag_to(page.locator("#combat .cypher-round-section.first"))
            t.wait(600)
        last = page.locator("#combat .cypher-round-section.last").bounding_box()
        take(page.locator("#combat"), "tracker", height=last["y"] + last["height"] + 16 - page.locator("#combat").bounding_box()["y"])
        window = t.open_sheet(world["name"], "combat")
        take(window.locator(".cypher-round-bar"), "round-bar", more=(10, 16, 10))
    check("combat", combat)
    close_all()


def picture_sizes():
    """The page reserves the space of the pictures, so that links to chapters lead to the right place while they load"""
    path = f"{DOCS}/index.html"
    with open(path) as file:
        text = file.read()

    def with_size(match):
        size = subprocess.run(["identify", "-format", 'width="%w" height="%h"', f"{DOCS}/pictures/standard/{match[1]}.webp"], capture_output=True, text=True, check=True)
        return f'<img data-picture="{match[1]}" {size.stdout}'
    text, count = re.subn(r'<img data-picture="([^"]+)"(?: width="\d+" height="\d+")?', with_size, text)
    with open(path, "w") as file:
        file.write(text)
    return f"{count} pictures"


def settings_lists(t, page):
    """The names and hints of all settings, as they are shown in Foundry"""
    t.js("() => { game.settings.sheet.render({force: true}); }")
    t.wait(1200)
    system = t.js("""() => [...document.querySelectorAll('section[data-category=system] .form-group')].map(group => ({
        group: group.closest('fieldset')?.querySelector('legend').textContent.trim() ?? '',
        name: group.querySelector('label').textContent.trim(),
        hint: group.querySelector('.hint')?.textContent.trim() ?? '',
        choices: [...group.querySelectorAll('select option')].map(option => option.textContent.trim())
    }))""")
    window = t.open_sheet("New Character", "settings")
    character = window.locator("details.pc-settings").evaluate_all("""list => list.flatMap(section => [...section.querySelectorAll('.pc-option')].map(option => ({
        group: section.querySelector('summary').textContent.trim(),
        name: option.querySelector('.pc-option-label').textContent.trim(),
        hint: option.querySelector('.pc-hint')?.title || option.querySelector('.pc-hint')?.dataset.tooltip || '',
        choices: []
    })))""")
    assert system and character, "no settings found"
    path = f"{DOCS}/index.html"
    with open(path) as file:
        text = file.read()
    for marker, entries in (("system", system), ("character", character)):
        text, count = re.subn(rf"(<!-- {marker} settings -->).*?(<!-- end -->)", lambda m: m[1] + "\n" + to_html(entries) + m[2], text, flags=re.S)
        assert count == 1, marker
    with open(path, "w") as file:
        file.write(text)
    return f"{len(system)} system, {len(character)} character"


def to_html(entries):
    result = ""
    for group in dict.fromkeys(entry["group"] for entry in entries):
        result += f"<details><summary>{html.escape(group or 'Rules')}</summary><dl>\n"
        for entry in entries:
            if entry["group"] != group or not (entry["hint"] or entry["choices"]):
                continue
            choices = f'<span class="choices">{html.escape(" · ".join(entry["choices"]))}</span>' if entry["choices"] else ""
            result += f"<dt>{html.escape(entry['name'])}</dt><dd>{html.escape(entry['hint'])}{choices}</dd>\n"
        result += "</dl></details>\n"
    return result


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    for style in sys.argv[1:]:
        pictures(t, page, style)
    if "standard" in sys.argv[1:] and os.path.exists(f"{DOCS}/index.html"):
        t.check("lists of settings", lambda: settings_lists(t, page))
        t.check("sizes of the pictures", picture_sizes)


run(test)
