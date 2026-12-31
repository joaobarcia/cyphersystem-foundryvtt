/**
 * New UI: players give items to the characters of others, with the menu of an item or by dropping it on a sheet.
 * Players can't change characters that they don't own, so the active GM moves the item.
 */

import {closeCharacterMenu, cyphersOfLimit, playerCharacters, toggleCharacterMenu} from "./character-menu.js";
import {messageCard} from "./chat-cards.js";
import {showLists} from "./loot.js";
import {isNewUI} from "./ui-style.js";

const {DialogV2} = foundry.applications.api;

// Not skills or abilities, for example
const TYPES = ["ammo", "armor", "artifact", "attack", "cypher", "equipment", "material", "oddity"];

// Items that are being given right now
const pending = new Set();

function recipients(item) {
  return playerCharacters().filter(actor => actor != item.actor);
}

export function canReceiveItems(actor) {
  return isNewUI() && actor.type == "pc" && actor.hasPlayerOwner;
}

// Items without a quantity count as one, and those that are used up can't be given
export function canGive(item) {
  if (!isNewUI() || !item?.actor?.isOwner || !TYPES.includes(item.type)) return false;
  return (item.system.basic.quantity ?? 1) > 0;
}

export function chooseRecipient(row, item) {
  // It may still be open from before
  closeCharacterMenu();
  toggleCharacterMenu(row, actor => giveItem(item, actor), {
    characters: recipients(item),
    title: game.i18n.format("CYPHERSYSTEM.GiveItemTo", {name: item.name}),
    getNote: (item.type == "cypher") ? cyphersOfLimit : null
  });
}

export async function giveItem(item, actor) {
  if (!game.users.activeGM) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.GiveNeedsGM"));
  const available = item.system.basic.quantity ?? 1;
  const quantity = (available > 1) ? await askQuantity(item, actor, available) : 1;
  if (!quantity) return;
  const data = {operation: "moveItem", itemUuid: item.uuid, actorUuid: actor.uuid, quantity, userId: game.user.id};
  if (game.users.activeGM.isSelf) await moveItem(data);
  else game.socket.emit("system.cyphersystem", data);
}

function askQuantity(item, actor, available) {
  const label = game.i18n.localize("CYPHERSYSTEM.Quantity");
  return DialogV2.wait({
    classes: ["cypher-dialog"],
    window: {title: game.i18n.format("CYPHERSYSTEM.GiveItemToName", {item: item.name, name: actor.name})},
    content: `<div class="form-group"><label for="give-quantity" style="white-space: nowrap">${label} (${game.i18n.localize("CYPHERSYSTEM.Of")} ${available})</label>
      <input type="number" id="give-quantity" name="quantity" value="1" min="1" max="${available}" step="1" required autofocus></div>`,
    buttons: [
      {
        action: "give", label: game.i18n.localize("CYPHERSYSTEM.Give"), default: true,
        callback: (event, button) => Math.clamp(Math.trunc(button.form.elements.quantity.valueAsNumber) || 1, 1, available)
      },
      {action: "all", label: game.i18n.localize("CYPHERSYSTEM.GiveAll"), callback: () => available}
    ],
    rejectClose: false
  });
}

// Only one GM moves the items, so that nobody can give the same item twice
export async function moveItem({itemUuid, actorUuid, quantity, userId}) {
  if (!game.users.activeGM?.isSelf || pending.has(itemUuid)) return;
  pending.add(itemUuid);
  try {
    const [item, actor, user] = [await fromUuid(itemUuid), await fromUuid(actorUuid), game.users.get(userId)];
    const giver = item?.actor;
    if (!actor || actor == giver || !user || !giver?.testUserPermission(user, "OWNER")) return;
    if (!canGive(item) || !canReceiveItems(actor)) return;
    const available = item.system.basic.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > available) return;

    const received = await addTo(actor, item, quantity);
    if (quantity < available) await item.update({"system.basic.quantity": available - quantity});
    else await item.delete();

    const name = (quantity > 1) ? `${quantity} × ${item.name}` : item.name;
    const text = game.i18n.format("CYPHERSYSTEM.GaveItem", {giver: giver.name, item: name, name: actor.name});
    await informGMs(text);
    const given = {operation: "showGivenItem", itemUuid: received.uuid, userId, text};
    showGivenItem(given);
    game.socket.emit("system.cyphersystem", given);
  } finally {
    pending.delete(itemUuid);
  }
}

async function addTo(actor, item, quantity) {
  const hasQuantity = item.system.basic.quantity != null;
  const same = hasQuantity && actor.items.find(other => other.type == item.type && other.name == item.name
    && !other.system.archived && other.system.basic.quantity != null);
  if (same) {
    await same.update({"system.basic.quantity": same.system.basic.quantity + quantity});
    await showLists(actor, [item]);
    return same;
  }

  const data = game.items.fromCompendium(item);
  data.system.archived = false;
  data.system.favorite = false;
  if (hasQuantity) data.system.basic.quantity = quantity;
  // Categories, tags, and the form of teens are those of the giver
  const general = data.system.settings?.general;
  if (general?.sorting) general.sorting = "Equipment";
  if (general?.unmaskedForm) general.unmaskedForm = "Mask";
  if (data.flags?.cyphersystem) {
    delete data.flags.cyphersystem.tags;
    delete data.flags.cyphersystem.recursions;
  }
  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  await showLists(actor, [item]);
  return created;
}

async function informGMs(text) {
  await ChatMessage.create({
    whisper: ChatMessage.getWhisperRecipients("GM").map(user => user.id),
    content: await messageCard({title: game.i18n.localize("CYPHERSYSTEM.ItemGivenTitle"), texts: [text]})
  });
}

// The players of both characters get a notification. If it was dropped on a sheet, that sheet also shows the item.
export async function showGivenItem({itemUuid, userId, text}) {
  const item = await fromUuid(itemUuid);
  if (!item) return;
  const isGiver = userId == game.user.id;
  if (!game.user.isGM && (isGiver || item.isOwner)) ui.notifications.info(foundry.utils.escapeHTML(text));
  if (isGiver && item.actor.sheet.rendered) item.actor.sheet.showItem(item.id);
}
