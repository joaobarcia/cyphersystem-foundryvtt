import {isNewCypher} from "./rules-edition.js";

/**
 * Foundry lists all settings of a system without headings, so the rules edition comes first,
 * followed by a group with the settings for the new Cypher. The group is only shown if the new Cypher is chosen.
 */

const NEW_CYPHER_SETTINGS = ["editionChecklistMenu", "genresMenu", "interfaceStyle", "cypherStyle", "useSpecies", "drawCyphers", "sheetCustomizationMenu", "treatmentTime", "roundActions", "skipFollowUp", "showGMBar"];

export function groupSettings(html) {
  const category = html.querySelector("section[data-category=system]");
  if (!category || category.querySelector(".cypher-settings")) return;

  const edition = category.querySelector("[data-key='cyphersystem.rulesEditionMenu']");
  if (!edition) return;  // players don't see it

  const editionSetting = edition.closest(".form-group");
  // The classic rules also use some of them, such as the logo
  const newSettings = (isNewCypher() ? NEW_CYPHER_SETTINGS : NEW_CYPHER_SETTINGS.filter(key => key != "sheetCustomizationMenu"))
    .map(key => category.querySelector(`[name="cyphersystem.${key}"], [data-key="cyphersystem.${key}"]`)?.closest(".form-group"))
    .filter(Boolean);
  const otherSettings = [...category.querySelectorAll(".form-group")]
    .filter(setting => setting != editionSetting && !newSettings.includes(setting));
  const newCypher = createGroup("CYPHERSYSTEM.SettingsNewCypher", newSettings);
  category.prepend(editionSetting, newCypher, createGroup("CYPHERSYSTEM.SettingsOther", otherSettings));
  newCypher.hidden = !isNewCypher();
}

function createGroup(label, settings) {
  const group = document.createElement("fieldset");
  const legend = document.createElement("legend");
  group.className = "cypher-settings";
  legend.textContent = game.i18n.localize(label);
  group.append(legend, ...settings);
  return group;
}
