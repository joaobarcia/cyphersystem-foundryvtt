import {styledCypher} from "./cypher-style.js";
import {prepareGenres} from "./genres.js";
import {isNewCypher} from "./rules-edition.js";

/**
 * The compendiums with content of the new Cypher don't fit the classic rules, so they are left out of the list.
 * The lists of genre abilities are always left out, because they are only for links in the types, and the abilities have
 * their own compendium. The compendiums still exist, so links to them keep working.
 */
export function hideNewCypherCompendiums(html) {
  const hidden = isNewCypher() ? "cyphersystem.new-cypher-genre-abilities" : "cyphersystem.new-cypher-";
  for (const pack of html.querySelectorAll(`[data-pack^='${hidden}']`)) {
    const folder = pack.closest(".folder");
    pack.remove();
    if (folder && !folder.querySelector("[data-pack]")) folder.remove();
  }
}

/**
 * The lists of compendiums only have basic data. Load what is needed to show cyphers in the chosen style, and pictures
 * for journal entries, which don't have any in Foundry.
 */
export async function prepareNewCypherCompendiums() {
  if (!isNewCypher()) return;
  await prepareGenres();
  for (const pack of game.packs) {
    if (!pack.collection.startsWith("cyphersystem.new-cypher-")) continue;
    if (pack.documentName == "JournalEntry") await pack.getIndex({fields: ["flags.cyphersystem.icon"]});
    if (pack.collection == "cyphersystem.new-cypher-cyphers") await prepareCyphers(pack);
  }
}

// The standard name is part of the name in the list, so that a search finds both
async function prepareCyphers(pack) {
  if (game.settings.get("cyphersystem", "cypherStyle") == "standard") return;
  const index = await pack.getIndex({fields: ["flags.cyphersystem.names", "flags.cyphersystem.icons"]});
  for (const entry of index) {
    const {name, img} = styledCypher(entry);
    if (name != entry.name) entry.name = `${name} · ${entry.name}`;
    entry.img = img;
  }
  pack.initializeTree();
}

export function addJournalPictures(compendium, html) {
  const pack = compendium.collection;
  if (pack?.documentName != "JournalEntry") return;
  for (const element of html.querySelectorAll("[data-entry-id]")) {
    const icon = pack.index?.get(element.dataset.entryId)?.flags?.cyphersystem?.icon;
    if (!icon || element.querySelector(".thumbnail")) continue;
    const picture = document.createElement("img");
    picture.className = "thumbnail";
    picture.src = icon;
    picture.loading = "lazy";
    // The picture replaces the icon of a book
    element.querySelector("i")?.remove();
    element.prepend(picture);
  }
}
