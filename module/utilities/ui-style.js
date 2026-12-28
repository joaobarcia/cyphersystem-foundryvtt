/**
 * The new Cypher has a redesigned interface (New UI), and the classic rules keep the original one (Classic UI).
 * The Classic UI has its own templates in templates/classic, and its chat messages are in classic-chat.js.
 */

import {isNewCypher} from "./rules-edition.js";
import {activateChatTables} from "./chat-tables.js";
import {activateOfferedItems} from "./offered-items.js";
import {activateTextEditors} from "./text-editors.js";
import {activateTooltips} from "./tooltips.js";

export function isNewUI() {
  return isNewCypher();
}

// The icon of everything that rolls. The New UI uses the same die everywhere.
export function rollIcon() {
  return isNewUI() ? "cypher-die" : "fa-item fas fa-dice-d20";
}

// Has to run after the rules edition and the interface style are registered
export function applyUIStyle() {
  const classes = isNewUI()
    ? ["cypher-new-ui", "cypher-style-" + game.settings.get("cyphersystem", "interfaceStyle")]
    : ["cypher-classic-ui"];
  document.body.classList.add(...classes);
  Hooks.on("openDetachedWindow", (id, win) => win.document.body.classList.add(...classes));

  if (!isNewUI()) return;
  activateChatTables();
  activateOfferedItems();
  for (const activate of [activateTooltips, activateTextEditors]) {
    activate(document.body);
    Hooks.on("openDetachedWindow", (id, win) => activate(win.document.body));
  }

  // Small dialogs have the same light background as the other windows, also in Foundry's dark theme
  Hooks.on("renderDialogV2", (dialog, element) => {
    if (element.classList.contains("cypher-dialog")) element.classList.add("themed", "theme-light");
  });

  // Some texts are different, for example because the New UI doesn't use the Alt key
  Hooks.once("i18nInit", () => {
    for (const translations of [game.i18n.translations, game.i18n._fallback]) {
      Object.assign(translations.CYPHERSYSTEM ?? {}, translations.CYPHERSYSTEM?.NewUI);
    }
  });
  Hooks.on("hotReload", keepTexts);
}

// Only for development: Foundry loads the texts again after they are changed
function keepTexts(data) {
  if (data.packageId != "cyphersystem" || data.extension != "json") return;
  const texts = JSON.parse(data.content);
  for (const [key, text] of Object.entries(texts)) {
    if (key.startsWith("CYPHERSYSTEM.NewUI.")) texts[key.replace("NewUI.", "")] = text;
  }
  data.content = JSON.stringify(texts);
}
