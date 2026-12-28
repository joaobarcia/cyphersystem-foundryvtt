/**
 * Creates an example of every actor and item, and opens all sheets and windows. For the tests, and to check them by hand.
 */

// The examples have a flag, so that actors of the world with the same name are never used
function example(name) {
  return game.actors.find(actor => actor.name == name && actor.getFlag("cyphersystem", "windowExample"));
}

globalThis.cypherWindows = {
  async create() {
    if (example("Tess")) return;
    const folder = await Folder.create({name: "Examples for checking windows", type: "Actor"});
    const packs = name => game.packs.get("cyphersystem.new-cypher-" + name).getDocuments();
    const pick = async (pack, ...names) => (await packs(pack)).filter(item => names.includes(item.name)).map(item => item.toObject());
    const text = "<p>A short example text, so that the layout is easy to judge. It lives in the <strong>old quarry</strong> and only comes out at night.</p><p>GM intrusion: the ground gives way.</p>";
    const equipment = await pick("equipment", "Battleaxe", "Dagger", "Chainmail", "Shield", "Rope", "Backpack");
    // Cyphers have other names in the fantasy and science fiction styles
    let cyphers = await pick("cyphers", "Adhesion Bomb", "Instant Healing");
    if (cyphers.length == 0) cyphers = (await packs("cyphers")).filter(item => item.type == "cypher").slice(0, 2).map(item => item.toObject());
    const skills = await pick("skills", "Athletics", "Stealth", "Perception");
    const abilities = await pick("abilities", "Frenzy", "Shroud of Flame");
    const lists = {attacks: {active: true}, armor: {active: true}, cyphers: {active: true}};
    const actor = (name, type, img, system, items = []) => Actor.create({
      name, type, img, items, folder: folder.id, flags: {cyphersystem: {windowExample: true}}, system: {description: text, notes: text, ...system}
    });

    await actor("Tess", "pc", "icons/svg/mystery-man.svg", {
      basic: {descriptor: "Brash", type: "Barbarian", focus: "Blazes With Fire", tier: 2, effort: 2, xp: 3},
      pools: {might: {value: 11, max: 14, edge: 1}, speed: {value: 3, max: 10, edge: 0}, intellect: {value: 6, max: 8, edge: 0}},
      combat: {wounds: {minor: {value: 1}}}, settings: {general: {tags: {active: true}}}
    }, [
      ...equipment, ...cyphers, ...skills, ...abilities,
      {name: "Arrows", type: "ammo", img: "icons/weapons/ammunition/arrows-fletching.webp", system: {basic: {quantity: 18}, description: text}},
      {name: "Butane lighter", type: "artifact", img: "icons/svg/fire.svg", system: {basic: {level: "4", depletion: "1 in 1d10"}, description: text}},
      {name: "Burned hand", type: "lasting-damage", img: "icons/svg/blood.svg", system: {basic: {damage: 2, pool: "Speed"}, description: text}},
      {name: "Responsive synth", type: "material", img: "icons/svg/item-bag.svg", system: {basic: {level: 3, quantity: 4}, description: text}},
      {name: "Whispering coin", type: "oddity", img: "icons/svg/coins.svg", system: {basic: {level: 1}, description: text}},
      {name: "Strength", type: "power-shift", img: "icons/svg/upgrade.svg", system: {basic: {shifts: 2}, description: text}},
      {name: "Ardeyn", type: "recursion", img: "icons/svg/portal.svg", system: {basic: {focus: "Wields Two Weapons at Once"}, description: text}},
      {name: "Disguised", type: "tag", img: "icons/svg/cowled.svg", system: {description: text}}
    ]);
    await actor("Ogre", "npc", "icons/svg/skull.svg", {basic: {level: 4}, pools: {health: {value: 15, max: 20}}, combat: {damageSeverity: "moderate", armor: 1}, settings: {equipment: lists}}, [...equipment, ...cyphers]);
    await actor("Rex", "companion", "icons/svg/pawprint.svg", {basic: {level: 3, disposition: "Loyal", category: "Hound", ownedBy: "Tess"}, pools: {health: {value: 9, max: 9}}}, [...skills, ...abilities]);
    await actor("Rivertown", "community", "icons/svg/village.svg", {basic: {rank: 3}, pools: {health: {value: 9, max: 9}, infrastructure: {value: 7, max: 9}}}, equipment);
    await actor("Starling", "vehicle", "icons/svg/wing.svg", {basic: {level: 5, crew: 4, weaponSystems: 2}}, equipment);
    await actor("Countdown", "marker", "icons/svg/clockwork.svg", {basic: {level: 2}, pools: {quantity: {value: 6, max: 6}}});
  },

  // The windows by group, as functions that open them
  groups() {
    const form = file => import(`/systems/cyphersystem/module/forms/${file}.js`);
    const tess = example("Tess");
    const pcButton = action => tess.sheet.element.querySelector(`[data-action=${action}]`).click();
    const sheet = document => () => document.sheet.render({force: true});
    const actors = ["Ogre", "Rex", "Rivertown", "Starling", "Countdown"].map(name => [name, sheet(example(name))]);
    const seen = new Set();
    const items = [];
    for (const item of tess.items) {
      const kind = (item.name == "Shield") ? "shield" : item.type;
      if (seen.has(kind)) continue;
      seen.add(kind);
      items.push([item.name, sheet(item)]);
    }
    const menu = key => () => new (game.settings.menus.get("cyphersystem." + key).type)().render({force: true});
    return {
      Actors: actors,
      Items: items,
      Windows: [
        ["Pool Damage", () => pcButton("poolDamage")],
        ["GM Intrusion Range", async () => (await form("gmi-range-sheet")).gmiRangeForm()],
        ["Difficulty", async () => (await form("roll-difficulty-sheet")).renderRollDifficultyForm()],
        ["Logo", menu("sheetCustomizationMenu")]
      ]
    };
  }
};
