/**
 * Turns a character from the official character generator (the export "MCG Character") into a PC.
 * Abilities, skills, cyphers, and equipment are replaced by those from the compendiums if there is one with that name.
 * Nothing is guessed silently: what isn't clear stays as it was, and is listed in "checks".
 */

import {htmlEscape} from "./html-escape.js";
import {ARMOR_STEPS, WEAPONS} from "./rules-edition.js";

const RATINGS = ["expert", "specialized", "trained", "inability"];
const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

// Equipment that might be a weapon or armor. Only for a hint.
const WEAPON_WORDS = /\b(\w*sword|\w*axe|\w*bow|knife|knives|dagger|spear|mace|club|\w*staff|hammer|pistol|\w*gun|rifle|blaster|blade|whip|machete|rapier|sling)s?\b/i;
const ARMOR_WORDS = /\b(armou?r(ed)?|\w*mail|jerkin|jacket|coat|vest|breastplate|\w*hide|hides|bodysuit|shield)\b/i;

export function isGeneratorCharacter(data) {
  return Boolean(data) && typeof data == "object" && "character_type" in data && "might_pool" in data;
}

// The generator also has an export for Foundry, but it's made for the old rules and has no artifacts
export function isFoundryExport(data) {
  return Boolean(data?.system && data.items);
}

/**
 * Returns the data of the actor, and a list of {name, note} to check. The note is a translation key.
 */
export async function convertCharacter(data) {
  const compendiums = await loadCompendiums();
  const checks = [];
  const proficiencies = list(data.skills).filter(skill => skill.is_proficiency);
  const skills = list(data.skills).filter(skill => !skill.is_proficiency);

  const attacks = list(data.weapons).map(weapon => convertWeapon(weapon, compendiums));
  const equipment = convertEquipment(data, attacks, compendiums, checks);
  const items = [
    ...skills.map(skill => convertSkill(skill, compendiums)),
    ...list(data.abilities).map(ability => convertAbility(ability, compendiums)),
    ...list(data.cyphers).map(cypher => convertCypher(cypher, compendiums)),
    ...list(data.artifacts).map(convertArtifact),
    ...attacks,
    ...equipment
  ];

  // Items that aren't in the compendiums get the picture of their type
  for (const item of items) item.img ??= `systems/cyphersystem/icons/items/${item.type}.svg`;

  // The sheet has no place for these
  for (const ability of list(data.abilities)) {
    if (list(ability.effects).some(effect => effect.kind?.startsWith("weapon_"))) {
      checks.push({name: ability.name, note: "CYPHERSYSTEM.Import.SomeWeapons"});
    }
  }
  for (const pool of ["Might", "Speed", "Intellect"]) {
    const rating = data[pool.toLowerCase() + "_defense"];
    const isSkill = skills.some(skill => /defen[cs]e/i.test(skill.name) && skill.name.toLowerCase().includes(pool.toLowerCase()));
    if (rating && rating != "practiced" && !isSkill) {
      checks.push({name: `${pool} Defense: ${rating}`, note: "CYPHERSYSTEM.Import.Defense"});
    }
  }

  const actor = {
    name: data.name || data.character_type,
    type: "pc",
    system: {
      basic: convertBasics(data),
      pools: convertPools(data),
      combat: {
        recoveries: {
          roll: `1d6+${number(data.tier, 1) + number(data.recovery_adj)}`,  // for the classic rules
          bonus: number(data.recovery_adj)
        },
        wounds: convertWounds(data.wounds)
      },
      equipment: {
        cypherLimit: number(data.cypher_carrying_capacity, 2),
        resourcePoints: number(data.resource_points)
      },
      notes: html(data.notes),
      description: convertDescription(data),
      settings: {
        combat: {freelyUse: convertFreelyUse(proficiencies, checks)},
        equipment: {
          artifacts: {active: list(data.artifacts).length > 0},
          ...(number(data.money) && {currency: {active: true, labelCategory1: "Money", quantity1: number(data.money)}})
        }
      }
    },
    items: items
  };
  return {actor, checks};
}

/* Values */

function list(value) {
  return Array.isArray(value) ? value : [];
}

function number(value, fallback = 0) {
  return Number.isFinite(Number(value ?? NaN)) ? Math.trunc(Number(value)) : fallback;
}

// The generator marks words with __underscores__
function html(text) {
  const paragraphs = String(text ?? "").split(/\n+/).map(line => line.trim()).filter(Boolean);
  return paragraphs.map(line => `<p>${htmlEscape(line).replace(/__(.+?)__/g, "<strong>$1</strong>")}</p>`).join("");
}

