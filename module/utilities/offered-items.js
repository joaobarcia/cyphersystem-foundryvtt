/**
 * New UI: the GM offers items in the chat, and players claim them for their characters. Each item can be claimed once.
 * The items are in flags.cyphersystem.offeredItems of the message: {uuid, claimedBy}.
 */

import {playerCharacters, toggleCharacterMenu} from "./character-menu.js";
import {messageCard} from "./chat-cards.js";
import {giveLoot} from "./loot.js";

// Items that are being given to a character right now
const pending = new Set();

export async function offerItems(items) {
  const template = "systems/cyphersystem/templates/chat/offered-items.html";
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker(),
    content: await messageCard({
      title: game.i18n.localize("CYPHERSYSTEM.Loot"),
      extraButtons: await foundry.applications.handlebars.renderTemplate(template, {items, single: items.length == 1})
    }),
    flags: {cyphersystem: {offeredItems: items.map(item => ({uuid: item.uuid, claimedBy: ""}))}}
  });
}

function claimants() {
  if (game.user.isGM) return playerCharacters();
  return game.user.character ? [game.user.character] : playerCharacters().filter(actor => actor.isOwner);
}

// With several characters, there's a menu next to the button
async function claim(button, message, index) {
  if (!game.users.activeGM) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.ClaimNeedsGM"));
  const characters = claimants();
  if (characters.length == 1) return claimFor(characters[0], message, index);
  toggleCharacterMenu(button, actor => claimFor(actor, message, index), {characters, title: game.i18n.localize("CYPHERSYSTEM.ClaimFor")});
}

async function claimFor(actor, message, index) {
  const data = {operation: "claimItem", messageId: message.id, index, actorId: actor.id, userId: game.user.id};
  if (game.users.activeGM?.isSelf) await claimItem(data);
  else game.socket.emit("system.cyphersystem", data);
}

// Only one GM gives the items to characters, so nobody can claim the same item at the same time
export async function claimItem({messageId, index, actorId, userId}) {
  if (!game.users.activeGM?.isSelf) return;
  const message = game.messages.get(messageId);
  const actor = game.actors.get(actorId);
  const user = game.users.get(userId);
  const offeredItem = message?.flags.cyphersystem?.offeredItems?.[index];
  const key = messageId + index;
  if (!offeredItem || offeredItem.claimedBy || pending.has(key) || !user || !actor?.testUserPermission(user, "OWNER")) return;

  pending.add(key);
  try {
    const item = await fromUuid(offeredItem.uuid);
    const [created] = await giveLoot(actor, [item]);
    // The other items may have been claimed in the meantime
    const offeredItems = foundry.utils.deepClone(message.flags.cyphersystem.offeredItems);
    offeredItems[index].claimedBy = actor.name;
    await message.update({"flags.cyphersystem.offeredItems": offeredItems});
    const claimed = {operation: "showClaimedItem", itemUuid: created.uuid, userId};
    if (user.isSelf) showClaimedItem(claimed);
    else game.socket.emit("system.cyphersystem", claimed);
  } finally {
    pending.delete(key);
  }
}

// Whoever claimed it sees it on the sheet, like an item that was dropped there
export async function showClaimedItem({itemUuid, userId}) {
  if (userId != game.user.id) return;
  const item = await fromUuid(itemUuid);
  item?.actor.sheet.showItem(item.id);
}

function showClaims(message, html) {
  const offeredItems = message.flags.cyphersystem?.offeredItems;
  if (!offeredItems) return;
  for (const [index, {claimedBy}] of offeredItems.entries()) {
    const place = html.querySelector(`.offered-item[data-index="${index}"] .offered-item-claim`);
    if (!place) continue;
    if (claimedBy) {
      place.textContent = game.i18n.format("CYPHERSYSTEM.ClaimedBy", {name: claimedBy});
    } else if (claimants().length) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = game.i18n.localize("CYPHERSYSTEM.Claim");
      button.addEventListener("click", () => claim(button, message, index));
      place.replaceChildren(button);
    }
  }
}

export function activateOfferedItems() {
  Hooks.on("renderChatMessageHTML", showClaims);
}
