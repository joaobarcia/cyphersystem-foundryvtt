import {isNewCypher} from "./rules-edition.js";

/**
 * First and Last actions in the combat tracker (new Cypher).
 * The choice is stored on the combatant together with its round, so everyone is back in initiative order in the next round,
 * unless they locked their action.
 */

const ORDER = {"first": 0, "": 1, "last": 2};

export function useRoundActions() {
  return isNewCypher() && game.settings.get("cyphersystem", "roundActions");
}

function getChoice(combatant) {
  const choice = combatant.flags?.cyphersystem?.roundAction;
  if (!combatant.parent?.round || !useRoundActions()) return {action: "", acted: 0};
  return (choice?.round === combatant.parent.round) ? choice : {action: lockedAction(combatant), acted: 0};
}

// The action of every round without another choice, until the encounter ends
export function lockedAction(combatant) {
  return combatant.flags?.cyphersystem?.lockedAction || "";
}

export async function setLockedAction(combatant, action) {
  // The current round stays as it is
  const choice = {...getChoice(combatant), round: combatant.parent.round};
  return combatant.update({flags: {cyphersystem: {lockedAction: action, roundAction: choice}}}, {turnEvents: false});
}

// "first", "last", or "" in the current round
export function roundAction(combatant) {
  return getChoice(combatant).action;
}

// First actions, then everyone else, then Last actions. Returns 0 if the initiative decides.
export function compareRoundActions(a, b, choices = new Map()) {
  const choiceA = choices.get(a) ?? getChoice(a);
  const choiceB = choices.get(b) ?? getChoice(b);
  const difference = ORDER[choiceA.action] - ORDER[choiceB.action];
  if (difference || choiceA.action != "first") return difference;
  // Someone who joins after the first First action was taken comes after it
  return choiceA.acted - choiceB.acted;
}

// The order at the start of the next round, when only the locked actions count
export function compareNextRound(combat, a, b) {
  return ORDER[lockedAction(a)] - ORDER[lockedAction(b)] || combat._sortByInitiative(a, b);
}

/**
 * After the regular actions, everyone who took a First action can do something minor. The tracker stops there once for
 * all of them. A combatant stores this stop ("at" is the combatant with the current turn), because players can only
 * change their own combatants. The stop is after the current turn, or before it if that is a Last action.
 */
export function followUpStop(combat) {
  if (!combat.started || !useRoundActions() || skipsFollowUp()) return null;
  const current = combat.turns[combat.turn];
  const holder = current && combat.turns.find(({flags}) => {
    const stop = flags?.cyphersystem?.followUp;
    return stop && stop.round === combat.round && stop.at === current.id;
  });
  return holder ? {holder, isBefore: roundAction(current) == "last"} : null;
}

const skipsFollowUp = () => game.settings.get("cyphersystem", "skipFollowUp");

export const hasFollowUp = combatant => roundAction(combatant) == "first" && !combatant.isDefeated && !skipsFollowUp();

const canTakeTurn = (combat, combatant) => !(combat.settings.skipDefeated && combatant.isDefeated);
const nextInRound = combat => combat.turns.slice(combat.turn + 1).find(other => canTakeTurn(combat, other));

function isFollowUpNext(combat) {
  const next = nextInRound(combat);
  return roundAction(combat.turns[combat.turn]) != "last" && (!next || roundAction(next) == "last") && combat.turns.some(hasFollowUp);
}

// Who acts after the current turn, which can be several at the Follow-up actions
export function upNext(combat) {
  if (!combat.turns[combat.turn]) return [];
  const stop = followUpStop(combat);
  if (stop?.isBefore) return [combat.turns[combat.turn]];
  if (!stop && isFollowUpNext(combat)) return combat.turns.filter(hasFollowUp);
  const next = nextInRound(combat) ?? [...combat.turns].sort((a, b) => compareNextRound(combat, a, b)).find(other => canTakeTurn(combat, other));
  return next ? [next] : [];
}