function labeled(label, text) {
  return (text) ? `<p><strong>${game.i18n.localize(label)}:</strong> ${htmlEscape(String(text))}</p>` : "";
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* Character */

function convertBasics(data) {
  const name = key => data[key + "_display_name"] || data[key] || "";
  const both = (first, second) => [name(first), name(second)].filter(Boolean).join(" and ");
  const usesSpecies = game.settings.get("cyphersystem", "useSpecies");
  const descriptor = both("descriptor", "second_descriptor");
  const improvements = list(data.tier_improvements)[number(data.tier, 1) - 1] ?? {};
  return {
    // Without its own field, the species is part of the descriptor
    descriptor: (usesSpecies) ? descriptor : [descriptor, name("species")].filter(Boolean).join(" "),
    species: (usesSpecies) ? name("species") : "",
    type: name("character_type"),
    focus: both("focus", "second_focus"),
    tier: number(data.tier, 1),
    effort: number(data.effort, 1),
    xp: number(data.experience_points),
    advancement: {
      stats: Boolean(improvements.pools),
      edge: Boolean(improvements.edge),
      effort: Boolean(improvements.effort),
      skill: Boolean(improvements.skill),
      other: Boolean(improvements.other)
    }
  };
}

function convertPools(data) {
  const pools = {};
  for (const pool of ["might", "speed", "intellect"]) {
    const max = number(data[pool + "_pool"], 8);
    pools[pool] = {value: number(data[pool], max), max: max, edge: number(data[pool + "_edge"])};
  }
  return pools;
}

// Everyone has three boxes, and up to three more
function convertWounds(wounds) {
  const result = {};
  for (const severity of ["minor", "moderate", "major"]) {
    const extra = Math.clamp(number(wounds?.[severity + "_wounds_max"], 3) - 3, 0, 3);
    result[severity] = {value: Math.clamp(number(wounds?.[severity + "_wounds"]), 0, 3 + extra), max: 3 + extra, extra: extra};
  }
  return result;
}

function convertDescription(data) {
  const connection = (label, text) => (text) ? `<h3>${game.i18n.localize(label)}</h3>${html(text)}` : "";
  return html(data.background)
    + connection("CYPHERSYSTEM.Import.BackgroundConnection", data.background_connection)
    + connection("CYPHERSYSTEM.Import.FocusConnection", data.focus_connection);
}

// Such as "Freely use light and medium armor". Light weapons can be used by everyone.
function convertFreelyUse(proficiencies, checks) {
  const freelyUse = {};
  for (const {name, proficiency_categories: categories} of proficiencies) {
    const item = /armou?r/i.test(name) ? "Armor" : /weapon/i.test(name) ? "Weapon" : "";
    const weights = ["light", "medium", "heavy"].filter(weight => list(categories).some(category => ["all", weight].includes(category)));
    if (!item || weights.length == 0) {
      checks.push({name: name, note: "CYPHERSYSTEM.Import.Proficiency"});
      continue;
    }
    for (const weight of weights) {
      if (item == "Armor" || weight != "light") freelyUse[weight + item] = true;
    }
  }
  return freelyUse;
}

/* Items */

// The entries of all compendiums by name
async function loadCompendiums() {
  const compendiums = {};
  for (const name of ["abilities", "skills", "cyphers", "equipment"]) {
    const pack = game.packs.get(`cyphersystem.new-cypher-${name}`);
    const documents = await pack.getDocuments();
    compendiums[name] = new Map(documents.map(item => [item._source.name.toLowerCase(), item]));
  }
  return compendiums;
}

function fromCompendium(compendium, name) {
  const item = compendium.get(String(name).toLowerCase());
  if (!item) return null;
  const source = item.toObject();
  delete source._id;
  delete source.folder;
  source._stats = {compendiumSource: item.uuid};
  return source;
}

function convertSkill(skill, compendiums) {
  const rating = capitalize(RATINGS.find(rating => skill[rating]) ?? "practiced");
  const item = fromCompendium(compendiums.skills, skill.name)
    ?? {name: skill.name, type: "skill", system: {description: html(skill.description)}};
  return foundry.utils.mergeObject(item, {
    system: {basic: {rating: rating}, settings: {rollButton: {assets: number(skill.asset)}}}
  });
}

function convertAbility(ability, compendiums) {
  const item = fromCompendium(compendiums.abilities, ability.name);
  if (item) return item;
  const pool = [ability.pool].flat()[0];
  return {
    name: ability.name,
    type: "ability",
    system: {
      description: html(ability.description),
      basic: {cost: `${ability.cost ?? 0}${ability.additional_cost ?? ""}`, pool: pool || "Pool"}
    }
  };
}

function convertCypher(cypher, compendiums) {
  const details = labeled("CYPHERSYSTEM.Import.Form", cypher.form) + labeled("CYPHERSYSTEM.Import.Option", cypher.option);
  const level = String(cypher.level ?? "");
  const item = fromCompendium(compendiums.cyphers, cypher.name);
  if (item) {
    item.system.basic.level = level || item.system.basic.level;
    item.system.description = details + item.system.description;
    return item;
  }
  const kind = /manifest/i.test(cypher.kind) ? 2 : 1;
  return {
    name: cypher.display_name || cypher.name,
    type: "cypher",
    system: {description: details + html(cypher.description), basic: {level: level, type: [kind, 0]}}
  };
}

// The text in parentheses explains what happens after the depletion
function convertArtifact(artifact) {
  const [depletion] = String(artifact.depletion ?? "").split(" (");
  return {
    name: artifact.name,
    type: "artifact",
    system: {
      description: labeled("CYPHERSYSTEM.Import.Form", artifact.form)
        + html(artifact.description)
        + labeled("CYPHERSYSTEM.Import.Depletion", artifact.depletion),
      basic: {level: String(artifact.level ?? ""), depletion: depletion}
    }
  };
}

// The range and the tags of the generator are sometimes wrong, so those of the compendium are better
function convertWeapon(weapon, compendiums) {
  const known = fromCompendium(compendiums.equipment, weapon.name);
  const type = `${String(weapon.type).toLowerCase()} weapon`;
  const steps = WEAPONS[type]?.steps ?? 0;
  const pool = ["Might", "Speed", "Intellect"].includes(weapon.stat) ? weapon.stat : "Pool";
  const item = (known?.type == "attack") ? known : {
    name: weapon.name,
    type: "attack",
    system: {basic: {type: WEAPONS[type] ? type : "medium weapon", steps: steps, range: String(weapon.distance ?? "").toLowerCase()}}
  };
  return foundry.utils.mergeObject(item, {
    system: {
      basic: {damage: number(weapon.damage), skillRating: capitalize(String(weapon.skill || "practiced"))},
      settings: {rollButton: {pool: pool}}
    }
  });
}

/**
 * Equipment is a text with one item per line, such as "a backpack", "two candles", or "chainmail armor".
 * Weapons and armor from the compendium become attacks and armor. They are listed too, because a hammer might be a tool.
 */
function convertEquipment(data, attacks, compendiums, checks) {
  const items = [];
  const lines = String(data.equipment_rich_text ?? "")
    .replace(/<(br|\/p|\/li)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map(line => line.replace(/^[\s\-*•]+/, "").trim())
    .filter(Boolean);

  for (const line of lines) {
    const {name, quantity, details} = readLine(line);
    const attack = attacks.find(attack => attack.name.toLowerCase() == name.toLowerCase());
    if (attack) {
      attack.system.basic.notes = details;
      continue;
    }

    const known = findEquipment(name, compendiums.equipment);
    if (["attack", "armor"].includes(known?.type)) {
      known.name = capitalize(name);
      known.system.basic.notes = [quantity > 1 ? `×${quantity}` : "", details].filter(Boolean).join(", ");
      if (known.system.basic.type == "shield") addShieldWounds(known, data.shield_wounds);
      if (known.type == "attack") checks.push({name: known.name, note: "CYPHERSYSTEM.Import.AddedWeapon"});
      items.push(known);
      continue;
    }

    const armorType = Object.keys(ARMOR_STEPS).find(type => name.toLowerCase().includes(type));
    if (armorType) {
      items.push({name: capitalize(name), type: "armor", system: {basic: {type: armorType, notes: details}}});
      continue;
    }

    const fullName = capitalize(details ? `${name} (${details})` : name);
    const item = known ?? {type: "equipment", system: {basic: {}}};
    item.name = fullName;
    item.system.basic.quantity = quantity;
    items.push(item);
    if (ARMOR_WORDS.test(name)) checks.push({name: fullName, note: "CYPHERSYSTEM.Import.MaybeArmor"});
    else if (WEAPON_WORDS.test(name)) checks.push({name: fullName, note: "CYPHERSYSTEM.Import.MaybeWeapon"});
  }
  return items;
}

// "two candles (white)" has the quantity 2, the name "candles", and the details "white"
function readLine(line) {
  const [, count, rest] = line.match(new RegExp(`^(an?|${NUMBERS.join("|")})\\s+(.+)$`, "i")) ?? [null, "", line];
  const [, name, details] = rest.match(/^(.+?)\s*\(([^()]+)\)$/) ?? [null, rest, ""];
  return {name: name, details: details, quantity: Math.max(NUMBERS.indexOf(count.toLowerCase()) + 1, 1)};
}

function findEquipment(name, compendium) {
  const names = [name, name.replace(/\s+armou?r$/i, ""), name.replace(/s$/i, "")];
  return names.map(name => fromCompendium(compendium, name)).find(Boolean)
    ?? names.map(name => findSimilar(name, compendium)).find(Boolean)
    ?? null;
}

// The weapon or armor at the end of the name, such as "Knife (simple)" for "rusted knife", but not for "sheath for a knife"
function findSimilar(name, compendium) {
  if (/\b(of|for|with|and|or)\b/i.test(name)) return null;
  const baseName = item => item._source.name.replace(/\s*\(.+\)$/, "").toLowerCase();
  const similar = [...compendium.values()]
    .filter(item => ["attack", "armor"].includes(item.type) && ` ${name.toLowerCase()}`.endsWith(` ${baseName(item)}`))
    .sort((a, b) => baseName(b).length - baseName(a).length || a._source.name.length - b._source.name.length);
  return (similar.length > 0) ? fromCompendium(compendium, similar[0]._source.name) : null;
}

function addShieldWounds(shield, wounds) {
  for (const severity of ["minor", "moderate", "major"]) {
    const boxes = shield.system.shield[severity];
    boxes.value = Math.clamp(number(wounds?.[severity + "_wounds"]), 0, boxes.max);
  }
}
