import {GenresSheet} from "../forms/genres-sheet.js";
import {updateGenres} from "./genres.js";
import {updateRoundBars} from "./round-bar.js";
import {EditionChecklistSheet} from "../forms/edition-checklist-sheet.js";
import {RulesEditionSheet} from "../forms/rules-edition-sheet.js";
import {SheetCustomization} from "../forms/sheet-customization.js";
import {isNewCypher} from "./rules-edition.js";
import {registerGMBar} from "./gm-bar.js";
import {applyUIStyle, isNewUI} from "./ui-style.js";

export async function registerGameSettings() {
  // Rules edition (first, because it affects everything else). It's changed in its own window, which explains what happens.
  game.settings.register("cyphersystem", "damageRules", {
    scope: "world",
    type: String,
    default: "classic",
    choices: {
      classic: game.i18n.localize("CYPHERSYSTEM.SettingDamageRulesClassic"),
      c2: game.i18n.localize("CYPHERSYSTEM.SettingDamageRulesC2"),
    },
    config: false
  });

  game.settings.registerMenu("cyphersystem", "rulesEditionMenu", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingDamageRules"),
    label: game.i18n.localize("CYPHERSYSTEM.SettingChangeRules"),
    hint: game.i18n.localize(isNewCypher() ? "CYPHERSYSTEM.SettingRulesNowNew" : "CYPHERSYSTEM.SettingRulesNowClassic"),
    icon: "fa-solid fa-book",
    type: RulesEditionSheet,
    restricted: true
  });

  if (isNewCypher()) {
    game.settings.registerMenu("cyphersystem", "editionChecklistMenu", {
      name: game.i18n.localize("CYPHERSYSTEM.Checklist.Title"),
      label: game.i18n.localize("CYPHERSYSTEM.Checklist.Open"),
      hint: game.i18n.localize("CYPHERSYSTEM.Checklist.SettingHint"),
      icon: "fa-solid fa-list-check",
      type: EditionChecklistSheet,
      restricted: true
    });
  }

  // Whether the checklist opens after the next start
  game.settings.register("cyphersystem", "showEditionChecklist", {
    scope: "world",
    type: Boolean,
    default: false,
    config: false
  });

  // The ids of the characters that the GM has checked
  game.settings.register("cyphersystem", "editionChecklistDone", {
    scope: "world",
    type: Array,
    default: [],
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
      scienceFiction: game.i18n.localize("CYPHERSYSTEM.SettingCypherStyleScienceFiction"),
      horror: game.i18n.localize("CYPHERSYSTEM.SettingInterfaceStyleHorror")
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

  game.settings.registerMenu("cyphersystem", "genresMenu", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingGenres"),
    label: game.i18n.localize("CYPHERSYSTEM.SettingGenresChoose"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingGenresHint"),
    icon: "fa-solid fa-masks-theater",
    type: GenresSheet,
    restricted: true
  });

  game.settings.register("cyphersystem", "genres", {
    scope: "world",
    type: new foundry.data.fields.SetField(new foundry.data.fields.StringField()),
    default: [],
    config: false,
    onChange: updateGenres
  });

  // The interface depends on the rules edition and the interface style
  applyUIStyle();
  registerGMBar();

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

  game.settings.register("cyphersystem", "skipFollowUp", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingSkipFollowUp"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingSkipFollowUpHint"),
    scope: "world",
    type: Boolean,
    default: false,
    config: true,
    onChange: () => {
      ui.combat?.render();
      updateRoundBars();
    }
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

  game.settings.register("cyphersystem", "drawCyphers", {
    name: game.i18n.localize("CYPHERSYSTEM.SettingDrawCyphers"),
    hint: game.i18n.localize("CYPHERSYSTEM.SettingDrawCyphersHint"),
    scope: "world",
    type: Boolean,
    default: true,
    config: true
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

  // Whether compendiums sort creatures by level: "ascending", "descending", or empty for Foundry's order
  game.settings.register("cyphersystem", "creaturesByLevel", {
    scope: "client",
    config: false,
    type: String,
    default: ""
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
    restricted: isNewCypher()  // players can't save it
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

  // The standard style is black and red
  const redLogo = isNewUI() && game.settings.get("cyphersystem", "interfaceStyle") == "standard";
  game.settings.register("cyphersystem", "sheetCustomizationLogoImage", {
    scope: "world",
    config: false,
    type: String,
    default: redLogo ? "color" : "black"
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
