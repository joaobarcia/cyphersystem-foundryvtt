import {isNewUI} from "./ui-style.js";
import {getWounds} from "./wound-utilities.js";

/**
 * New UI: the health of NPCs, and the Pools and wounds of characters, below the names in the combat tracker. Only for
 * users who can open the sheet.
 */

const POOLS = ["might", "speed", "intellect"];
const SEVERITIES = ["minor", "moderate", "major"];

export function activateTrackerData() {
  Hooks.on("renderCombatTracker", (tracker, element) => {
    for (const row of element.querySelectorAll(".combatant[data-combatant-id]")) showData(row, tracker.viewed?.combatants.get(row.dataset.combatantId));
  });
  // Foundry only draws the tracker again for the resource that is chosen in its settings
  Hooks.on("updateActor", actor => {
    for (const row of document.querySelectorAll(".combat-tracker .combatant[data-combatant-id]")) {
      const combatant = game.combats.find(combat => combat.combatants.has(row.dataset.combatantId))?.combatants.get(row.dataset.combatantId);
      if (combatant?.actor?.uuid == actor.uuid) showData(row, combatant);
    }
  });
}

function showData(row, combatant) {
  row.querySelector(".cypher-tracker-data")?.remove();
  row.classList.remove("has-cypher-data");
  const actor = combatant?.actor;
  if (!isNewUI() || !actor?.testUserPermission(game.user, "OBSERVER") || combatant.isDefeated) return;
  const html = (actor.type == "pc") ? characterData(actor) : healthData(actor);
  if (!html) return;
  const data = document.createElement("div");
  data.className = "cypher-tracker-data";
  data.innerHTML = html;
  row.querySelector(".token-name").append(data);
  row.classList.add("has-cypher-data");
}

function healthData(actor) {
  const health = actor.system.pools?.health;
  if (!health?.max) return "";
  return `${bar("health", health)}<span>${Number(health.value)} / ${Number(health.max)}</span>`;
}

function characterData(actor) {
  const isTeen = actor.system.basic.unmaskedForm == "Teen";
  const pools = isTeen ? actor.system.teen.pools : actor.system.pools;
  const wounds = getWounds(actor, isTeen);
  const bars = POOLS.map(pool => bar(pool, pools[pool])).join("");
  return `<span class="cypher-tracker-rows">${bars}</span>` + (SEVERITIES.some(severity => wounds[severity].value > 0) ? woundBoxes(wounds) : "");
}

function bar(name, {value, max}) {
  const share = max > 0 ? Math.clamp(value / max, 0, 1) * 100 : 0;
  return `<span class="cypher-tracker-bar ${name}"><i style="width: ${share}%"></i></span>`;
}

// The same rows as on the character sheet
function woundBoxes(wounds) {
  const rows = SEVERITIES.map(severity => {
    const {value, max} = wounds[severity];
    const boxes = Array.from({length: Math.clamp(Number(max) || 3, 3, 6)}, (_, i) => `<i class="${i < value ? "filled" : ""}"></i>`).join("");
    return `<span class="${severity}">${boxes}</span>`;
  }).join("");
  return `<span class="cypher-tracker-rows cypher-tracker-wounds">${rows}</span>`;
}
