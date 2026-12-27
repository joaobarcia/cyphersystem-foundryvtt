/**
 * The chat message of a roll: what was rolled and the most important numbers, with everything else in the details.
 */

import {blockedWoundButton, treatmentButton} from "../new-cypher-actions.js";
import {isNewCypher, pointsName, skillName} from "../rules-edition.js";
import {useEffectiveDifficulty} from "./roll-engine-main.js";

export async function rollCard(actor, data, success, initiative) {
  const item = actor.items.get(data.itemID);
  const context = {
    actorUuid: actor.uuid,
    attack: (item?.type == "attack") ? item : null,
    data: data,
    dataString: JSON.stringify(data),
    description: item ? await enrichDescription(item) : "",
    details: details(data),
    extraButtons: extraButtons(actor, data, success),
    icon: actionIcon(data),
    image: item?.img,
    notes: notes(actor, data),
    numbers: numbers(data, success, initiative),
    regainPoints: data.costTotal > 0 && data.roll.total == 20 && ["Might", "Speed", "Intellect"].includes(data.pool),
    results: data.skipRoll ? [] : results(data, success),
    showDescription: game.settings.get("cyphersystem", "alwaysShowDescriptionOnRoll"),
    showDetails: game.settings.get("cyphersystem", "showRollDetails"),
    skipRoll: data.skipRoll,
    title: rollTitle(data),
    user: game.user.id
  };
  return foundry.applications.handlebars.renderTemplate("systems/cyphersystem/templates/chat/roll.html", context);
}

async function enrichDescription(item) {
  const options = {async: true, relativeTo: item};
  return await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description, options);
}

// Rolls without a name are named after their Pool
export function rollTitle(data) {
  if (data.title) return data.title;
  const hasPool = ["Might", "Speed", "Intellect"].includes(data.pool);
  return game.i18n.localize(hasPool ? `CYPHERSYSTEM.${data.pool}` : "CYPHERSYSTEM.StatRoll");
}

// The icon of the button on the character sheet
export function actionIcon(data) {
  if (data.initiativeRoll) return "fas fa-swords";
  if (data.treatment) return "fas fa-kit-medical";
  if (data.defense == "block") return "fas fa-shield";
  if (data.defense == "dodge") return "fas fa-person-running";
  return "";
}

function notes(actor, data) {
  const list = [];
  if (data.reroll) list.push(data.advantage ? "CYPHERSYSTEM.RerollWithAdvantage" : "CYPHERSYSTEM.Reroll");
  if (actor.getFlag("cyphersystem", "multiRoll.active")) list.push("CYPHERSYSTEM.MultiRoll");
  return list.map((key) => game.i18n.localize(key));
}

// The highest difficulty this roll succeeds against
function difficultyBeaten(data) {
  const includeModifiers = isNewCypher() || useEffectiveDifficulty(data.baseDifficulty);
  return Math.max(0, includeModifiers ? data.difficulty + data.difficultyModifierTotal : data.difficulty);
}

// The most important numbers, each with a short text above it
function numbers(data, success, initiative) {
  if (data.skipRoll) return [{label: pointsName(data.costTotal, data.pool), value: data.costTotal, class: "main"}];

  const list = [{label: "CYPHERSYSTEM.Rolled", value: data.roll.total, class: rollColor(data)}];
  if (data.initiativeRoll) {
    list.push({label: "CYPHERSYSTEM.Initiative", value: initiative, class: "main"});
  } else {
    list.push({label: "CYPHERSYSTEM.RollBeatDifficulty", value: difficultyBeaten(data), class: "main"});
  }
  if (data.totalDamage > 0 && success !== false) {
    // A minor or major effect can be chosen instead of more than 2 points of damage
    const damage = (data.damageEffect <= 2) ? data.damageWithEffect : data.totalDamage;
    list.push({label: "CYPHERSYSTEM.DealsDamage", value: damage, class: "main damage"});
  }
  return list;
}

function rollColor(data) {
  if (data.roll.total <= data.gmiRange || data.roll.total == 1) return "intrusion";
  if (data.roll.total >= 19 && !data.impairedStatus) return "effect1920";
  if (data.roll.total >= 17 && data.totalDamage > 0) return "effect1718";
  return "";
}

