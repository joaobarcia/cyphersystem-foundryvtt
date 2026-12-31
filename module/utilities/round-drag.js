import {canChooseInTracker, planRoundAction, roundAction, setRoundAction, useRoundActions} from "./round-actions.js";

/**
 * Drag combatants between the sections for First actions, Actions, and Last actions in the combat tracker.
 * It does the same as the buttons, so it's only possible where they are.
 */

const ACTIONS = {"first": "first", "normal": "", "last": "last"};
const DATA_TYPE = "application/x-cypher-combatant";

const trackers = new WeakSet();
let dragged = null;

export function activateRoundDrag(tracker, element) {
  // The element stays when the tracker is rendered again
  if (trackers.has(element)) return;
  trackers.add(element);

  // Only when the mouse is pressed, so that text in the field for the initiative can still be selected
  element.addEventListener("pointerdown", ({target}) => {
    const row = target.closest(".combatant[data-combatant-id]");
    if (row) row.draggable = !target.closest("input") && canMove(tracker.viewed, tracker.viewed?.combatants.get(row.dataset.combatantId));
  });

  element.addEventListener("dragstart", event => {
    const row = event.target.closest?.(".combatant[draggable=true]");
    if (!row) return;
    const combat = tracker.viewed;
    const combatant = combat.combatants.get(row.dataset.combatantId);
    event.dataTransfer.setData(DATA_TYPE, combatant.id);
    event.dataTransfer.effectAllowed = "move";
    dragged = {combat, combatant, element};
    row.classList.add("cypher-dragged");
    for (const [section, action] of Object.entries(ACTIONS)) {
      sectionTitle(element, section)?.classList.toggle("possible", action != roundAction(combatant) && !!planRoundAction(combat, combatant, action));
    }
  });

  element.addEventListener("dragover", event => {
    if (dragged?.element != element) return;
    const section = targetSection(element, event.clientY);
    markTarget(element, section);
    if (section) event.preventDefault();
  });

  element.addEventListener("dragleave", event => {
    if (!element.contains(event.relatedTarget)) markTarget(element, null);
  });

  element.addEventListener("drop", event => {
    if (dragged?.element != element) return;
    const section = targetSection(element, event.clientY);
    if (!section) return;
    event.preventDefault();
    const {combat, combatant} = dragged;
    setRoundAction(combat, combatant, ACTIONS[section]);
  });

  element.addEventListener("dragend", () => {
    dragged = null;
    markTarget(element, null);
    for (const row of element.querySelectorAll(".cypher-dragged, .possible")) row.classList.remove("cypher-dragged", "possible");
  });
}

function canMove(combat, combatant) {
  if (!combat?.started || !useRoundActions() || !canChooseInTracker(combatant)) return false;
  return Object.values(ACTIONS).some(action => action != roundAction(combatant) && planRoundAction(combat, combatant, action));
}

const sectionTitle = (element, section) => element.querySelector(`.cypher-round-section.${section}`);

// Everything above the title "Actions" is for First actions, and everything below "Last actions" for Last actions
function targetSection(element, y) {
  const top = section => sectionTitle(element, section)?.getBoundingClientRect().top ?? Infinity;
  let section = "normal";
  if (y < top("normal")) section = "first";
  else if (y >= top("last")) section = "last";
  else if (y >= top("follow-up")) return null;
  return sectionTitle(element, section)?.classList.contains("possible") ? section : null;
}

function markTarget(element, section) {
  for (const title of element.querySelectorAll(".cypher-round-section")) title.classList.toggle("target", !!section && title.classList.contains(section));
}
