/**
 * Advancing a character of the new Cypher, and what the choices mean. The window is in forms/character-advancement-sheet.js.
 *
 * Each advancement costs 4 XP. After four of them, the character reaches a new tier, with a new ability of the focus. Every
 * third tier also has a genre ability. Nothing on the character changes until everything is applied.
 */

import {abilityName, changesOf, createData, POOLS} from "./character-builder.js";

export const COST = 4;
export const KINDS = ["stats", "edge", "effort", "skill", "other"];  // names in system.basic.advancement
export const OTHERS = ["recovery", "focus", "armor", "weapons", "genre"];
const AMOUNT = 4;  // of advancements for a new tier
const POINTS = 4;
const MAX_EFFORT = 6;
const RECOVERY = 2;
const GENRE_TIERS = {mid: 3, high: 6};

// Kinds of attacks and defenses, from the skills "Attacking" and "Defending"
const ATTACKS = ["light bashing", "light bladed", "light ranged", "medium bashing", "medium bladed", "medium ranged", "heavy bashing",
  "heavy bladed", "heavy ranged", "unarmed"];
const DEFENSES = {block: "Might", dodge: "Speed", Might: "Might", Intellect: "Intellect"};
const COMBAT_SKILL = /attack|defen[ds]|defenc|block|dodg|gunnery/i;
const DEFENSE_SKILL = /defen[ds]|defenc|block|dodg/i;

const REPEATABLE = /(?:(?:gain|select|take|choose) this ability|can be taken) (?:multiple times|more than once|up to (two|three) times)/i;

export function newAdvance() {
  return {
    kind: "",          // one of KINDS
    points: {might: 0, speed: 0, intellect: 0},
    edge: "",
    skill: "",         // key of a skill, see skillOptions
    tierSkill: "",     // characters of the real world have another skill instead of a genre ability
    other: "",         // one of OTHERS
    abilities: {},     // uuid by step
    focus: "",         // uuid, if the focus on the sheet isn't in the compendium
    pays: true         // the XP
  };
}

/* The character */

function getPack(name) {
  return game.packs.get("cyphersystem.new-cypher-" + name);
}

// Entries that are named on the sheet, such as "Hunts and Leads". Types are without their rank there.
function findByName(pack, text) {
  const name = entry => entry.name.replace(/ \(Rank \d\)$/, "").toLowerCase();
  const found = getPack(pack).index.filter(entry => text.toLowerCase().includes(name(entry)));
  // Not "Fighter" in "Knife Fighter"
  return found.filter(entry => !found.some(other => other != entry && name(other) != name(entry) && name(other).includes(name(entry))))
    .sort((a, b) => text.toLowerCase().indexOf(name(a)) - text.toLowerCase().indexOf(name(b)));
}

async function findEntries(actor, chosenFocus) {
  const {type, focus} = actor.system.basic;
  const build = actor.getFlag("cyphersystem", "build");
  const isRealWorld = !!build?.realWorld;
  const saved = ids => ids.map(id => build?.entries?.[id]).filter(Boolean);
  const uuidsOf = (pack, text, ids) => {
    const found = findByName(pack, text).map(({uuid}) => uuid);
    return found.length ? found : saved(ids);
  };
  const load = async uuids => (await Promise.all(uuids.map(uuid => fromUuid(uuid)))).filter(Boolean);
  const types = isRealWorld ? [] : await load(uuidsOf("types", type, ["type"]).slice(0, 1));
  let foci = isRealWorld ? [] : await load(uuidsOf("foci", focus, ["focus", "focus2"]).slice(0, 2));
  if (!foci.length && chosenFocus) foci = await load([chosenFocus]);
  return {type: types[0], foci, isRealWorld};
}

