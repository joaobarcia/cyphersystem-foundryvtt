"""The compendium with creatures of the older edition."""

import re

from harness import equal, run

DEEP_ONE = ["Health: 15", "Damage: Moderate", "Armor: 2"]
FOLDERS = {
    "Fairy Tale": 36, "Fantasy": 64, "General": 8, "Horror": 26, "Modern Magic": 18, "Post-Apocalyptic": 20, "Science Fiction": 37,
    "Superheroes": 5, "Weird West": 13,
}


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()

    def complete():
        creatures = t.js("""async () => {
            const documents = await game.packs.get('cyphersystem.older-creatures').getDocuments();
            const enrich = actor => foundry.applications.ux.TextEditor.implementation.enrichHTML(actor.system.description);
            return Promise.all(documents.map(async actor => ({
                new: await enrich(actor),
                name: actor.name, folder: actor.folder?.name, text: actor.system.description, flags: actor.flags.cyphersystem,
                health: actor.system.pools.health, level: actor.system.basic.level, combat: actor.system.combat
            })));
        }""")
        folders = [creature["folder"] for creature in creatures]
        equal({name: folders.count(name) for name in sorted(set(folders))}, FOLDERS)
        for creature in creatures:
            name = creature["name"]
            assert creature["folder"] and creature["level"] > 0 and creature["health"]["max"] > 0, name
            damage = creature["combat"]["damage"]
            equal([name, creature["combat"]["damageSeverity"]], [name, "major" if damage >= 8 else "moderate" if damage >= 4 else "minor"])
            assert creature["flags"]["olderEdition"] and "genres" not in creature["flags"], name
            assert "Older edition:" in creature["text"], name
            # Rules that don't exist in the new Cypher are replaced
            left = re.search(r".{0,30}(@NewCypher|(?<!object )damage track(?!\))).{0,30}", creature["new"])
            assert not left, f"{name}: {left.group()}"
            equal([name, "(edited: " in creature["new"]], [name, "@NewCypher" in creature["text"]])
    t.check("creatures are complete", complete)

    def icons():
        equal(t.js("""async () => {
            const actors = await game.packs.get('cyphersystem.older-creatures').getDocuments();
            const missing = [];
            for (const {img} of actors) if (!(await fetch(img, {method: 'HEAD'})).ok) missing.push(img);
            return missing;
        }"""), [])
    t.check("icons exist", icons)

    def links():
        equal(t.js("""async () => {
            const pack = game.packs.get('cyphersystem.older-creatures');
            const actors = await pack.getDocuments();
            const links = actors.flatMap(actor => [...actor.system.description.matchAll(/older-creatures\\.Actor\\.(\\w+)]{(.+?)}/g)]);
            return [links.length, links.filter(([, id, name]) => pack.index.get(id)?.name != name).map(link => link[0])];
        }"""), [9, []])
    t.check("links to descriptions of abilities", links)

    def import_creature():
        t.js("""async () => {
            const pack = game.packs.get('cyphersystem.older-creatures');
            await game.actors.importFromCompendium(pack, pack.index.getName('Dragon')._id);
        }""")
        equal(t.js("""() => {
            const actor = game.actors.getName('Dragon');
            return [actor.system.pools.health.value, actor.system.combat.damageSeverity, actor.prototypeToken.bar1.attribute,
                actor.prototypeToken.texture.src == actor.img, actor.flags.cyphersystem.olderEdition];
        }"""), [45, "major", "pools.health", True, True])
        sheet = t.open_sheet("Dragon")
        text = sheet.inner_text()
        assert "up to long range, inflicting a moderate wound on all targets" in text and "points of damage" not in text, text
        t.shot(sheet, "creature")
        equal([sheet.locator("nav .item").first.inner_text(), sheet.locator("nav .item.active").inner_text()], ["Description", "Description"])
        sheet.locator(".tab.description p", has_text="Older edition").scroll_into_view_if_needed()
        t.shot(sheet, "creature-end")
        t.js("game.actors.getName('Dragon').sheet.close()")
    t.check("import a creature", import_creature)

    def tables():
        t.js("""async () => {
            const pack = game.packs.get('cyphersystem.older-creatures');
            for (const name of ['Shadow Elf', 'Baba Yaga']) await game.actors.importFromCompendium(pack, pack.index.getName(name)._id);
        }""")
        for name, selector in (("Shadow Elf", ".tab.description table"), ("Baba Yaga", ".tab.description a.content-link")):
            sheet = t.open_sheet(name)
            sheet.locator(selector).first.scroll_into_view_if_needed()
            t.shot(sheet, "creature-" + name.lower().replace(" ", "-"))
            t.js("name => game.actors.getName(name).sheet.close()", name)
    t.check("tables and links on the sheet", tables)

    def older_npc():
        # NPCs with their text in the notes
        t.js("Actor.create({name: 'Bandit', type: 'npc', system: {notes: '<p>Wants gold</p>'}})")
        sheet = t.open_sheet("Bandit")
        equal(sheet.locator("nav .item.active").inner_text(), "Notes")
        assert "Wants gold" in sheet.inner_text()
        t.js("game.actors.getName('Bandit').sheet.close()")
    t.check("NPCs without a description open with the notes", older_npc)

    def listed():
        t.js("game.packs.get('cyphersystem.older-creatures').render(true)")
        window = page.locator(".compendium-directory", has_text="Creatures (C1)").last
        window.wait_for()
        window.locator(".folder-header", has_text="Horror").click()
        t.wait()
        equal(window.locator(".folder-header").count(), len(FOLDERS))
        entry = window.locator(".entry", has_text="Deep One")
        equal(entry.locator(".entry-level").inner_text(), "Level 4")
        levels = """() => [...document.querySelectorAll('.compendium-directory .folder.expanded .entry')].map(entry =>
            [Number(entry.querySelector('.entry-level').textContent.split(' ')[1]), entry.querySelector('.entry-name').textContent.trim()])"""
        alphabetical = t.js(levels)
        equal([len(alphabetical), alphabetical], [26, sorted(alphabetical, key=lambda creature: creature[1].lower())])
        button = window.locator(".sort-by-level")
        button.click()
        t.wait()
        equal([button.count(), button.get_attribute("aria-pressed"), window.locator(".entry-level").count()], [1, "true", 227])
        equal(t.js(levels), sorted(alphabetical, key=lambda creature: (creature[0], creature[1].lower())))
        entry.hover()
        t.wait()
        equal(page.locator("#tooltip").inner_text().split("\n"), DEEP_ONE)
        t.shot(page, "creature-compendium")
        button.click()
        t.wait()
        equal(t.js(levels), sorted(alphabetical, key=lambda creature: (-creature[0], creature[1].lower())))
        assert "fa-arrow-up-1-9" in button.get_attribute("class")
        t.shot(window, "creature-descending")
        # Back to the order of Foundry, without changing it
        for order in ("a", "m"):
            window.locator(".toggle-sort").click()
            t.wait()
            equal([t.js(levels), button.get_attribute("aria-pressed")], [alphabetical, "false"])
            equal(t.js("game.packs.get('cyphersystem.older-creatures').sortingMode"), order)
    t.check("compendium with a folder for each genre", listed)

    def classic():
        t.set_edition(False)
        t.reload()
        text = t.open_sheet("Dragon").inner_text()
        assert "up to long range, doing 7 points of damage to all targets" in text and "wound" not in text and "edited" not in text, text
    t.check("original text with the classic rules", classic)


run(test)
