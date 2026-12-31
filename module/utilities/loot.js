/**
 * Loot: random items from the compendiums of the new Cypher. They fit the genres of the world.
 */

import {cypherKind} from "./cypher-types.js";
import {fittingEntries} from "./genres.js";

const CYPHERS = "cyphersystem.new-cypher-cyphers";
const EQUIPMENT = "cyphersystem.new-cypher-equipment";

// Nonstandard cyphers are in the same table as standard ones
export const LOOT_KINDS = {
  standard: {label: "CYPHERSYSTEM.CypherStandard", icon: "fa-sparkles", pack: CYPHERS, fits: item => ["standard", "nonstandard"].includes(cypherKind(item))},
  manifest: {label: "CYPHERSYSTEM.CypherManifest", icon: "fa-flask-round-potion", pack: CYPHERS, fits: item => cypherKind(item) == "manifest"},
  powerBoost: {label: "CYPHERSYSTEM.CypherPowerBoost", icon: "fa-angles-up", pack: CYPHERS, fits: item => cypherKind(item) == "powerBoost"},
  attack: {label: "CYPHERSYSTEM.Weapons", icon: "fa-sword", pack: EQUIPMENT, fits: item => item.type == "attack"},
  armor: {label: "CYPHERSYSTEM.Armor", icon: "fa-shield-halved", pack: EQUIPMENT, fits: item => item.type == "armor"},
  equipment: {label: "CYPHERSYSTEM.LootOther", icon: "fa-backpack", pack: EQUIPMENT, fits: item => item.type == "equipment"}
};

// Chances in percent, from the table "Random Manifest Cyphers"
export const POWER_CHANCES = {low: 45, medium: 35, advanced: 12, high: 6, ultra: 2};

function pick(list) {
  return list[Math.floor(CONFIG.Dice.randomUniform() * list.length)];
}

// The chances only count for the powers that can still be found
function pickPower(powers) {
  const total = powers.reduce((sum, power) => sum + POWER_CHANCES[power], 0);
  let number = CONFIG.Dice.randomUniform() * total;
  for (const power of powers) {
    number -= POWER_CHANCES[power];
    if (number < 0) return power;
  }
  return powers.at(-1);
}

function fitsPower(cypher, power) {
  const cypherPower = cypher.flags.cyphersystem.power;
  // The power of a teleporter depends on its kind, so it has none
  return cypherPower == power || (!cypherPower && ["medium", "advanced", "ultra"].includes(power));
}

async function availableItems(kind) {
  const {pack: packId, fits} = LOOT_KINDS[kind];
  const pack = game.packs.get(packId);
  const uuids = new Set(fittingEntries(pack).map(entry => entry.uuid));
  return (await pack.getDocuments()).filter(item => uuids.has(item.uuid) && fits(item));
}

// Characters may not have a list for these types yet
const LISTS = {
  ammo: "combat.ammo",
  artifact: "equipment.artifacts",
  cypher: "equipment.cyphers",
  material: "equipment.materials",
  oddity: "equipment.oddities"
};

export async function showLists(actor, items) {
  const lists = items.map(item => LISTS[item.type]).filter(Boolean);
  if (lists.length) await actor.update(Object.fromEntries(lists.map(list => [`system.settings.${list}.active`, true])));
}

export async function giveLoot(actor, items) {
  const created = await actor.createEmbeddedDocuments("Item", items.map(item => game.items.fromCompendium(item)));
  await showLists(actor, items);
  return created;
}

// All cyphers are equally likely
export async function randomCypher() {
  const cyphers = await Promise.all(["standard", "manifest", "powerBoost"].map(availableItems));
  return pick(cyphers.flat());
}

/**
 * Cyphers for a new character: standard and manifest ones, but neither nonstandard ones nor the two highest powers.
 * @param {string[]} uuids  Cyphers that shouldn't appear
 */
export async function startingCyphers(amount, uuids = []) {
  // The power of a teleporter can be too high
  const isUnfit = item => cypherKind(item) == "nonstandard" || (cypherKind(item) == "manifest" && !item.flags.cyphersystem.power);
  const cyphers = await game.packs.get(CYPHERS).getDocuments();
  return randomLoot(["standard", "manifest"], amount, ["low", "medium", "advanced"], cyphers.filter(item => isUnfit(item) || uuids.includes(item.uuid)));
}

/**
 * Each kind is equally likely. The powers are for manifest cyphers.
 * An item only appears once, also if it's in the list already. There are fewer items if not enough fit.
 */
export async function randomLoot(kinds, amount, powers = Object.keys(POWER_CHANCES), list = []) {
  const available = new Map();
  // The compendium can load an item again, so it isn't always the same object
  const uuids = new Set(list.map(({uuid}) => uuid));
  for (const kind of kinds) available.set(kind, (await availableItems(kind)).filter(item => !uuids.has(item.uuid)));
  if (available.has("manifest")) {
    available.set("manifest", available.get("manifest").filter(cypher => powers.some(power => fitsPower(cypher, power))));
  }

  const items = [];
  while (items.length < amount) {
    const possible = kinds.filter(kind => available.get(kind).length);
    if (!possible.length) break;
    const kind = pick(possible);
    let choices = available.get(kind);
    if (kind == "manifest") {
      const cyphers = choices;
      const power = pickPower(powers.filter(entry => cyphers.some(cypher => fitsPower(cypher, entry))));
      choices = cyphers.filter(cypher => fitsPower(cypher, power));
    }
    const item = pick(choices);
    items.push(item);
    available.set(kind, available.get(kind).filter(entry => entry != item));
  }
  return items;
}
