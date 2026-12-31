/**
 * New UI: use an item with a click on its row on the character sheet.
 */

import {chatCardItem} from "./chat-cards.js";

const CONSUMABLES = ["ammo", "equipment", "material"];

export function canUse(item) {
  if (item.system.archived) return false;
  return item.type != "armor" || item.actor?.type == "pc";
}

// The icon and the text that appear when the mouse is over the row
export function useHint(item) {
  if (item.type != "armor") {
    const scienceFiction = game.settings.get("cyphersystem", "interfaceStyle") == "scienceFiction";
    return {icon: scienceFiction ? "fas fa-cube" : "fas fa-sack", label: "CYPHERSYSTEM.Use"};
  }
  return item.system.active
    ? {icon: "far fa-shield", label: "CYPHERSYSTEM.Unequip"}
    : {icon: "fas fa-shield", label: "CYPHERSYSTEM.Equip"};
}

// Rolls whether an artifact is depleted, for texts such as "1 in d20" or "1-3 in [[/r d100]]". Other texts, such as "—", need no roll.
async function rollDepletion(item) {
  const text = String(item.system.basic.depletion ?? "");
  const match = text.match(/^\s*(?:\d+\s*[-–—]\s*)?(\d+)\s+in\s+(?:\[\[\/r(?:oll)?\s+)?(\d*d(?:[1-9]\d*|%))/i);
  if (!match) return null;
  const roll = await new Roll(match[2]).evaluate();
  return {roll, depleted: roll.total <= Number(match[1])};
}

// Attacks have crossed swords, or crosshairs when they are only used at a distance
export function rollHint(item) {
  if (item?.type != "attack") return {icon: "row-die", label: "CYPHERSYSTEM.Roll"};
  const range = item.system.basic.range ?? "";
  const ranged = /short|long|distance/i.test(range) && !/melee|thrown|immediate/i.test(range);
  return {icon: ranged ? "fas fa-crosshairs" : "fas fa-swords", label: "CYPHERSYSTEM.Attack"};
}

export async function useItem(item) {
  if (item.type == "armor") return item.update({"system.active": !item.system.active});
  if (item.system.basic.identified === false) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.WarnUseUnidentified"));

  const facts = [game.i18n.localize("CYPHERSYSTEM.Used")];
  if (CONSUMABLES.includes(item.type)) {
    const quantity = item.system.basic.quantity;
    if (quantity < 1) return ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.WarnNothingLeft", {name: item.name}));
    await item.update({"system.basic.quantity": quantity - 1});
    facts.push(game.i18n.format("CYPHERSYSTEM.AmountLeft", {amount: quantity - 1}));
  }
  const depletion = (item.type == "artifact") ? await rollDepletion(item) : null;
  if (depletion) {
    facts.push(game.i18n.format("CYPHERSYSTEM.DepletionRoll", {result: depletion.roll.total}));
    if (depletion.depleted) facts.push(game.i18n.localize("CYPHERSYSTEM.depleted"));
  }
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({actor: item.actor}),
    content: await chatCardItem(item, facts),
    rolls: depletion ? [depletion.roll] : [],
    sound: depletion ? CONFIG.sounds.dice : null
  });

  // Cyphers can only be used once. Archived cyphers and artifacts can be brought back.
  if (item.type == "cypher" || depletion?.depleted) await item.update({"system.archived": true});
}
