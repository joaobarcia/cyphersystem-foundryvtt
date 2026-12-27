/**
 * New UI: descriptions of the options in the settings tab of a character.
 */

// The beginning of an option's path, without "system.", "teen.", and "settings.", and the key of its description
const HINTS = {
  "general.gameMode": "GeneralGameMode",
  "general.additionalSentence": "GeneralAdditionalSentence",
  "general.rollTwoD20": "GeneralRollTwoD20",
  "general.additionalPool.active": "GeneralAdditionalPoolActive",
  "general.additionalPool.label": "GeneralAdditionalPoolActive",
  "general.additionalPool.name": "GeneralAdditionalPoolActive",
  "general.additionalPool.hasEdge": "GeneralAdditionalPoolHasEdge",
  "general.itemButtons": "GeneralItemButtons",
  "general.showPrice": "GeneralShowPrice",
  "general.tags.active": "GeneralTagsActive",
  "general.tags.labelCategory": "GeneralTagsLabelCategory",
  "general.hideArchive": "GeneralHideArchive",
  "general.hideEmptyCategories": "GeneralHideEmptyCategories",
  "general.hideFavoriteButton": "GeneralHideFavoriteButton",
  "general.customSheetDesign": "GeneralCustomSheetDesign",
  "general.background.image": "GeneralBackgroundImage",
  "general.background.imagePath": "GeneralBackgroundImagePath",
  "general.background.overlayOpacity": "GeneralBackgroundOverlayOpacity",
  "general.background.icon": "GeneralBackgroundIcon",
  "general.background.iconPath": "GeneralBackgroundIconPath",
  "general.background.iconOpacity": "GeneralBackgroundIconOpacity",
  "general.logo.image": "GeneralLogoImage",
  "general.logo.imagePath": "GeneralLogoImagePath",
  "general.logo.imageOpacity": "GeneralLogoImageOpacity",
  "skills.labelCategory": "SkillsLabelCategory",
  "skills.sortByRating": "SkillsSortByRating",
  "skills.powerShifts": "SkillsPowerShifts",
  "combat.stress.active": "CombatStressActive",
  "combat.stress.label": "CombatStressActive",
  "combat.stress.supernaturalStress": "CombatStressSupernaturalStress",
  "combat.additionalStepDamageTrack": "CombatAdditionalStepDamageTrack",
  "combat.numberOneActionRecoveries": "CombatNumberOneActionRecoveries",
  "combat.numberTenMinuteRecoveries": "CombatNumberTenMinuteRecoveries",
  "combat.freelyUse": "CombatFreelyUse",
  "combat.wounds.minor": "CombatWoundsMinor",
  "combat.wounds.moderate": "CombatWoundsModerate",
  "combat.wounds.major": "CombatWoundsMajor",
  "combat.lastingDamage": "CombatLastingDamage",
  "combat.ammo": "CombatAmmo",
  "combat.armor": "CombatArmor",
  "abilities.label": "AbilitiesLabel",
  "equipment.labelCategory": "EquipmentLabelCategory",
  "equipment.currency.active": "EquipmentCurrencyActive",
  "equipment.currency.numberCategories": "EquipmentCurrencyActive",
  "equipment.currency.hideLabels": "EquipmentCurrencyHideLabels",
  "equipment.currency.labelCategory": "EquipmentCurrencyLabelCategory",
  "equipment.cyphers.active": "EquipmentCyphersActive",
  "equipment.cyphers.label": "EquipmentCyphersActive",
  "equipment.cyphers.sortByType": "EquipmentCyphersSortByType",
  "equipment.artifacts": "EquipmentArtifacts",
  "equipment.oddities": "EquipmentOddities",
  "equipment.materials.active": "EquipmentMaterialsActive",
  "equipment.materials.label": "EquipmentMaterialsActive",
  "equipment.materials.displayMode": "EquipmentMaterialsDisplayMode",
  "equipment.materials.sortByLevel": "EquipmentMaterialsSortByLevel"
};

function hintOf(path) {
  const option = path.replace("system.", "").replace("teen.", "").replace("settings.", "");
  const match = Object.keys(HINTS).filter(start => option.startsWith(start)).sort((a, b) => b.length - a.length)[0];
  return match ? game.i18n.localize("CYPHERSYSTEM.SettingHint." + HINTS[match]) : "";
}

// Every row describes its option, or the options in the next row if it only has a title
export function addSettingHints(tab) {
  let hint = "";
  for (const row of [...tab?.querySelectorAll("li.item-settings") ?? []].reverse()) {
    const option = row.querySelector("[name^='system.'], [data-target^='system.'], [target^='system.']");
    if (option) hint = hintOf(option.getAttribute("name") ?? option.dataset.target ?? option.getAttribute("target"));
    if (hint) row.title = hint;
  }
}
