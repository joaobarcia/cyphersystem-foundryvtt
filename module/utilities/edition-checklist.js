/**
 * What the GM should check by hand after switching a world to the new Cypher.
 * This only looks at the data, except for setDamageSeverities(). It also works before the switch.
 */

import {FREELY_USE_ARMOR, WEAPONS} from "./rules-edition.js";

// Skills that are probably meant for these rolls. Only English names are found.
const SKILL_USES = {
  dodge: {name: /dodge|speed defen[cs]e/i, label: "CYPHERSYSTEM.Dodge"},
  block: {name: /\bblock/i, label: "CYPHERSYSTEM.Block"},
  initiative: {name: /initiative/i, label: "CYPHERSYSTEM.Initiative"},
  treatment: {name: /\bheal|medic/i, label: "CYPHERSYSTEM.Treatment"}
};

/**
 * Everything to check for a PC, as a list of {label, entries}.
 * An entry has a name and a note, and opens an item (uuid) or a tab of the character sheet (tab).
 */
export function characterFindings(actor) {
  const items = actor.items.filter(item => !item.system.archived);
  const findings = [
    {label: "FreelyUse", entries: notFreelyUsed(actor, items)},
    {label: "Weapons", entries: weaponEasements(items)},
    {label: "Wounds", entries: oldDamageTrack(actor)},
    {label: "Recovery", entries: oldRecoveryBonus(actor)},
    {label: "Shields", entries: unusableShields(items)},
    {label: "Skills", entries: unmarkedSkills(items)}
  ];
  return findings.filter(finding => finding.entries.length > 0);
}

// All PCs with something to check. The characters of players come first.
export function charactersToCheck() {
  return game.actors
    .filter(actor => actor.type == "pc")
    .map(actor => ({actor: actor, findings: characterFindings(actor)}))
    .filter(character => character.findings.length > 0)
    .sort((a, b) => b.actor.hasPlayerOwner - a.actor.hasPlayerOwner || a.actor.name.localeCompare(b.actor.name));
}

// Weapons and armor that hinder the character, because they aren't set as freely used
function notFreelyUsed(actor, items) {
  const entries = [];
  for (const item of items) {
    // Tags and recursions have no basic data
    const {type} = item.system.basic ?? {};
    const use = (item.type == "attack") ? WEAPONS[type]?.freelyUse : (item.type == "armor") ? FREELY_USE_ARMOR[type] : undefined;
    if (!use || actor.system.settings.combat.freelyUse[use]) continue;
    entries.push({name: item.name, note: game.i18n.localize("CYPHERSYSTEM." + use.capitalize()), tab: "settings"});
  }
  if (entries.length == 0) return entries;

  // Skills and abilities such as "Practiced in Armor" tell what the character can use
  for (const item of items) {
    if (!["skill", "ability"].includes(item.type) || !/weapon|armou?r/i.test(item.name)) continue;
    const note = (item.type == "skill") ? item.system.basic.rating : "Ability";
    entries.push({name: item.name, note: game.i18n.localize("CYPHERSYSTEM." + note), uuid: item.uuid, isHint: true});
  }
  return entries;
}

// Hindrances of the item count in addition to the new rules. Light weapons are usually eased.
function weaponEasements(items) {
  const entries = [];
  for (const item of items) {
    const {type, modifier, steps} = item.system.basic ?? {};
    if (item.type != "attack" || !WEAPONS[type]) continue;
    if (modifier == "hindered" && steps > 0) {
      entries.push({name: item.name, note: game.i18n.format("CYPHERSYSTEM.Checklist.HinderedBy", {amount: steps}), uuid: item.uuid});
    } else if (!steps && WEAPONS[type].steps) {
      entries.push({name: item.name, note: game.i18n.localize("CYPHERSYSTEM.Checklist.NotEased"), uuid: item.uuid});
    }
  }
  return entries;
}

function oldDamageTrack(actor) {
  const {damageTrack, wounds} = actor.system.combat;
  const hasWounds = wounds.minor.value + wounds.moderate.value + wounds.major.value > 0;
  if (damageTrack.state == "Hale" || hasWounds) return [];
  return [{
    name: game.i18n.localize("CYPHERSYSTEM.Checklist.OldDamageTrack"),
    note: game.i18n.localize("CYPHERSYSTEM." + damageTrack.state),
    tab: "combat"
  }];
}

// The new roll is always 1d6 + tier + bonus, so anything else in the old roll has to become a bonus
function oldRecoveryBonus(actor) {
  const {roll, bonus} = actor.system.combat.recoveries;
  const oldRoll = roll?.replace(/\s/g, "") ?? "";
  const added = oldRoll.match(/^1d6(?:\+(\d+))?$/i);
  if (!oldRoll || bonus || (added && Number(added[1] ?? 0) <= actor.system.basic.tier)) return [];
  return [{name: game.i18n.localize("CYPHERSYSTEM.RecoveryRoll"), note: roll, tab: "advancement"}];
}

// Only armor of the type "shield" can take wounds
function unusableShields(items) {
  const isShield = item => item.type == "armor" && item.system.basic.type == "shield";
  if (items.some(isShield)) return [];
  return items
    .filter(item => ["equipment", "armor"].includes(item.type) && /\bshield\b/i.test(item.name))
    .map(item => ({name: item.name, note: game.i18n.localize("TYPES.Item." + item.type), uuid: item.uuid}));
}

// Skills only count for these rolls if they are marked in the settings of the skill
function unmarkedSkills(items) {
  const skills = items.filter(item => item.type == "skill");
  const entries = [];
  for (const [use, {name, label}] of Object.entries(SKILL_USES)) {
    const isMarked = ({system}) => (use == "initiative") ? system.settings.general.initiative : system.settings.general.defense == use;
    if (skills.some(isMarked)) continue;
    for (const skill of skills.filter(skill => name.test(skill.name))) {
      entries.push({name: skill.name, note: game.i18n.localize(label), uuid: skill.uuid, tab: "settings"});
    }
  }
  return entries;
}

// The severity of wounds for creatures from older books
export function severityOfDamage(damage) {
  if (damage >= 8) return "major";
  return (damage >= 4) ? "moderate" : "minor";
}

function hasOldDamage(actor) {
  if (!["npc", "companion", "community"].includes(actor?.type)) return false;
  const {damage, damageSeverity} = actor.system.combat;
  return damageSeverity == "minor" && severityOfDamage(damage) != "minor";
}

// Creatures whose damage would be more than a minor wound, but which still have the default
export function creaturesToCheck() {
  return game.actors
    .filter(hasOldDamage)
    .sort((a, b) => b.system.combat.damage - a.system.combat.damage || a.name.localeCompare(b.name));
}

/**
 * Set the severity of all creatures from their damage. The damage isn't changed, so the classic rules still work.
 * Returns the number of changed actors.
 */
export async function setDamageSeverities() {
  const severity = actor => severityOfDamage(actor.system.combat.damage);
  const creatures = creaturesToCheck();
  // Before the actors are changed, because their tokens change too
  const tokens = game.scenes.contents
    .flatMap(scene => scene.tokens.contents)
    .filter(token => !token.actorLink && hasOldDamage(token.actor));

  await Actor.updateDocuments(creatures.map(actor => ({_id: actor.id, "system.combat.damageSeverity": severity(actor)})));

  // Tokens can have another damage than their actor
  for (const {actor} of tokens) {
    if (actor.system.combat.damageSeverity == severity(actor)) continue;
    await actor.update({"system.combat.damageSeverity": severity(actor)});
  }
  return creatures.length;
}
