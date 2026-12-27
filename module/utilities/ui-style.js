/**
 * The new Cypher has a redesigned interface (New UI), and the classic rules keep the original one (Classic UI).
 * The Classic UI has its own templates in templates/classic, and its chat messages are in classic-chat.js.
 */

import {isNewCypher} from "./rules-edition.js";
import {activateTooltips} from "./tooltips.js";

export function isNewUI() {
  return isNewCypher();
}

// The icon of everything that rolls. The New UI uses the same die everywhere.
export function rollIcon() {
  return isNewUI() ? "cypher-die" : "fa-item fas fa-dice-d20";
}

// Has to run after the rules edition is registered
export function applyUIStyle() {
  const style = isNewUI() ? "cypher-new-ui" : "cypher-classic-ui";
  document.body.classList.add(style);
  Hooks.on("openDetachedWindow", (id, win) => win.document.body.classList.add(style));

  if (!isNewUI()) return;
  activateTooltips(document.body);
  Hooks.on("openDetachedWindow", (id, win) => activateTooltips(win.document.body));

  // Some texts are different, for example because the New UI doesn't use the Alt key
  Hooks.once("i18nInit", () => {
    for (const translations of [game.i18n.translations, game.i18n._fallback]) {
      Object.assign(translations.CYPHERSYSTEM ?? {}, translations.CYPHERSYSTEM?.NewUI);
    }
  });
}
