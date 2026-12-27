"""The example character of the tests of the character sheet."""


def create_tess(t):
    """Create the character with the new Cypher and return the page of the GM."""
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
    return page
