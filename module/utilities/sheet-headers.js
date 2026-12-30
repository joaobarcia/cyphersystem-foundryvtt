/**
 * New UI: what the headers of actors other than characters, and of items, show.
 */

import {withArticle} from "./article.js";
import {CYPHER_KINDS, CYPHER_POWERS, cypherKind, cypherPower} from "./cypher-types.js";

const LONG_NAME = 30;

// The name and value of a field of an actor or item
function fieldOf(document) {
  return (path, extra = {}) => ({name: "system." + path, value: foundry.utils.getProperty(document.system, path), ...extra});
}

/* Actors */

export function actorHeader(actor, context) {
  const field = fieldOf(actor);

  function level(label = "Level") {
    const value = Number(actor.system.basic.level) || 0;
    return field("basic.level", {
      label: "CYPHERSYSTEM." + label,
      note: game.i18n.format("CYPHERSYSTEM.Options.TargetNumber", {number: value * 3})
    });
  }

  function pool(name, label) {
    return field(`pools.${name}.value`, {label: "CYPHERSYSTEM." + label, path: "system.pools." + name, max: field(`pools.${name}.max`)});
  }

  const combat = [
    field("combat.damageSeverity", {label: "CYPHERSYSTEM.Damage", hint: "CYPHERSYSTEM.DamageSeverityHint", choices: context.woundSeverityChoices}),
    field("combat.armor", {label: "CYPHERSYSTEM.Armor"})
  ];
  const stats = {
    npc: () => [level(), pool("health", "Health"), ...combat],
    companion: () => [level(), pool("health", "Health"), ...combat],
    community: () => [field("basic.rank", {label: "CYPHERSYSTEM.Rank"}), pool("health", "Health"), pool("infrastructure", "Infrastructure"), ...combat],
    vehicle: () => [level(), field("basic.crew", {label: "CYPHERSYSTEM.Crew"}), field("basic.weaponSystems", {label: "CYPHERSYSTEM.WeaponSystems"})],
    marker: () => [field("basic.level", {label: "CYPHERSYSTEM.Level"}), pool("quantity", "Quantity")]
  };
  const sentence = actor.type != "companion" ? [] : [
    {
      label: withArticle(game.i18n.localize("CYPHERSYSTEM.IsA"), actor.system.basic.disposition || game.i18n.localize("CYPHERSYSTEM.Disposition")),
      fields: [
        field("basic.disposition", {placeholder: "CYPHERSYSTEM.Disposition"}),
        field("basic.category", {placeholder: "CYPHERSYSTEM.Category"})
      ]
    },
    {label: "CYPHERSYSTEM.OwnedBy", fields: [field("basic.ownedBy", {placeholder: "CYPHERSYSTEM.Owner"})]}
  ];
  return {longName: actor.name.length > LONG_NAME, sentence, stats: stats[actor.type]?.() ?? []};
}

/* Items */

export function itemHeader(item, context) {
  const basic = item.system.basic ?? {};
  const field = fieldOf(item);
  const number = (path, extra) => field(path, {type: "number", ...extra});
  const text = (path, extra) => field(path, {type: "text", ...extra});
  const select = (path, choices) => field(path, {choices});
  const row = (label, ...inputs) => ({label: "CYPHERSYSTEM." + label, inputs});
  const wideRow = (label, ...inputs) => ({...row(label, ...inputs), wide: true});
  const levelRow = () => row("Level", number("basic.level"));

  const fields = {
    ability: () => [row("PointCost", text("basic.cost")), row("Pool", select("basic.pool", context.poolChoices.withAnyPoolAndXP))],
    ammo: () => [levelRow(), row("Quantity", number("basic.quantity"))],
    armor: () => [
      row("Type", select("basic.type", context.armorTypeChoices)),
      basic.type == "shield" && row("ShieldBoxes",
        number("shield.minor.max", {hint: "CYPHERSYSTEM.WoundMinor", min: "0"}),
        number("shield.moderate.max", {hint: "CYPHERSYSTEM.WoundModerate", min: "0"}),
        number("shield.major.max", {hint: "CYPHERSYSTEM.WoundMajor", min: "1"})),
      wideRow("Notes", text("basic.notes"))
    ],
    artifact: () => [row("Level", text("basic.level")), row("Depletion", text("basic.depletion"))],
    attack: () => [
      row("Type", select("basic.type", context.attackTypeChoices)),
      row("Damage", number("basic.damage")),
      row("Options.Skill", select("basic.skillRating", context.skillRatingChoices)),
      row("Modifier", select("basic.modifier", context.stepModifierChoices), number("basic.steps")),
      row("Range", text("basic.range")),
      row("Notes", text("basic.notes"))
    ],
    // Not a field of the item, so it has no name. The sheet saves it with setCypherKind.
    cypher: () => [
      row("Type", {cssClass: "cypher-kind", choices: CYPHER_KINDS, value: cypherKind(item)}),
      cypherKind(item) == "manifest" && row("Power", {name: "flags.cyphersystem.power", choices: CYPHER_POWERS, value: cypherPower(item)})
    ],
    equipment: () => [levelRow(), row("Quantity", number("basic.quantity"))],
    "lasting-damage": () => [
      row("DamagePoints", number("basic.damage")),
      row("Pool", select("basic.pool", context.poolChoices.basic)),
      row("DamageType", select("basic.type", context.lastingDamageTypeChoices))
    ],
    material: () => [levelRow(), row("Units", number("basic.quantity"))],
    oddity: () => [levelRow()],
    "power-shift": () => [row("Shifts", number("basic.shifts"))],
    recursion: () => [wideRow("Focus", text("basic.focus"))],
    skill: () => [row("Rating", select("basic.rating", context.skillRatingChoices))],
    tag: () => []
  };

  const buttons = [];
  if (["cypher", "artifact"].includes(item.type) && game.user.isGM) {
    buttons.push(basic.identified
      ? {action: "identifyItem", label: "CYPHERSYSTEM.Options.Identified", hint: "CYPHERSYSTEM.MarkUnidentified", icon: "fas fa-eye"}
      : {action: "identifyItem", label: "CYPHERSYSTEM.Options.Unidentified", hint: "CYPHERSYSTEM.MarkIdentified", icon: "fas fa-eye-slash"});
  }
  return {
    longName: item.name.length > LONG_NAME,
    type: "TYPES.Item." + item.type,
    fields: (fields[item.type]?.() ?? []).filter(Boolean),
    buttons
  };
}
