import {
  actionTooltip, followUpStop, hasFollowUp, lockedAction, planRoundAction, roundAction, setLockedAction, setRoundAction, upNext, useRoundActions
} from "./round-actions.js";

/**
 * The bar between the Pools and the tabs of PCs during an encounter (new Cypher).
 * It shows the round and whose turn it is, and players choose First and Last actions there.
 */

const ACTIONS = {first: "First", "": "Action", last: "Last"};
const localize = (key, data) => game.i18n.format(`CYPHERSYSTEM.RoundBar.${key}`, data);

export function activateRoundBars() {
  // Several of them follow each other when a turn ends
  const update = foundry.utils.debounce(updateRoundBars, 20);
  for (const name of ["Combat", "Combatant"]) {
    for (const event of ["create", "update", "delete"]) Hooks.on(event + name, update);
  }
  Hooks.on("canvasReady", update);  // encounters can belong to a scene
}

export function updateRoundBars() {
  for (const app of foundry.applications.instances.values()) {
    if (app.document?.documentName == "Actor" && app.document.type == "pc" && app.rendered) renderRoundBar(app);
  }
}

export function renderRoundBar(sheet) {
  sheet.element.querySelector(".cypher-round-bar")?.remove();
  const tabs = sheet.element.querySelector("nav.sheet-tabs");
  if (!tabs || sheet.document.limited || !useRoundActions()) return;

  const combat = game.combats.find(combat => combat.started && combat.isActive && combat.getCombatantsByActor(sheet.document).length);
  if (!combat) return;
  const combatant = combat.getCombatantsByActor(sheet.document)[0];

  const {text, isOwn} = describeTurn(combat, combatant);
  const bar = document.createElement("div");
  bar.className = "cypher-round-bar";
  bar.classList.toggle("active", isOwn);
  const round = document.createElement("b");
  round.className = "cypher-round-bar-badge";
  round.textContent = localize("Combat", {round: combat.round});
  const turn = document.createElement("span");
  turn.className = "cypher-round-bar-turn";
  turn.textContent = text;
  const choices = document.createElement("div");
  choices.className = "cypher-round-bar-actions";
  choices.append(...Object.keys(ACTIONS).map(action => choiceButton(combat, combatant, action)), lockButton(combatant));
  bar.append(round, turn, choices);
  if (!isOwn && upNext(combat).includes(combatant)) {
    bar.classList.add("next");
    const next = document.createElement("b");
    next.textContent = localize("YouAreNext");
    turn.after(next);
  }
  tabs.before(bar);
}

function describeTurn(combat, combatant) {
  // Players don't learn about hidden combatants
  const followUps = followUpStop(combat) ? combat.turns.filter(other => hasFollowUp(other) && other.visible) : [];
  if (followUps.length) {
    const isOwn = followUps.includes(combatant);
    return {isOwn, text: isOwn ? localize(game.user.isGM ? "FollowUp" : "YourFollowUp") : game.i18n.localize("CYPHERSYSTEM.FollowUpActions")};
  }
  const current = combat.combatant;
  if (!current?.visible) return {isOwn: false, text: ""};
  const isOwn = current == combatant;
  return {isOwn, text: isOwn && !game.user.isGM ? localize("YourTurn") : localize("Turn", {name: current.name})};
}

function choiceButton(combat, combatant, action) {
  const isChosen = roundAction(combatant) == action;
  const canChoose = combatant.isOwner && !isChosen && !!planRoundAction(combat, combatant, action);
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.roundAction = action || "normal";
  button.textContent = localize(ACTIONS[action]);
  button.ariaPressed = String(isChosen);
  // Really disabled buttons don't have tooltips
  button.ariaDisabled = String(!canChoose && !isChosen);
  button.dataset.tooltipHtml = actionTooltip(action || "normal", tooLate(combat, combatant, action, isChosen || canChoose));
  button.dataset.tooltipClass = "round-tooltip";
  button.addEventListener("click", () => {
    if (canChoose) setRoundAction(combat, combatant, action);
  });
  return button;
}

// Keeps a First or Last action for the next rounds
function lockButton(combatant) {
  const locked = lockedAction(combatant);
  const action = locked || roundAction(combatant);
  const canChange = combatant.isOwner && !!action;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cypher-round-bar-lock";
  const icon = document.createElement("i");
  icon.className = `fa-solid ${locked ? "fa-lock" : "fa-lock-open"}`;
  button.append(icon);
  button.ariaLabel = localize("Lock");
  button.ariaPressed = String(!!locked);
  button.ariaDisabled = String(!canChange);
  const name = action && game.i18n.localize(`CYPHERSYSTEM.${action.capitalize()}Action`).capitalize();
  button.dataset.tooltipText = localize(locked ? "Locked" : action ? "CanLock" : "NothingToLock", {action: name});
  button.addEventListener("click", () => {
    if (canChange) setLockedAction(combatant, locked ? "" : action);
  });
  return button;
}

function tooLate(combat, combatant, action, isPossible) {
  if (isPossible || !combatant.isOwner) return "";
  if (combat.turns.indexOf(combatant) < combat.turn) return localize("AlreadyActed");
  return localize(action == "first" ? "TooLateForFirst" : "TooLate");
}