// Success, special effects, and GM intrusions
function results(data, success) {
  const list = [];
  if (success !== undefined) {
    list.push({text: success ? "CYPHERSYSTEM.Success" : "CYPHERSYSTEM.Failure", class: success ? "effect1920" : "intrusion"});
  }
  const effect = (success !== false) ? specialEffect(data) : "";
  if (effect) list.push({text: effect, class: rollColor(data)});
  if (data.roll.total <= data.gmiRange) list.push({text: "CYPHERSYSTEM.GMIntrusion", class: "intrusion"});
  for (const result of list) result.text = game.i18n.localize(result.text);
  return list;
}

function specialEffect(data) {
  const isAttack = data.totalDamage > 0;
  if (isAttack && data.damageEffect == 1) return "CYPHERSYSTEM.OneDamageIncluded";
  if (isAttack && data.damageEffect == 2) return "CYPHERSYSTEM.TwoDamageIncluded";
  if (data.impairedStatus) return "";
  if (data.roll.total == 19) return isAttack ? "CYPHERSYSTEM.DamageOrMinorEffectRoll" : "CYPHERSYSTEM.MinorEffectRoll";
  if (data.roll.total == 20) return isAttack ? "CYPHERSYSTEM.DamageOrMajorEffectRoll" : "CYPHERSYSTEM.MajorEffectRoll";
  return "";
}

// Label and value of everything that isn't needed at first sight
function details(data) {
  const list = [];
  if (!data.skipRoll) {
    if (data.baseDifficulty >= 0) list.push(["CYPHERSYSTEM.BaseDifficulty", data.baseDifficulty]);
    for (const {label, value} of rollModifiers(data)) list.push([label, value]);
    if (data.advantage) list.push(["CYPHERSYSTEM.RerollWithAdvantage", signed(data.advantage)]);
    const dice = data.roll.dice[0].results.map((die) => die.result);
    if (dice.length > 1) list.push(["CYPHERSYSTEM.Dice", dice.join(", ")]);
  }
  if (data.damageEffort > 0) {
    list.push(["CYPHERSYSTEM.Damage", data.damage]);
    list.push(["CYPHERSYSTEM.EffortForDamage", signed(data.damageEffort)]);
  }
  if (data.costCalculated > 0 && !data.skipRoll) list.push(["CYPHERSYSTEM.Cost", pointsText(data.costTotal, data.pool)]);
  if (data.costCalculated > 0 && data.edge > 0) list.push(["CYPHERSYSTEM.Edge", data.edge]);
  return list.map(([label, value]) => ({label: game.i18n.localize(label), value: value}));
}

function extraButtons(actor, data, success) {
  let buttons = "";
  if (data.skipRoll) return buttons;
  if (data.defense == "block" && success !== false) buttons += blockedWoundButton(actor);
  if (data.treatment && success) buttons += treatmentButton(data.treatment);
  return buttons;
}

function signed(value) {
  return value > 0 ? `+${value}` : `−${-value}`;
}

// Explains why the task is eased or hindered
export function rollModifiers(data) {
  const situation = data.easedOrHindered == "hindered" ? -data.difficultyModifier : data.difficultyModifier;
  const list = [
    [skillName(data.skillLevel), data.skillLevel],
    ["CYPHERSYSTEM.Assets", data.assets],
    ["CYPHERSYSTEM.Effort", data.effortToEase],
    ...(data.itemModifiers ?? []).map(({label, steps}) => [label, steps]),
    ["CYPHERSYSTEM.DifficultyModifier", situation],
    ["CYPHERSYSTEM.Wounds", -data.woundHindered],
    ["CYPHERSYSTEM.Armor", -data.armorHindered],
    ["CYPHERSYSTEM.Stress", -data.stressModifier],
    ["CYPHERSYSTEM.Bonus", data.bonus]
  ];
  return list
    .filter(([label, value]) => value)
    .map(([label, value]) => ({label: game.i18n.localize(label), value: signed(value)}));
}

// For example "2 Speed points"
export function pointsText(amount, pool) {
  return amount + " " + game.i18n.localize(pointsName(amount, pool));
}
