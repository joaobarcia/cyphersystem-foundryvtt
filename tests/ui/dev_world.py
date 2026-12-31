"""Create characters, an encounter, and chat messages in the world of dev.sh."""

from harness import run


def test(t):
    t.login("Gamemaster")
    t.set_edition(True)
    # The add-on modules from MODULES
    t.js("game.settings.set('core', 'moduleConfiguration', Object.fromEntries(game.modules.map(module => [module.id, true])))")
    t.js("game.settings.set('core', 'tours', {core: {welcome: 1}}).catch(() => {})")
    t.reload()
    t.js("""async () => {
        const pat = await User.create({name: 'Pat', role: 1});
        const tess = await Actor.create({name: 'Tess', type: 'pc', img: 'worlds/test/barbarian.webp', ownership: {default: 0, [pat.id]: 3}, system: {
            settings: {combat: {freelyUse: {mediumWeapon: true, heavyWeapon: true, lightArmor: true, mediumArmor: true}}},
            basic: {descriptor: 'Brash', type: 'Barbarian', focus: 'Blazes With Fire', tier: 2, effort: 2, xp: 3},
            pools: {might: {value: 11, max: 14, edge: 1}, speed: {value: 9, max: 10, edge: 0}, intellect: {value: 6, max: 8, edge: 0}}
        }});
        const items = {
            abilities: ['Frenzy', 'Shroud of Flame', 'Gentle Warmth'],
            skills: ['Initiative', 'Athletics', 'Stealth', 'Perception', 'Healing'],
            cyphers: ['Adhesion Bomb', 'Instant Healing', 'Amazing Effort'],
            equipment: ['Battleaxe', 'Dagger', 'Bow', 'Chainmail', 'Shield', 'Rope', 'Backpack', 'Torch (3)']
        };
        for (const [name, wanted] of Object.entries(items)) {
            const documents = await game.packs.get('cyphersystem.new-cypher-' + name).getDocuments();
            const found = documents.filter(d => wanted.some(w => w.toLowerCase() == d.name.toLowerCase()));
            await tess.createEmbeddedDocuments('Item', found.map(d => d.toObject()));
        }
        const friend = await Actor.create({name: 'Friend', type: 'pc'});
        const ogre = await Actor.create({name: 'Ogre', type: 'npc', img: 'icons/creatures/abilities/mouth-teeth-long-red.webp', system: {basic: {level: 4}, pools: {health: {value: 12, max: 20}}}});
        await tess.update({'system.combat.wounds.minor.value': 2, 'system.combat.wounds.moderate.value': 1});
        const scene = await Scene.create({name: 'Arena', width: 1400, height: 800, padding: 0, grid: {size: 100}, tokenVision: false});
        await scene.activate();
        const places = [];
        for (const actor of [tess, friend, ogre]) places.push((await actor.getTokenDocument({x: 400 + 200 * places.length, y: 300, actorLink: true, texture: {src: actor.img}})).toObject());
        const tokens = await scene.createEmbeddedDocuments('Token', places);
        await game.users.getName('Pat').update({character: tess.id});
        const combat = await Combat.create({active: true});
        await combat.createEmbeddedDocuments('Combatant', tokens.map(token => ({tokenId: token.id, sceneId: scene.id, actorId: token.actorId, name: token.name})));
        await new Promise(resolve => setTimeout(resolve, 800));
        const initiative = {Friend: 20, Ogre: 15, Tess: 10};
        await combat.updateEmbeddedDocuments('Combatant', combat.combatants.map(c => ({_id: c.id, initiative: initiative[c.name]})));
        await combat.startCombat();
        await game.togglePause(false, {broadcast: true});
        const axe = tess.items.getName('Battleaxe');
        const roll = data => game.cyphersystem.rollEngineMain({actorUuid: tess.uuid, skipDialog: true, ...data});
        await roll({title: 'Climbing', pool: 'Might', skillLevel: 1, assets: 1});
        await roll({title: 'Battleaxe', pool: 'Might', itemID: axe?.id, damage: 4, effortToEase: 1, baseDifficulty: 4});
    }""")
    print(t.js("game.actors.getName('Tess').items.map(i => i.name).join(', ')"))


run(test)
