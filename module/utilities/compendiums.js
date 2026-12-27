import {isNewCypher} from "./rules-edition.js";

/**
 * The compendiums with content of the new Cypher don't fit the classic rules, so they are left out of the list.
 * They still exist, so links to them keep working.
 */
export function hideNewCypherCompendiums(html) {
  if (isNewCypher()) return;
  for (const pack of html.querySelectorAll("[data-pack^='cyphersystem.new-cypher-']")) {
    const folder = pack.closest(".folder");
    pack.remove();
    if (folder && !folder.querySelector("[data-pack]")) folder.remove();
  }
}