/** Everything about the character that the choices depend on. */
export async function loadCharacter(actor, advance) {
  const {tier, effort, xp, advancement} = actor.system.basic;
  const {type, foci, isRealWorld} = await findEntries(actor, advance.focus);
  const items = actor.items.filter(item => !item.system.archived);
  const abilities = items.filter(item => item.type == "ability");
  const documents = await getPack("abilities").getDocuments();
  return {
    actor, tier, effort, xp, type, foci, isRealWorld, abilities,
    skills: items.filter(item => item.type == "skill"),
    taken: KINDS.filter(kind => advancement[kind]),
    documents: new Map(documents.map(item => [item.uuid, item])),
    genreAbilities: isRealWorld ? [] : await loadGenreAbilities(type)
  };
}

// The lists that the type mentions, or all of them if it isn't in the compendium
async function loadGenreAbilities(type) {
  const uuids = changesOf(type).genreAbilities?.from ?? getPack("genre-abilities").index.map(({uuid}) => uuid);
  const lists = await Promise.all(uuids.map(uuid => fromUuid(uuid)));
  const abilities = lists.filter(Boolean).flatMap(list => changesOf(list).abilities ?? []);
  // An ability can be in several lists. Those of the first tier are for the origin of superheroes.
  return [...new Map(abilities.filter(({tier}) => tier >= GENRE_TIERS.mid).map(ability => [ability.uuid, ability])).values()];
}

/** All advancements are taken, but the character doesn't have the new tier yet. */
export function isReady(character) {
  return character.taken.length >= AMOUNT;
}

/** The next advancement is the last one of the tier, or all of them are taken. */
export function reachesTier(character) {
  return character.taken.length >= AMOUNT - 1;
}

export function advancementsLeft(character) {
  return Math.max(AMOUNT - character.taken.length, 0);
}

export function canTake(character, kind) {
  return !character.taken.includes(kind) && (kind != "effort" || character.effort < MAX_EFFORT);
}

export function canTakeOther(character, other) {
  const {freelyUse} = character.actor.system.settings.combat;
  switch (other) {
    case "focus": return !character.isRealWorld;
    case "genre": return !character.isRealWorld && character.tier >= GENRE_TIERS.mid;
    case "armor": return !(freelyUse.lightArmor && freelyUse.mediumArmor && freelyUse.heavyArmor);
    case "weapons": return !(freelyUse.mediumWeapon && freelyUse.heavyWeapon);
    default: return true;
  }
}

export function resourcePoints(tier) {
  return tier >= 5 ? 3 : tier >= 3 ? 2 : 1;
}

export function paysXP(character, advance) {
  return advance.pays && !isReady(character) && character.xp >= COST;
}

/* Steps */

/**
 * What is chosen: the next advancement, and after the last one of a tier the abilities of the new tier. Those are on the
 * second page. The tier is the highest one for abilities in that step: an ability in place of another advancement is chosen
 * before the character has the new tier.
 */
export function advanceSteps(character, advance) {
  const {tier, foci, isRealWorld} = character;
  const next = tier + 1;
  const isNewTier = reachesTier(character);
  const other = (!isReady(character) && advance.kind == "other") ? advance.other : "";
  const hasGenreAbility = next % 3 == 0;
  return [
    !isReady(character) && {id: "advancement"},
    other == "focus" && {id: "otherFocus", foci, tier},
    other == "genre" && {id: "otherGenre", genreTiers: Object.values(GENRE_TIERS).filter(genreTier => genreTier <= tier)},
    // The short list is above the flowchart
    isNewTier && hasGenreAbility && !isRealWorld && {id: "genre", isNewTier, genreTiers: next <= 6 ? [next] : Object.values(GENRE_TIERS)},
    isNewTier && !isRealWorld && {id: "focus", isNewTier, foci: foci.slice(0, 1), tier: next},
    isNewTier && foci.length > 1 && {id: "focus2", isNewTier, foci: foci.slice(1), tier: next},
    isNewTier && hasGenreAbility && isRealWorld && {id: "tierSkill", isNewTier, tier: next}
  ].filter(Boolean);
}

/* Abilities */

/** How often an ability can be taken. Some can be taken several times, which their description says. */
export function abilityLimit(description = "") {
  const match = description.match(REPEATABLE);
  if (!match) return 1;
  return {two: 2, three: 3}[match[1]?.toLowerCase()] ?? Infinity;
}

