const FIELDS = ["system.basic.level", "system.pools.health", "system.combat"];
const SEVERITIES = {minor: "CYPHERSYSTEM.WoundMinor", moderate: "CYPHERSYSTEM.WoundModerate", major: "CYPHERSYSTEM.WoundMajor"};

/**
 * Compendiums of actors only list names. Show the level of creatures as well, their most important values in a tooltip,
 * and a button to sort them by level.
 */
export async function addCreatureLevels(compendium, html) {
  const pack = compendium.collection;
  if (pack?.documentName != "Actor") return;
  // Foundry only asks the server the first time
  await pack.getIndex({fields: FIELDS});
  const levelOf = element => pack.index.get(element.dataset.entryId)?.system?.basic?.level;
  const entries = [...html.querySelectorAll("[data-entry-id]")].filter(element => Number.isFinite(levelOf(element)));

  for (const element of entries) {
    if (element.querySelector(".entry-level")) continue;
    const level = document.createElement("span");
    level.className = "entry-level";
    level.textContent = `${game.i18n.localize("CYPHERSYSTEM.Level")} ${levelOf(element)}`;
    element.append(level);
    const tooltip = describe(pack.index.get(element.dataset.entryId));
    if (!tooltip) continue;
    element.dataset.tooltipText = tooltip;
    element.dataset.tooltipClass = "creature-tooltip";
    element.dataset.tooltipDirection = "RIGHT";
  }

  const order = game.settings.get("cyphersystem", "creaturesByLevel");
  if (order) sortEntries(entries, levelOf, order == "descending" ? -1 : 1);
  if (entries.length) addSortButton(compendium, html, order);
}

function describe({type, system}) {
  if (type != "npc") return "";
  const {damage, damageSeverity, armor} = system.combat ?? {};
  const values = {
    Health: system.pools?.health?.max,
    Damage: game.settings.get("cyphersystem", "damageRules") == "c2" ? game.i18n.localize(SEVERITIES[damageSeverity] ?? SEVERITIES.minor) : damage,
    Armor: armor
  };
  return Object.entries(values).map(([label, value]) => `${game.i18n.localize(`CYPHERSYSTEM.${label}`)}: ${value ?? 0}`).join("\n");
}

// Each folder keeps its creatures. They are already in alphabetical order, which stays for those of the same level.
function sortEntries(entries, levelOf, direction) {
  for (const element of entries.sort((a, b) => direction * (levelOf(a) - levelOf(b)))) element.parentElement.append(element);
}

// The button changes between ascending and descending. Foundry's own button for sorting goes back to its order.
function addSortButton(compendium, html, order) {
  const foundryButton = html.querySelector(".toggle-sort");
  if (!foundryButton) return;
  const setOrder = async value => {
    await game.settings.set("cyphersystem", "creaturesByLevel", value);
    compendium.render();
  };
  let button = html.querySelector(".sort-by-level");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.dataset.tooltip = "";
    button.ariaLabel = game.i18n.localize("CYPHERSYSTEM.SortByLevel");
    button.addEventListener("click", () => {
      setOrder(game.settings.get("cyphersystem", "creaturesByLevel") == "ascending" ? "descending" : "ascending");
    });
    foundryButton.after(button);
    foundryButton.addEventListener("click", event => {
      if (!game.settings.get("cyphersystem", "creaturesByLevel")) return;
      event.stopPropagation();
      setOrder("");
    });
  }
  button.className = `inline-control sort-by-level icon fa-solid ${order == "descending" ? "fa-arrow-up-1-9" : "fa-arrow-down-1-9"}`;
  button.ariaPressed = String(!!order);
  foundryButton.classList.toggle("unused", !!order);
}
