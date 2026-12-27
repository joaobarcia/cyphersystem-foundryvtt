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
  if (item.type != "armor") return {icon: "fas fa-sack", label: "CYPHERSYSTEM.Use"};
  return item.system.active
    ? {icon: "far fa-shield", label: "CYPHERSYSTEM.Unequip"}
    : {icon: "fas fa-shield", label: "CYPHERSYSTEM.Equip"};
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
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({actor: item.actor}),
    content: await chatCardItem(item, facts)
  });

  // Cyphers can only be used once. An archived cypher can be brought back.
  if (item.type == "cypher") await item.update({"system.archived": true});
}