// How often the character has an ability, including those chosen in the steps before this one
function amountOf(character, advance, steps, step, uuid) {
  const document = character.documents.get(uuid);
  const name = abilityName(document?.name ?? "").toLowerCase();
  const own = character.abilities.filter(item => item._stats.compendiumSource == uuid || item.name.toLowerCase() == name).length;
  const before = steps.slice(0, steps.indexOf(step));
  return own + before.filter(({id}) => advance.abilities[id] == uuid).length;
}

// The note "Requires Basic and/or Expert Follower" in a flowchart
function hasRequired(note, names) {
  const [, required] = note?.match(/^Requires (.+)$/) ?? [];
  return !required || required.split(" and/or ").some(start => names.some(name => name.startsWith(start)));
}

/**
 * The abilities of a flowchart, as a map from their uuid to {amount, isOpen, reasons}. An ability can be chosen up to the tier of the
 * step, if an arrow leads to it from one that the character has. Those of the first tier don't need that. The reasons say
 * what is missing, as {key, tier, names} for the texts CYPHERSYSTEM.Advance.Locked…
 */
export function flowchartOptions(flowchart, tier, amounts, limits) {
  const own = flowchart.filter(({uuid}) => amounts.get(uuid) > 0);
  const names = own.map(({name}) => name);
  return new Map(flowchart.map(node => {
    const amount = amounts.get(node.uuid) ?? 0;
    const isReached = node.tier == 1 || own.some(({to}) => to.includes(node.uuid));
    const reasons = [];
    if (node.tier > tier) reasons.push({key: "Tier", tier: node.tier});
    if (!hasRequired(node.note, names)) reasons.push({key: "Note", names: [node.note]});
    if (!isReached) {
      const from = flowchart.filter(({to}) => to.includes(node.uuid)).map(({name}) => name);
      reasons.push({key: from.length > 1 ? "OneOf" : "From", names: from});
    }
    const isOpen = !reasons.length && amount < (limits.get(node.uuid) ?? 1);
    return [node.uuid, {amount, isOpen, reasons}];
  }));
}

/** The abilities that can be chosen in a step, and those that the character has. */
export function abilityOptions(character, advance, steps, step) {
  const describe = uuids => [
    new Map(uuids.map(uuid => [uuid, amountOf(character, advance, steps, step, uuid)])),
    new Map(uuids.map(uuid => [uuid, abilityLimit(character.documents.get(uuid)?.system.description)]))
  ];
  if (step.foci) {
    return new Map(step.foci.flatMap(focus => {
      const {flowchart = []} = focus.flags.cyphersystem;
      return [...flowchartOptions(flowchart, step.tier, ...describe(flowchart.map(({uuid}) => uuid)))];
    }));
  }
  const abilities = character.genreAbilities.filter(({tier}) => step.genreTiers?.includes(tier));
  const [amounts, limits] = describe(abilities.map(({uuid}) => uuid));
  return new Map(abilities.map(({uuid, tier}) => [uuid, {tier, amount: amounts.get(uuid), isOpen: amounts.get(uuid) < limits.get(uuid)}]));
}

function chosenAbility(character, advance, steps, step) {
  const uuid = advance.abilities[step.id];
  return abilityOptions(character, advance, steps, step).get(uuid)?.isOpen ? uuid : "";
}

/* Skills */

/**
 * The rating after an advancement, or "" if the rules don't allow it at this tier. Skills for attacks and defenses need a
 * higher tier. Some abilities of types are exceptions: with them, the character can be specialized in an attack earlier, or
 * become an expert.
 */
export function nextRating(rating, tier, {isCombat = false, canSpecialize = false, canBeExpert = false} = {}) {
  switch (rating) {
    case "Inability": return "Practiced";
    case "Practiced": return (tier >= (isCombat ? 2 : 1)) ? "Trained" : "";
    case "Trained": return (tier >= (isCombat && !canSpecialize ? 4 : 2)) ? "Specialized" : "";
    case "Specialized": return (tier >= 6 && canBeExpert) ? "Expert" : "";
    default: return "";
  }
}