// Returns true if the tracker stops at the Follow-up actions instead of going to the next turn
export async function stopAtFollowUp(combat) {
  if (!combat.started || !useRoundActions()) return false;
  const current = combat.turns[combat.turn];
  if (!current) return false;

  const stop = followUpStop(combat);
  if (stop) {
    // Now it's the turn of the Last action
    if (stop.isBefore) await stop.holder.update({"flags.cyphersystem.followUp": null}, {turnEvents: false});
    return stop.isBefore;
  }

  if (!isFollowUpNext(combat)) return false;
  await current.update({"flags.cyphersystem.followUp": {round: combat.round, at: current.id}}, {turnEvents: false});
  return true;
}

// Returns true if going back from the Follow-up actions leads to the current turn
export async function leaveFollowUp(combat) {
  const stop = followUpStop(combat);
  if (!stop) return false;
  await stop.holder.update({"flags.cyphersystem.followUp": null}, {turnEvents: false});
  return !stop.isBefore;
}

/**
 * Check what happens if a combatant chooses an action ("" for a normal action).
 * Returns the new turn and the data to store, or null if it's too late in this round.
 */
export function planRoundAction(combat, combatant, action) {
  const {turns, turn} = combat;
  if (!combat.started || turn === null || turns.indexOf(combatant) < turn) return null;

  // During the Follow-up actions, only the Last action that led to them can be undone
  const stop = followUpStop(combat);
  if (stop && !(stop.isBefore && stop.holder == combatant && action == "")) return null;

  // First actions are only possible until someone takes a normal turn
  const acted = turns.slice(0, turn);
  const tookTurn = acted.filter(other => !other.isDefeated);
  if (action == "first" && tookTurn.some(other => roundAction(other) != "first")) return null;

  const choice = {action: action, round: combat.round, acted: (action == "first") ? turn : 0};
  const choices = new Map([[combatant, choice]]);
  const newTurns = [...turns].sort((a, b) => compareRoundActions(a, b, choices) || combat._sortByInitiative(a, b));

  // The regular turn of this combatant is already over
  if (tookTurn.some(other => newTurns.indexOf(other) > newTurns.indexOf(combatant))) return null;

  // Continue with the first combatant who hasn't acted yet
  const canAct = other => !acted.includes(other) && !(combat.settings.skipDefeated && other.isDefeated);
  const next = newTurns.findIndex(canAct);
  const current = newTurns[next] ?? turns[turn];
  // The Follow-up actions come before the first Last action
  const followUp = action == "last" && combatant == turns[turn] && turns.some(hasFollowUp)
    && (current == combatant || roundAction(current) == "last") ? {round: combat.round, at: current.id} : null;
  return {choice, followUp, turn: newTurns.indexOf(current), combatant: current};
}

export async function setRoundAction(combat, combatant, action) {
  const plan = planRoundAction(combat, combatant, action);
  if (!plan) return;
  return combat.updateEmbeddedDocuments("Combatant", [
    {_id: combatant.id, flags: {cyphersystem: {roundAction: plan.choice, followUp: plan.followUp}}}
  ], {combatTurn: plan.turn, turnEvents: plan.combatant != combat.combatant});
}

// Players choose on the sheets of their characters. The sections show the choices of the others.
export function canChooseInTracker(combatant) {
  if (!combatant || combatant.actor?.type == "marker") return false;
  return game.user.isGM || (combatant.isOwner && combatant.actor?.type != "pc");
}

