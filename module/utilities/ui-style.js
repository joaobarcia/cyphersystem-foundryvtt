/**
 * The new Cypher has a redesigned interface (New UI), and the classic rules keep the original one (Classic UI).
 * The Classic UI has its own templates in templates/classic, and its chat messages are in classic-chat.js.
 */

import {isNewCypher} from "./rules-edition.js";
import {activateChatTables} from "./chat-tables.js";
import {activateCypherRequests} from "./cypher-requests.js";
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

const DARK_STYLES = ["scienceFiction", "horror"];

/** The theme of Foundry for windows, messages, and pages of the interface style. */
export function uiTheme() {
  return isNewUI() && DARK_STYLES.includes(game.settings.get("cyphersystem", "interfaceStyle")) ? "theme-dark" : "theme-light";
}

// The windows have the light theme in their options, because these are read before the setting is known
function useDarkTheme() {
  const makeDark = element => {
    element.classList.remove("theme-light");
    element.classList.add("themed", "theme-dark");
  };
  Hooks.on("renderApplicationV2", (_app, element) => {
    const ours = element.matches(".cyphersystem, .cypher-dialog, .chat-popout") || element.querySelector(".content-page");
    if (ours) makeDark(element);
  });
  Hooks.on("renderChatMessageHTML", (_message, html) => makeDark(html));
}

// Has to run after the rules edition and the interface style are registered
export function applyUIStyle() {
  const classes = isNewUI()
    ? ["cypher-new-ui", "cypher-style-" + game.settings.get("cyphersystem", "interfaceStyle")]
    : ["cypher-classic-ui"];
  if (uiTheme() == "theme-dark") classes.push("cypher-dark-ui");
  document.body.classList.add(...classes);
  Hooks.on("openDetachedWindow", (id, win) => win.document.body.classList.add(...classes));

  if (!isNewUI()) return;
  activateChatTables();
  activateOfferedItems();
  activateCypherRequests();
  for (const activate of [activateTooltips, activateTextEditors]) {
    activate(document.body);
    Hooks.on("openDetachedWindow", (id, win) => activate(win.document.body));
  }

  // Small dialogs have the same background as the other windows, also in Foundry's dark theme
  Hooks.on("renderDialogV2", (dialog, element) => {
    if (element.classList.contains("cypher-dialog")) element.classList.add("themed", "theme-light");
  });

  if (uiTheme() == "theme-dark") useDarkTheme();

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