/** All skills that can be improved, as {key, group, name, from, to, description}. The key says where to find it. */
export function skillOptions(character, compendiumSkills, tier, {onlyGeneral = false} = {}) {
  const hasText = pattern => character.abilities.some(item => pattern.test(item.system.description));
  const canBeExpert = hasText(/become an expert/i);
  const canSpecializeAttack = hasText(/specialized in the same attack/i);
  const ownNames = new Set(character.skills.map(item => item.name.toLowerCase()));
  const options = [];
  const add = (option, from, {isCombat = false, isDefense = false} = {}) => {
    if (onlyGeneral && isCombat) return;
    const to = nextRating(from, tier, {isCombat, canBeExpert, canSpecialize: canSpecializeAttack && !isDefense});
    if (to) options.push({...option, from, to});
  };

  for (const {id, name, system} of character.skills) {
    const {defense} = system.settings.general;
    const isDefense = ["block", "dodge"].includes(defense) || DEFENSE_SKILL.test(name);
    add({key: `item:${id}`, group: "own", name, description: system.description}, system.basic.rating, {isDefense, isCombat: isDefense || COMBAT_SKILL.test(name)});
  }

  const [attacking, defending] = ["Attacking", "Defending"].map(name => compendiumSkills.find(skill => skill.name == name));
  for (const {uuid, name, system} of compendiumSkills.filter(skill => ![attacking, defending].includes(skill))) {
    const isCombat = COMBAT_SKILL.test(name);
    if (!ownNames.has(name.toLowerCase())) add({key: `skill:${uuid}`, group: isCombat ? "combat" : "new", name, description: system.description}, "Practiced", {isCombat});
  }
  const kinds = [...ATTACKS.map(kind => [attacking, kind, false]), ...Object.keys(DEFENSES).map(kind => [defending, kind, true])];
  for (const [skill, kind, isDefense] of kinds) {
    const name = skill && `${skill.name} (${kind})`;
    if (name && !ownNames.has(name.toLowerCase())) add({key: `kind:${kind}`, group: "combat", name, description: skill.system.description}, "Practiced", {isCombat: true, isDefense});
  }

  // Abilities that are used with an action can need a roll
  for (const {id, name, system} of onlyGeneral ? [] : character.abilities) {
    const text = system.description.replace(/<[^>]+>/g, " ").trim();
    if (/(^|[.!?)”]\s*)Enabler\.$/.test(text) || !/\b(attack|roll|task|defense)/i.test(text)) continue;
    add({key: `ability:${id}`, group: "ability", name, description: system.description}, system.settings.rollButton.skill, {isCombat: /\battack/i.test(text)});
  }
  return options;
}

async function applySkill(option, compendiumSkills, {updates, items}) {
  const [, source, id] = option.key.match(/^(\w+):(.+)$/);
  if (source == "item") return updates.push({_id: id, "system.basic.rating": option.to});
  if (source == "ability") return updates.push({_id: id, "system.settings.rollButton.skill": option.to});
  if (source == "skill") return items.push(await createData(id, {"system.basic.rating": option.to}));

  const pool = DEFENSES[id];
  const {uuid} = compendiumSkills.find(skill => skill.name == (pool ? "Defending" : "Attacking"));
  const changes = {name: option.name, "system.basic.rating": option.to};
  if (pool) changes["system.settings.rollButton.pool"] = pool;
  // Then the sheet uses it for these rolls
  if (["block", "dodge"].includes(id)) changes["system.settings.general.defense"] = id;
  items.push(await createData(uuid, changes));
}

/* What is missing, and the result */

export function pointsLeft(advance) {
  return POINTS - POOLS.reduce((sum, pool) => sum + advance.points[pool], 0);
}