// Add the buttons and the sections for First and Last actions to the combat tracker
export function renderRoundActions(tracker, element) {
  // Not every part of the tracker is always rendered again
  element.querySelectorAll(".cypher-round-action, .cypher-round-section, .cypher-follow-up").forEach(added => added.remove());

  const combat = tracker.viewed;
  const list = element.querySelector(".combat-tracker");
  if (!list || !combat?.started || !useRoundActions()) return;

  // Only the combatants that this user can see
  const rows = {"first": [], "": [], "last": []};
  const followUps = [];
  for (const row of list.querySelectorAll(".combatant[data-combatant-id]")) {
    const combatant = combat.combatants.get(row.dataset.combatantId);
    if (!combatant) continue;
    rows[roundAction(combatant)].push(row);
    if (hasFollowUp(combatant)) followUps.push({combatant, name: combatant.name, img: row.querySelector("img.token-image")?.src});
    if (!canChooseInTracker(combatant)) continue;
    const buttons = ["first", "last"].map(action => actionButton(combat, combatant, action)).filter(button => button);
    row.querySelector(".combatant-controls")?.prepend(...buttons);
  }

  // Empty sections are faded
  const localize = key => game.i18n.localize(`CYPHERSYSTEM.${key}`);
  const end = rows.last[0] ?? null;
  list.prepend(section("first", localize("FirstActions"), rows.first.length > 0));
  list.insertBefore(section("normal", localize("Actions"), rows[""].length > 0), rows[""][0] ?? end);
  const isStop = followUps.length > 0 && !!followUpStop(combat);
  if (followUps.length > 0) {
    list.insertBefore(section("follow-up", localize("FollowUpActions"), true), end);
    list.insertBefore(followUpRow(followUps, isStop), end);
  }
  list.querySelector(`.combatant[data-combatant-id="${combat.combatant?.id}"]`)?.classList.toggle("active", !isStop);
  list.insertBefore(section("last", localize("LastActions"), rows.last.length > 0), end);
}

function section(type, label, active) {
  const row = document.createElement("li");
  row.className = `cypher-round-section ${type}`;
  row.classList.toggle("empty", !active);
  row.textContent = label;
  return row;
}

function followUpRow(followUps, active) {
  const row = document.createElement("li");
  row.className = "cypher-follow-up";
  row.classList.toggle("active", active);
  row.append(...followUps.map(({combatant, name, img}) => {
    const person = document.createElement("span");
    person.dataset.combatantId = combatant.id;
    // With these, clicks and double clicks do the same as on the rows of Foundry
    person.dataset.action = "activateCombatant";
    person.classList.toggle("hover", !!combatant.token?.object?.hover);
    if (img) {
      const portrait = document.createElement("img");
      portrait.src = img;
      portrait.alt = "";
      person.append(portrait);
    }
    person.append(name);
    return person;
  }));
  row.dataset.tooltipHtml = actionTooltip("followUp");
  row.dataset.tooltipClass = "round-tooltip";
  return row;
}

// When it happens, and the examples in the rules. The note says why it isn't possible.
export function actionTooltip(action, note = "") {
  const key = `CYPHERSYSTEM.${action.charAt(0).toUpperCase() + action.slice(1)}Action`;
  const localize = suffix => game.i18n.localize(key + suffix);
  const examples = !game.i18n.has(key + "Examples") ? "" : localize("Examples").split("\n").map(example => `<li>${example}</li>`).join("");
  return `<b>${localize("").capitalize()}</b><div>${localize("When")}</div>${examples && `<ul>${examples}</ul>`}${note && `<p>${note}</p>`}`;
}

// Only show choices that are still possible, and the current choice
function actionButton(combat, combatant, action) {
  const active = roundAction(combatant) == action;
  const possible = combatant.isOwner && planRoundAction(combat, combatant, (active) ? "" : action);
  if (!active && !possible) return null;

  const button = document.createElement("button");
  button.type = "button";
  button.className = `inline-control combatant-control icon fa-solid ${(action == "first") ? "fa-angles-up" : "fa-angles-down"} cypher-round-action`;
  button.classList.toggle("active", active);
  button.dataset.roundAction = action;
  button.ariaLabel = game.i18n.localize(`CYPHERSYSTEM.${action.capitalize()}Action`).capitalize();
  button.dataset.tooltipHtml = actionTooltip(action);
  button.dataset.tooltipClass = "round-tooltip";
  button.disabled = !possible;
  button.addEventListener("dblclick", event => event.stopPropagation());
  button.addEventListener("click", event => {
    event.stopPropagation();
    setRoundAction(combat, combatant, (active) ? "" : action);
  });
  return button;
}
