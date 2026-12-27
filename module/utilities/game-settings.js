import {SheetCustomization} from "../forms/sheet-customization.js";
import {applyUIStyle, isNewUI} from "./ui-style.js";

// Settings with another default for each rules edition
const EDITION_DEFAULTS = ["showButtonsOnHover", "itemMacrosUseAllInOne"];

/**
 * Foundry's settings window saves all settings at once, so choosing another rules edition also saves the defaults
 * of the previous one. This sets them to the defaults of the chosen edition, once after each change.
 */
export async function updateEditionDefaults() {
  if (!game.users.activeGM?.isSelf) return;

  const edition = game.settings.get("cyphersystem", "damageRules");
  if (edition == game.settings.get("cyphersystem", "lastDamageRules")) return;

  for (const key of EDITION_DEFAULTS) {
    const setting = game.settings.settings.get(`cyphersystem.${key}`);
    await game.settings.set("cyphersystem", key, setting.default);
  }
  await game.settings.set("cyphersystem", "lastDamageRules", edition);
}

export async function registerGameSettings() {
  // Rules edition (first, because it affects everything else)
  game.settings.register("cyphersystem", "damageRules", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingDamageRules"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingDamageRulesHint"),
    scope: "world",
    type: String,
    default: "classic",
    choices: {
      classic: game.i18n.localize("CYPHERSYSTEM.SettingDamageRulesClassic"),
      c2: game.i18n.localize("CYPHERSYSTEM.SettingDamageRulesC2"),
    },
    config: true,
    requiresReload: true,
  });

  // The edition for which updateEditionDefaults ran
  game.settings.register("cyphersystem", "lastDamageRules", {
    scope: "world",
    type: String,
    default: "classic",
    config: false
  });

  game.settings.register("cyphersystem", "interfaceStyle", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingInterfaceStyle"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingInterfaceStyleHint"),
    scope: "world",
    type: String,
    default: "standard",
    choices: {
      standard: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleStandard"),
      fantasy: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleFantasy"),
      scienceFiction: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleScienceFiction")
    },
    config: true,
    requiresReload: true
  });

  game.settings.register("cyphersystem", "cypherStyle", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyle"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleHint"),
    scope: "world",
    type: String,
    default: "standard",
    choices: {
      standard: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleStandard"),
      fantasy: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleFantasy"),
      scienceFiction: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleScienceFiction")
    },
    config: true,
    requiresReload: true
  });

  // The interface depends on the rules edition and the interface style
  applyUIStyle();

  game.settings.register("cyphersystem", "treatmentTime", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingTreatmentTime"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingTreatmentTimeHint"),
    scope: "world",
    type: String,
    default: "standard",
    choices: {
      realistic: game.i18n.localize("CYPHERSYSTEM.SettingTreatmentTimeRealistic"),
      standard: game.i18n.localize("CYPHERSYSTEM.SettingTreatmentTimeStandard"),
      heroic: game.i18n.localize("CYPHERSYSTEM.SettingTreatmentTimeHeroic")
    },
    config: true
  });

  game.settings.register("cyphersystem", "roundActions", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingRoundActions"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingRoundActionsHint"),
    scope: "world",
    type: Boolean,
    default: true,
    config: true,
    requiresReload: true
  });

  game.settings.register("cyphersystem", "useSpecies", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingUseSpecies"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingUseSpeciesHint"),
    scope: "world",
    type: Boolean,
    default: false,
    config: true,
    requiresReload: true
  });

  // Roll settings
  game.settings.register("cyphersystem", "effectiveDifficulty", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingRollMacro"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingRollMacroHint"),
    scope: "world",
    type: Number,
    default: 0,
    choices: {
      0: game.i18n.localize("CYPHERSYSTEM.SettingRollMacroNever"),
      1: game.i18n.localize("CYPHERSYSTEM.SettingRollMacroAlways"),
      2: game.i18n.localize("CYPHERSYSTEM.SettingRollMacroOnlyWhenNoDifficultyIsSet")
    },
    config: true
  });

  game.settings.register("cyphersystem", "rollButtons", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingRollButtons"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingRollButtonsHint"),
    scope: "world",
    type: Number,
    default: 1,
    choices: {
      0: game.i18n.localize("CYPHERSYSTEM.SettingRollButtonsDisabled"),
      1: game.i18n.localize("CYPHERSYSTEM.SettingRollButtonsEnabled"),
      2: game.i18n.localize("CYPHERSYSTEM.SettingRollButtonsOnlyStats")
    },
    config: true
  });

  game.settings.register("cyphersystem", "showButtonsOnHover", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingShowButtonsOnHover"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingShowButtonsOnHoverHint"),
    scope: "world",
    type: Boolean,
    default: isNewUI(),
    config: true
  });

  game.settings.register("cyphersystem", "itemMacrosUseAllInOne", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingMacroAllInOne"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingMacroAllInOneHint"),
    scope: "world",
    type: Boolean,
    default: isNewUI(),
    config: true
  });

  game.settings.register("cyphersystem", "showRollDetails", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingShowRollDetails"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingShowRollDetailsHint"),
    scope: "world",
    type: Boolean,
    default: false,
    config: true
  });

  game.settings.register("cyphersystem", "diceTray", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingDiceTray"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingDiceTrayHint"),
    scope: "world",
    type: Number,
    default: 0,
    choices: {
      0: game.i18n.localize("CYPHERSYSTEM.SettingDiceTrayDisabled"),
      1: game.i18n.localize("CYPHERSYSTEM.SettingDiceTrayShowLeft"),
      2: game.i18n.localize("CYPHERSYSTEM.SettingDiceTrayShowRight")
    },
    config: true
  });

  // Game settings
  game.settings.register("cyphersystem", "cypherIdentification", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingCypherIdentification"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingCypherIdentificationHint"),
    scope: "world",
    type: Number,
    default: 0,
    choices: {
      0: game.i18n.localize("CYPHERSYSTEM.SettingCypherIdentificationAsItem"),
      1: game.i18n.localize("CYPHERSYSTEM.SettingCypherIdentificationAlways"),
      2: game.i18n.localize("CYPHERSYSTEM.SettingCypherIdentificationNever")
    },
    config: true
  });

  game.settings.register("cyphersystem", "ultimateDamage", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingUltimateDamage"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingUltimateDamageHint"),
    scope: "world",
    type: Boolean,
    default: false,
    config: true
  });

  game.settings.register("cyphersystem", "ruleBreakingRolls", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingRuleBreakingRolls"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingRuleBreakingRollsHint"),
    scope: "world",
    type: Boolean,
    default: false,
    config: true
  });

  // Token settings
  game.settings.register("cyphersystem", "showRulerGridless", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingShowRulerGridless"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingShowRulerGridlessHint"),
    scope: "world",
    type: Number,
    default: 1,
    requiresReload: true,
    choices: {
      0: game.i18n.localize("CYPHERSYSTEM.SettingShowRulerGridlessHide"),
      1: game.i18n.localize("CYPHERSYSTEM.SettingShowRulerGridlessInCombat"),
      2: game.i18n.localize("CYPHERSYSTEM.SettingShowRulerGridlessAlways")
    },
    config: true
  });

  game.settings.register("cyphersystem", "disableRulerTypes", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingsDisableRulerTypes"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingsDisableRulerTypesHint"),
    scope: "world",
    config: true,
    type: String,
    default: "marker",
    requiresReload: true
  });

  game.settings.register("cyphersystem", "tokenSpeed", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingTokenSpeed"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingTokenSpeedHint"),
    scope: "world",
    type: new foundry.data.fields.NumberField({
      min: 0.5,
      max: 5,
      step: 0.5,
      initial: 1,
      nullable: false
    }),
    requiresReload: true,
    config: true
  });

  // General settings
  game.settings.register("cyphersystem", "welcomeMessage", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingShowWelcome"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingShowWelcomeHint"),
    scope: "world",
    type: Boolean,
    default: true,
    config: true
  });

  // Module settings
  game.settings.register("cyphersystem", "barBrawlDefaults", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingBarBrawlDefaults"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingBarBrawlDefaultsHint"),
    scope: "world",
    type: Boolean,
    default: true,
    config: game.modules.has("barbrawl") ? game.modules.get("barbrawl").active : false
  });

  // Secret settings
  game.settings.register("cyphersystem", "useSlashForFractions", {
    scope: "world",
    type: Boolean,
    default: true,
    config: false
  });

  game.settings.register("cyphersystem", "alwaysShowDescriptionOnRoll", {
    scope: "world",
    type: Boolean,
    default: false,
    config: false
  });

  game.settings.register("cyphersystem", "systemMigrationVersion", {
    name: "System Migration Version",
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register("cyphersystem", "FirstLOECosts2Points", {
    scope: "world",
    type: Boolean,
    default: false,
    config: false
  });

  // Roll Difficulty
  game.settings.register("cyphersystem", "persistentRollDifficulty", {
    scope: "world",
    type: Number,
    default: 0,
    config: false
  });

  // Whether the All-in-One Roll shows all options
  game.settings.register("cyphersystem", "rollMoreOptions", {
    scope: "client",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.register("cyphersystem", "rollDifficulty", {
    scope: "world",
    config: false,
    type: Number,
    default: -1
  });

  game.settings.register("cyphersystem", "difficultyNPCInitiative", {
    scope: "world",
    type: Number,
    default: 0,
    config: false
  });

  // GMI Range
  game.settings.register("cyphersystem", "useGlobalGMIRange", {
    scope: "world",
    type: Boolean,
    default: true,
    config: false
  });

  game.settings.register("cyphersystem", "globalGMIRange", {
    scope: "world",
    config: false,
    type: Number,
    default: 1
  });

  // Sheet Customization Settings
  game.settings.registerMenu("cyphersystem", "sheetCustomizationMenu", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingSheetCustomization"),
    label: game.i18n.localize("CYPHERSYSTEM.SettingSheetCustomizationLabel"),
    icon: "fa-solid fa-paintbrush-pencil",
    type: SheetCustomization,
    restricted: false
  });

  game.settings.register("cyphersystem", "sheetCustomizationBackgroundImage", {
    scope: "world",
    config: false,
    type: String,
    default: "cypher-blue"
  });

  game.settings.register("cyphersystem", "sheetCustomizationBackgroundImagePath", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register("cyphersystem", "sheetCustomizationBackgroundImageOverlayOpacity", {
    scope: "world",
    config: false,
    type: Number,
    default: 0.75
  });

  game.settings.register("cyphersystem", "sheetCustomizationBackgroundIcon", {
    scope: "world",
    config: false,
    type: String,
    default: "none"
  });

  game.settings.register("cyphersystem", "sheetCustomizationBackgroundIconPath", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register("cyphersystem", "sheetCustomizationBackgroundIconOpacity", {
    scope: "world",
    config: false,
    type: Number,
    default: 0.5
  });

  game.settings.register("cyphersystem", "sheetCustomizationLogoImage", {
    scope: "world",
    config: false,
    type: String,
    default: "black"
  });

  game.settings.register("cyphersystem", "sheetCustomizationLogoImagePath", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });

  game.settings.register("cyphersystem", "sheetCustomizationLogoImageOpacity", {
    scope: "world",
    config: false,
    type: Number,
    default: 1
  });

  game.settings.register("cyphersystem", "sheetEditor", {
    name: game.i18n.localize("CYPHERSYSTEM.SheetEditor"),
    hint: game.i18n.localize("CYPHERSYSTEM.SheetEditorHint"),
    scope: "world",
    type: Number,
    default: 0,
    choices: {
      0: "ProseMirror",
      1: "TinyMCE"
    },
    config: false
  });
}
