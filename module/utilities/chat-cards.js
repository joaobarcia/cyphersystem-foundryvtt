import {classicAskForIntrusion, classicIntrusionAccepted, classicIntrusionRefused, classicItem, classicMarkItemIdentified, classicRegainPoints} from "./classic-chat.js";
import {isNewCypher, pointsName} from "./rules-edition.js";
import {standardName} from "./cypher-style.js";
import {isNewUI} from "./ui-style.js";

export function chatCardMarkItemIdentified(actor, item) {
  return messageCard({
    classic: classicMarkItemIdentified(actor, item),
    icon: "fas fa-question",
    title: game.i18n.localize("CYPHERSYSTEM.MarkIdentified"),
    texts: [game.i18n.format("CYPHERSYSTEM.PCAskingForIdentification", {actor: actor.name})],
    extraButtons: `<div class='chat-card-buttons'><a class='confirm' data-item='${item._id}' data-actor='${actor.id}'><i class="fa-item fas fa-check"></i> ${game.i18n.localize("CYPHERSYSTEM.Confirm")}</a></div>`
  });
}

export function chatCardProposeIntrusion(selectOptions) {
  let content = `<div align="center"><label style='display: inline-block; text-align: right'><b>${game.i18n.localize("CYPHERSYSTEM.ProposeIntrusionTo")}: </b></label>
  <select name='selectPC' id='selectPC' style='width: auto; margin-left: 5px; margin-bottom: 5px; text-align-last: center'>`+ selectOptions + `</select></div>`;

  return content;
}

export function chatCardAskForIntrusion(actor, actorId) {
  let refuseButton = (actor.system.basic.xp > 0 && !isNewCypher()) ? `<a class='refuse-intrusion' data-actor='${actorId}'><i class="fa-item fas fa-times"></i> ${game.i18n.localize("CYPHERSYSTEM.Refuse")}</a>` : "";

  return messageCard({
    classic: classicAskForIntrusion(actor, actorId),
    title: game.i18n.localize("CYPHERSYSTEM.GMIntrusionTitle"),
    texts: [game.i18n.format("CYPHERSYSTEM.ProposingIntrusion", {actor: actor.name})],
    extraButtons: `<div class='chat-card-buttons' data-actor='${actorId}'><a class='accept-intrusion' data-actor='${actorId}'><i class="fa-item fas fa-check"></i> ${game.i18n.localize("CYPHERSYSTEM.Accept")}</a>${refuseButton}</div>`
  });
}

export function chatCardIntrusionAccepted(actor, selectedActorId) {
  let selectedActor = game.actors.get(selectedActorId);
  let text = (selectedActorId) ? game.i18n.format("CYPHERSYSTEM.IntrusionAcceptedAndGaveXP", {actor: actor.name, selectedActor: selectedActor.name}) : game.i18n.format("CYPHERSYSTEM.IntrusionAccepted", {actor: actor.name});

  return messageCard({
    classic: classicIntrusionAccepted(actor, selectedActorId),
    title: game.i18n.localize("CYPHERSYSTEM.GMIntrusionTitle"),
    texts: [text]
  });
}

export function chatCardIntrusionRefused(actor) {
  return messageCard({
    classic: classicIntrusionRefused(actor),
    title: game.i18n.localize("CYPHERSYSTEM.GMIntrusionTitle"),
    texts: [game.i18n.format("CYPHERSYSTEM.IntrusionRefused", {actor: actor.name})]
  });
}

export function chatCardWelcomeMessage() {
  let content = "<p style='margin:5px 0 0 0; text-align:center'><b>" + game.i18n.localize("CYPHERSYSTEM.WelcomeMessage") + "</b></p><p style='margin:5px 0 0 0; text-align:center'><a href='https://github.com/mrkwnzl/cyphersystem-foundryvtt/wiki/Getting-Started'>" + game.i18n.localize("CYPHERSYSTEM.GettingStarted") + "</a> | <a href='https://github.com/mrkwnzl/cyphersystem-foundryvtt/wiki'>" + game.i18n.localize("CYPHERSYSTEM.UserManual") + "</a> | <a href='https://github.com/mrkwnzl/cyphersystem-foundryvtt/blob/main/CHANGELOG.md'>Changelog</a></p><p style='margin:5px 0 0 0; text-align:center'><a href='https://discord.gg/C5zGgtyhwa'>" + game.i18n.localize("CYPHERSYSTEM.JoinDiscord") + "</a></p>";

  return content;
}

