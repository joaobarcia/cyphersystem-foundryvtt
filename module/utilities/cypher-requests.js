/**
 * The random cyphers of a new character. Players draw them once, and ask the GM in the chat for another one.
 * They are in flags.cyphersystem.startingCyphers of the character, as a list of uuids.
 * A request is in flags.cyphersystem.cypherRequest of its message: {actorUuid, cypherUuid, answer}. Open ones have no answer.
 */

import {messageCard} from "./chat-cards.js";
import {htmlEscape} from "./html-escape.js";
import {startingCyphers} from "./loot.js";

// Requests that are being answered right now
const pending = new Set();

export function savedCyphers(actor) {
  return actor.getFlag("cyphersystem", "startingCyphers") ?? [];
}

// Without fitting cyphers, nothing changes and the result is empty
export async function drawCyphers(actor, amount) {
  const cyphers = await startingCyphers(amount, savedCyphers(actor));
  if (cyphers.length) await actor.setFlag("cyphersystem", "startingCyphers", [...savedCyphers(actor), ...cyphers.map(({uuid}) => uuid)]);
  return cyphers;
}

export async function redrawCypher(actor, cypherUuid) {
  const cyphers = await startingCyphers(1, savedCyphers(actor));
  if (cyphers.length) {
    await actor.setFlag("cyphersystem", "startingCyphers", savedCyphers(actor).map(uuid => uuid == cypherUuid ? cyphers[0].uuid : uuid));
  }
  return cyphers;
}

export function isRequested(actor, cypherUuid) {
  return game.messages.some(message => {
    const request = message.flags.cyphersystem?.cypherRequest;
    return request && !request.answer && request.actorUuid == actor.uuid && request.cypherUuid == cypherUuid;
  });
}

export async function requestCypher(actor, cypher) {
  if (isRequested(actor, cypher.uuid)) return;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({actor}),
    whisper: ChatMessage.getWhisperRecipients("GM").map(user => user.id),
    content: await messageCard({
      title: game.i18n.localize("CYPHERSYSTEM.CypherRequest.Title"),
      texts: [game.i18n.format("CYPHERSYSTEM.CypherRequest.Text", {name: actor.name, cypher: cypher.name})],
      extraButtons: '<div class="chat-card-buttons cypher-request"></div>'
    }),
    flags: {cyphersystem: {cypherRequest: {actorUuid: actor.uuid, cypherUuid: cypher.uuid, answer: ""}}}
  });
}

async function answer(message, isAllowed) {
  const {actorUuid, cypherUuid, answer} = message.flags.cyphersystem.cypherRequest;
  if (!game.user.isGM || answer || pending.has(message.id)) return;
  pending.add(message.id);
  try {
    const actor = await fromUuid(actorUuid);
    let text = game.i18n.localize("CYPHERSYSTEM.CypherRequest.Declined");
    // The character may be finished, or the cypher was already replaced
    if (!actor || !savedCyphers(actor).includes(cypherUuid)) {
      text = game.i18n.localize("CYPHERSYSTEM.CypherRequest.Outdated");
    } else if (isAllowed) {
      const [cypher] = await redrawCypher(actor, cypherUuid);
      if (!cypher) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoMoreLoot"));
      text = game.i18n.format("CYPHERSYSTEM.CypherRequest.Allowed", {cypher: cypher.name});
    }
    await message.update({"flags.cyphersystem.cypherRequest.answer": text});
  } finally {
    pending.delete(message.id);
  }
}

function showRequest(message, html) {
  const request = message.flags.cyphersystem?.cypherRequest;
  const place = html.querySelector(".cypher-request");
  if (!request || !place) return;
  if (request.answer || !game.user.isGM) {
    const text = request.answer || game.i18n.localize("CYPHERSYSTEM.CypherRequest.Waiting");
    place.outerHTML = `<div class="roll-card-text cypher-request-answer">${htmlEscape(text)}</div>`;
    return;
  }
  for (const [isAllowed, icon, key] of [[true, "check", "Allow"], [false, "times", "Decline"]]) {
    const button = document.createElement("a");
    button.role = "button";
    button.innerHTML = `<i class="fas fa-${icon}"></i> ${game.i18n.localize("CYPHERSYSTEM.CypherRequest." + key)}`;
    button.addEventListener("click", () => answer(message, isAllowed));
    place.append(button);
  }
}

export function activateCypherRequests() {
  Hooks.on("renderChatMessageHTML", showRequest);
}
