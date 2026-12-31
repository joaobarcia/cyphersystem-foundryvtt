/**
 * New UI: buttons of the GM above the list of players, which are always visible, whichever controls are chosen.
 * Players only see the GM intrusion range during Horror Mode.
 */

import {openLoot} from "../forms/loot-sheet.js";
import {proposeIntrusion} from "../macros/macros.js";
import {closeCharacterMenu, toggleCharacterMenu} from "./character-menu.js";
import {activateHorrorMode, changeHorrorRange, isHorrorMode, registerHorrorMode, toggleHorrorMode} from "./horror-mode.js";
import {changeTargetDifficulty, toggleTargetDifficulty} from "./target-difficulty.js";
import {randomCypher} from "./loot.js";
import {offerItems} from "./offered-items.js";
import {isNewUI} from "./ui-style.js";

const ID = "cypher-bar";
const SETTINGS = ["cyphersystem.horrorMode", "cyphersystem.globalGMIRange", "cyphersystem.rollDifficulty"];
// The license only allows the complete logo
const LOGO = "systems/cyphersystem/icons/background/compatible-cypher-white.png";

// Has to run after the rules edition is registered
export function registerGMBar() {
  registerHorrorMode();
  game.settings.register("cyphersystem", "showGMBar", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingShowGMBar"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingShowGMBarHint"),
    scope: "client",
    type: Boolean,
    default: true,
    config: isNewUI(),
    onChange: renderGMBar
  });
  game.settings.register("cyphersystem", "gmBarOpen", {
    scope: "client",
    type: Boolean,
    default: true,
    config: false,
    onChange: renderGMBar
  });
  if (!isNewUI()) return;

  // Players don't have the tools, so they don't need the setting. The user isn't known any earlier.
  Hooks.once("setup", () => game.settings.settings.get("cyphersystem.showGMBar").config = game.user.isGM);
  activateHorrorMode();
  Hooks.once("ready", renderGMBar);
  for (const hook of ["createSetting", "updateSetting"]) {
    Hooks.on(hook, setting => {
      if (SETTINGS.includes(setting.key)) renderGMBar();
    });
  }
}

function createButton(label, icon, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = `<i class="fas ${icon}"></i>`;
  button.append(game.i18n.localize(label));
  button.addEventListener("click", onClick);
  return button;
}

function chooseIntrusion(event) {
  toggleCharacterMenu(event.currentTarget, actor => proposeIntrusion(actor));
}

// Players claim it in the chat
async function offerRandomCypher() {
  await offerItems([await randomCypher()]);
}

function createToggle(label, icon, isOn, onClick) {
  const button = createButton(label, icon, onClick);
  button.setAttribute("aria-pressed", isOn);
  return button;
}

function createHeader(isOpen) {
  const header = createButton("CYPHERSYSTEM.GMTools", isOpen ? "fa-chevron-down" : "fa-chevron-up",
    () => game.settings.set("cyphersystem", "gmBarOpen", !isOpen));
  header.className = "gm-bar-header";
  header.setAttribute("aria-expanded", isOpen);
  const logo = document.createElement("img");
  logo.src = LOGO;
  logo.alt = "Cypher";
  const title = document.createElement("span");
  title.append(logo, header.lastChild);
  header.append(title);
  return header;
}

function createIconButton(label, icon, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = `<i class="fas ${icon}"></i>`;
  button.setAttribute("aria-label", game.i18n.localize(label));
  button.addEventListener("click", onClick);
  return button;
}

// A label with a value, to which buttons can be added
function createRow(text, value) {
  const row = document.createElement("div");
  const label = document.createElement("span");
  const number = document.createElement("b");
  row.className = "gm-bar-row";
  label.textContent = game.i18n.localize(text);
  number.textContent = value;
  row.append(label, number);
  return row;
}

// Otherwise it wouldn't be clear why rolls succeed or fail
function createDifficulty(difficulty) {
  const row = createRow("CYPHERSYSTEM.RollsSucceedAgainst", difficulty);
  row.lastChild.before(createIconButton("CYPHERSYSTEM.SubtractDifficulty", "fa-minus", () => changeTargetDifficulty(-1)));
  row.append(createIconButton("CYPHERSYSTEM.AddDifficulty", "fa-plus", () => changeTargetDifficulty(1)));
  return row;
}

function createRange() {
  const range = game.settings.get("cyphersystem", "globalGMIRange");
  const row = createRow("CYPHERSYSTEM.IntrusionsOn", (range == 1) ? "1" : `1–${range}`);
  if (game.user.isGM) {
    row.lastChild.before(createIconButton("CYPHERSYSTEM.SubtractGMI", "fa-minus", () => changeHorrorRange(-1)));
    row.append(createIconButton("CYPHERSYSTEM.AddGMI", "fa-plus", () => changeHorrorRange(1)));
  }
  return row;
}

function renderGMBar() {
  closeCharacterMenu();
  document.getElementById(ID)?.remove();
  const horrorMode = isHorrorMode();
  const difficulty = game.settings.get("cyphersystem", "rollDifficulty");
  const hasDifficulty = game.user.isGM && difficulty >= 0;
  // Players only see Horror Mode
  const isShown = game.user.isGM ? game.settings.get("cyphersystem", "showGMBar") : horrorMode;
  if (!isShown) return;

  const bar = document.createElement("aside");
  bar.id = ID;
  if (game.user.isGM) {
    const isOpen = game.settings.get("cyphersystem", "gmBarOpen");
    bar.append(createHeader(isOpen));
    if (isOpen) {
      bar.append(
        createButton("CYPHERSYSTEM.OfferCypher", "fa-dice", offerRandomCypher),
        createButton("CYPHERSYSTEM.ProposeIntrusion", "fa-bolt", chooseIntrusion),
        createButton("CYPHERSYSTEM.GenerateLoot", "fa-treasure-chest", openLoot),
        createToggle("CYPHERSYSTEM.TargetDifficulty", "fa-bullseye", hasDifficulty, toggleTargetDifficulty)
      );
    }
    // What is turned on is also visible while the panel is closed
    if (hasDifficulty) bar.append(createDifficulty(difficulty));
    if (isOpen) bar.append(createToggle("CYPHERSYSTEM.HorrorMode", "fa-ghost", horrorMode, toggleHorrorMode));
    // Like the other parts of Foundry's interface, until the mouse is over it
    bar.classList.toggle("faded-ui", !isOpen && !horrorMode && !hasDifficulty);
  } else {
    const title = document.createElement("div");
    title.textContent = game.i18n.localize("CYPHERSYSTEM.HorrorMode");
    bar.append(title);
  }
  if (horrorMode) bar.append(createRange());
  document.getElementById("players")?.before(bar);
}