export function chatCardRegainPoints(actor, cost, pool, teen) {
  return messageCard({
    classic: classicRegainPoints(actor, cost, pool, teen),
    icon: "fas fa-coins",
    title: game.i18n.localize("CYPHERSYSTEM.PointsRegained"),
    note: (teen) ? actor.system.teen.basic.name : "",
    numbers: [{label: pointsName(cost, pool.capitalize()), value: cost, class: "main"}]
  });
}

// The standard name of a cypher, if the item style shows another. It's at the end of the description.
function standardNameNote(item) {
  const name = (item.type == "cypher") && standardName(item);
  if (!name) return "";
  return `<p class="chat-standard-name">${foundry.utils.escapeHTML(game.i18n.format("CYPHERSYSTEM.StandardNameNote", {name}))}</p>`;
}

// Name, type, most important values, and description of an item
// The additional facts are shown before those of the item
export function chatCardItem(item, additionalFacts = []) {
  const basic = item.system.basic;
  const localize = (key) => game.i18n.localize("CYPHERSYSTEM." + key);
  const facts = [...additionalFacts, game.i18n.localize("TYPES.Item." + item.type)];

  if (item.type == "skill") {
    facts.push(basic.rating);
  } else if (item.type == "power-shift") {
    facts.push(basic.shifts + " " + localize("Shifts"));
  } else if (item.type == "ability") {
    if (basic.cost && basic.cost != 0) facts.push(`${basic.cost} ${basic.pool} ${localize(basic.cost == 1 ? "point" : "points")}`);
  } else if (item.type == "attack") {
    facts.push(basic.type, `${basic.damage} ${localize(basic.damage == 1 ? "PointOfDamage" : "PointsOfDamage")}`, basic.range, basic.notes);
  } else if (item.type == "armor") {
    facts.push(basic.type, basic.notes);
  } else if (item.type == "lasting-damage") {
    facts.push(basic.pool);
    if (basic.type == "Permanent") facts.push(localize("permanent"));
  } else if (basic.level && !(item.type == "cypher" && isNewCypher())) {
    facts.push(localize("level") + " " + basic.level);
  }

  return messageCard({
    classic: classicItem(item),
    title: item.name,
    note: facts.filter(Boolean).join(", "),
    image: item.img,
    description: item.system.description + standardNameNote(item)
  });
}

/**
 * Chat message in the style of rolls. All parts except the title are optional:
 * icon, note, image, description (HTML), numbers ({label, value, class}), results ({text, class}), texts,
 * details ({label, value}), and extraButtons (HTML).
 * With reroll, there is a button with this class to roll the dice again.
 * classic is the whole message (HTML) of the Classic UI.
 */
export async function messageCard(context) {
  if (!isNewUI()) return context.classic;
  return foundry.applications.handlebars.renderTemplate("systems/cyphersystem/templates/chat/card.html", {
    showDetails: game.settings.get("cyphersystem", "showRollDetails"),
    user: game.user.id,
    ...context
  });
}

// The icon of the first die, as in the dice tray
export function diceIcon(roll) {
  const faces = roll.dice[0]?.faces;
  if (faces == 100) return "fa-light fa-percent";
  if (faces == 20) return "cypher-die";
  return [4, 6, 8, 10, 12].includes(faces) ? `fa-light fa-dice-d${faces}` : "";
}

// Formula and results of the dice
export function diceDetails(roll, dice) {
  const results = roll.dice.flatMap((die) => die.results.map((result) => result.result));
  return [{label: dice, value: results.join(", ")}];
}
