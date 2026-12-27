/**
 * Foundry lists all settings of a system without headings, so the rules edition comes first,
 * followed by a group with the settings for the new Cypher. The group is only shown if the new Cypher is chosen.
 */

const NEW_CYPHER_SETTINGS = ["interfaceStyle", "cypherStyle", "treatmentTime", "roundActions", "useSpecies"];

export function groupSettings(html) {
  const category = html.querySelector("section[data-category=system]");
  if (!category || category.querySelector(".cypher-settings")) return;

  const edition = category.querySelector("[name='cyphersystem.damageRules']");
  if (!edition) return;  // players don't see it

  const editionSetting = edition.closest(".form-group");
  const newSettings = NEW_CYPHER_SETTINGS
    .map(key => category.querySelector(`[name="cyphersystem.${key}"]`)?.closest(".form-group"))
    .filter(Boolean);
  const otherSettings = [...category.querySelectorAll(".form-group")]
    .filter(setting => setting != editionSetting && !newSettings.includes(setting));
  const newCypher = createGroup("CYPHERSYSTEM.SettingsNewCypher", newSettings);
  category.prepend(editionSetting, newCypher, createGroup("CYPHERSYSTEM.SettingsOther", otherSettings));

  function showNewCypher() {
    newCypher.hidden = (edition.value != "c2");
  }
  showNewCypher();
  edition.addEventListener("change", showNewCypher);
}

function createGroup(label, settings) {
  const group = document.createElement("fieldset");
  const legend = document.createElement("legend");
  group.className = "cypher-settings";
  legend.textContent = game.i18n.localize(label);
  group.append(legend, ...settings);
  return group;
}
