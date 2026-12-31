/**
 * New UI: a menu next to a button, with the portraits and names of the characters of players. A click chooses one.
 */

const ID = "cypher-character-menu";
const SPACE = 8;
const MAX_ROWS = 6;

let opener = null;

export function playerCharacters() {
  return game.actors.filter(actor => actor.type == "pc" && actor.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, game.i18n.lang));
}

// A note for the menu
export function cyphersOfLimit(actor) {
  return game.i18n.format("CYPHERSYSTEM.CyphersOfLimit", {
    number: actor.items.filter(item => item.type == "cypher" && !item.system.archived).length,
    limit: actor.system.equipment.cypherLimit
  });
}

/**
 * Options: characters (all characters of players), title, and getNote, which returns a short text for a character.
 */
export function toggleCharacterMenu(button, onChoose, {characters = playerCharacters(), title, getNote} = {}) {
  const wasOpen = opener == button;
  closeCharacterMenu();
  if (wasOpen) return;
  if (!characters.length) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoPlayerCharacters"));

  const menu = button.ownerDocument.createElement("div");
  menu.id = ID;
  if (title) {
    const heading = button.ownerDocument.createElement("b");
    heading.textContent = title;
    menu.append(heading);
  }
  const list = button.ownerDocument.createElement("div");
  menu.append(list);
  list.style.gridTemplateRows = `repeat(${Math.min(characters.length, MAX_ROWS)}, auto)`;
  for (const actor of characters) list.append(createButton(menu.ownerDocument, actor, onChoose, getNote?.(actor)));
  button.ownerDocument.body.append(menu);
  button.ownerDocument.addEventListener("pointerdown", closeFromOutside);
  button.setAttribute("aria-expanded", true);
  opener = button;
  place(menu, button);
}

export function closeCharacterMenu() {
  if (!opener) return;
  opener.ownerDocument.getElementById(ID)?.remove();
  opener.ownerDocument.removeEventListener("pointerdown", closeFromOutside);
  opener.setAttribute("aria-expanded", false);
  opener = null;
}

function createButton(document, actor, onChoose, note) {
  const button = document.createElement("button");
  const image = document.createElement("img");
  const name = document.createElement("span");
  button.type = "button";
  image.src = actor.img;
  image.alt = "";
  name.textContent = actor.name;
  if (note) {
    const small = document.createElement("small");
    small.textContent = note;
    name.append(small);
  }
  button.append(image, name);
  button.addEventListener("click", () => {
    closeCharacterMenu();
    onChoose(actor);
  });
  return button;
}

// To the right of the button, or to the left if there isn't enough space. It's always completely visible.
function place(menu, button) {
  const {innerWidth, innerHeight} = button.ownerDocument.defaultView;
  const {top, left, right} = button.getBoundingClientRect();
  const fitsRight = right + menu.offsetWidth + 2 * SPACE <= innerWidth;
  menu.style.left = Math.max(fitsRight ? right + SPACE : left - menu.offsetWidth - SPACE, SPACE) + "px";
  menu.style.top = Math.clamp(top, SPACE, Math.max(innerHeight - menu.offsetHeight - SPACE, SPACE)) + "px";
}

function closeFromOutside(event) {
  // A button closes it by itself, but the row of an item doesn't
  const isButton = opener.contains(event.target) && !opener.matches(".item");
  if (!event.target.closest("#" + ID) && !isButton) closeCharacterMenu();
}
