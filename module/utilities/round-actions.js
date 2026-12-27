import {isNewCypher} from "./rules-edition.js";

/**
 * First and Last actions in the combat tracker (new Cypher).
 * The choice is stored on the combatant together with its round, so everyone is back in initiative order in the next round.
 */

const ORDER = {"first": 0, "": 1, "last": 2};

export function useRoundActions() {
  return isNewCypher() && game.settings.get("cyphersystem", "roundActions");
}

function getChoice(combatant) {
  const choice = combatant.flags?.cyphersystem?.roundAction;
  return (choice && choice.round === combatant.parent?.round && useRoundActions()) ? choice : {action: "", acted: 0};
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

/**
 * Check what happens if a combatant chooses an action ("" for a normal action).
 * Returns the new turn and the data to store, or null if it's too late in this round.
 */
export function planRoundAction(combat, combatant, action) {
  const {turns, turn} = combat;
  if (!combat.started || turn === null || turns.indexOf(combatant) < turn) return null;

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
  return {choice, turn: (next >= 0) ? next : newTurns.indexOf(turns[turn]), combatant: newTurns[next] ?? turns[turn]};
}

export async function setRoundAction(combat, combatant, action) {
  const plan = planRoundAction(combat, combatant, action);
  if (!plan) return;
  return combat.updateEmbeddedDocuments("Combatant", [
    {_id: combatant.id, flags: {cyphersystem: {roundAction: plan.choice}}}
  ], {combatTurn: plan.turn, turnEvents: plan.combatant != combat.combatant});
}

// Add the buttons and the sections for First and Last actions to the combat tracker
export function renderRoundActions(tracker, element) {
  // Not every part of the tracker is always rendered again
  element.querySelectorAll(".cypher-round-action, .cypher-round-section").forEach(added => added.remove());

  const combat = tracker.viewed;
  const list = element.querySelector(".combat-tracker");
  if (!list || !combat?.started || !useRoundActions()) return;

  // Only the combatants that this user can see
  const rows = {"first": [], "": [], "last": []};
  for (const row of list.querySelectorAll(".combatant[data-combatant-id]")) {
    const combatant = combat.combatants.get(row.dataset.combatantId);
    if (!combatant) continue;
    rows[roundAction(combatant)].push(row);
    if (combatant.actor?.type == "marker") continue;
    const buttons = ["first", "last"].map(action => actionButton(combat, combatant, action)).filter(button => button);
    row.querySelector(".combatant-controls")?.prepend(...buttons);
  }

  // Empty sections are faded
  const localize = key => game.i18n.localize(`CYPHERSYSTEM.${key}`);
  const end = rows.last[0] ?? null;
  list.prepend(section("first", localize("FirstActions"), rows.first.length > 0));
  if (rows.first.length > 0) list.insertBefore(section("normal", localize("Actions"), true), rows[""][0] ?? end);
  list.insertBefore(section("last", localize("LastActions"), rows.last.length > 0), end);
}

function section(type, label, active) {
  const row = document.createElement("li");
  row.className = `cypher-round-section ${type}`;
  row.classList.toggle("empty", !active);
  row.textContent = label;
  return row;
}

// Only show choices that are still possible, and the current choice to everyone
function actionButton(combat, combatant, action) {
  const active = roundAction(combatant) == action;
  const possible = combatant.isOwner && planRoundAction(combat, combatant, (active) ? "" : action);
  if (!active && !possible) return null;

  const button = document.createElement("button");
  button.type = "button";
  button.className = `inline-control combatant-control icon fa-solid ${(action == "first") ? "fa-angles-up" : "fa-angles-down"} cypher-round-action`;
  button.classList.toggle("active", active);
  button.dataset.roundAction = action;
  button.dataset.tooltip = "";
  button.ariaLabel = game.i18n.localize(`CYPHERSYSTEM.${action.capitalize()}Action`).capitalize();
  button.disabled = !possible;
  button.addEventListener("dblclick", event => event.stopPropagation());
  button.addEventListener("click", event => {
    event.stopPropagation();
    setRoundAction(combat, combatant, (active) ? "" : action);
  });
  return button;
}