/** What is still missing in a step, as a list of {key, number} for the texts CYPHERSYSTEM.Advance.Missing… */
export function missing(step, character, advance, steps, skills) {
  const need = (key, number = 1) => [{key, number}];
  if (step.id == "advancement") {
    if (!advance.kind) return need("Kind");
    if (advance.kind == "stats" && pointsLeft(advance) > 0) return need("Points", pointsLeft(advance));
    if (advance.kind == "edge" && !advance.edge) return need("Edge");
    if (advance.kind == "skill" && !skills.advancement.some(({key}) => key == advance.skill)) return need("Skill");
    if (advance.kind == "other" && !advance.other) return need("Other");
  }
  if (step.id == "tierSkill" && !skills.tierSkill.some(({key}) => key == advance.tierSkill)) return need("Skill");
  if (step.foci && !step.foci.length) return need("Focus");
  if (step.foci || step.genreTiers) {
    // At high tiers, the character can already have everything
    const isPossible = [...abilityOptions(character, advance, steps, step).values()].some(({isOpen}) => isOpen);
    if (isPossible && !chosenAbility(character, advance, steps, step)) return need("Ability");
  }
  return [];
}

/** The new abilities, by uuid. */
export function newAbilities(character, advance, steps) {
  return steps.filter(step => step.foci || step.genreTiers).map(step => chosenAbility(character, advance, steps, step)).filter(Boolean);
}

/** What changes on the character: numbers for its data, changes of items, and new items. */
export async function collectChanges(character, advance, steps, skills, compendiumSkills) {
  const {actor, tier, effort, xp, taken} = character;
  const {pools, equipment, combat} = actor.system;
  const update = {};
  const lists = {updates: [], items: []};
  const kind = isReady(character) ? "" : advance.kind;

  if (kind == "stats") {
    for (const pool of POOLS.filter(pool => advance.points[pool])) {
      update[`system.pools.${pool}.value`] = pools[pool].value + advance.points[pool];
      update[`system.pools.${pool}.max`] = pools[pool].max + advance.points[pool];
    }
  }
  if (kind == "edge") update[`system.pools.${advance.edge}.edge`] = pools[advance.edge].edge + 1;
  if (kind == "effort") update["system.basic.effort"] = effort + 1;
  if (kind == "skill") await applySkill(skills.advancement.find(({key}) => key == advance.skill), compendiumSkills, lists);
  if (kind == "other") {
    const uses = {armor: ["lightArmor", "mediumArmor", "heavyArmor"], weapons: ["mediumWeapon", "heavyWeapon"]}[advance.other] ?? [];
    for (const use of uses) update[`system.settings.combat.freelyUse.${use}`] = true;
    if (advance.other == "recovery") update["system.combat.recoveries.bonus"] = combat.recoveries.bonus + RECOVERY;
  }

  if (kind) update["system.equipment.resourcePoints"] = equipment.resourcePoints + resourcePoints(tier);
  if (paysXP(character, advance)) update["system.basic.xp"] = xp - COST;
  if (reachesTier(character)) {
    update["system.basic.tier"] = tier + 1;
    for (const other of taken) update[`system.basic.advancement.${other}`] = false;
    if (steps.some(({id}) => id == "tierSkill")) await applySkill(skills.tierSkill.find(({key}) => key == advance.tierSkill), compendiumSkills, lists);
  } else {
    update[`system.basic.advancement.${kind}`] = true;
  }

  const abilities = newAbilities(character, advance, steps);
  for (const uuid of abilities) lists.items.push(await createData(uuid));
  // "Cypher Use" and "Power Cypher Use" allow one more
  const cyphers = abilities.filter(uuid => /^(Power )?Cypher Use\b/.test(character.documents.get(uuid)?.name)).length;
  if (cyphers) update["system.equipment.cypherLimit"] = equipment.cypherLimit + cyphers;
  if (character.foci[0]?.uuid == advance.focus && !actor.system.basic.focus) update["system.basic.focus"] = character.foci[0].name;
  return {update, updates: lists.updates, items: lists.items.filter(Boolean)};
}

export async function applyAdvance(character, changes) {
  const {actor} = character;
  await actor.update(changes.update);
  if (changes.updates.length) await actor.updateEmbeddedDocuments("Item", changes.updates);
  if (changes.items.length) await actor.createEmbeddedDocuments("Item", changes.items);
}

export function canAdvance(actor) {
  return actor.type == "pc" && actor.isOwner && actor.system.basic.unmaskedForm != "Teen";
}
