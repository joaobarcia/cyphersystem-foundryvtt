/**
* Extend the basic ActorSheet with some very simple modifications
* @extends {ActorSheet}
*/
import { settingsSections } from "../utilities/sheet-settings.js";
import { CypherActorSheet, isClassicAlt } from "./actor-sheet.js";
import { isNewUI } from "../utilities/ui-style.js";

import {
  recoveryRollMacro,
  diceRollMacro
} from "../macros/macros.js";
import { isExclusiveTagActive } from "../utilities/actor-utilities.js";
import { rollEngineMain } from "../utilities/roll-engine/roll-engine-main.js";
import { disableMultiRoll } from "../forms/roll-engine-dialog-sheet.js";
import { RALLY_COSTS, recoveryFormula, usualSteps } from "../utilities/rules-edition.js";
import { canBuild } from "../utilities/character-builder.js";
import { openCharacterBuilder } from "../forms/character-builder-sheet.js";
import { canAdvance } from "../utilities/character-advancement.js";
import { openCharacterAdvancement } from "../forms/character-advancement-sheet.js";
import { clearWounds, getWounds, setWounds } from "../utilities/wound-utilities.js";
import { renderRoundBar } from "../utilities/round-bar.js";
import { defenseRoll, initiativeRoll, poolDamageDialog, rally, takeWound, treatmentDialog } from "../utilities/new-cypher-actions.js";

// For example "+2" or "−1"
function signed(steps) {
  if (steps == 0) return "–";
  return (steps > 0) ? `+${steps}` : `−${-steps}`;
}

// What usually eases or hinders a roll, as a number and as a tooltip
function rollSteps(actor, use, pool, teen) {
  const steps = usualSteps(actor, use, teen);
  return {steps: steps ? signed(steps) : "", hint: rollHint(pool, steps)};
}

// For example "Roll Might eased by 2 steps"
function rollHint(pool, steps) {
  let key = "CYPHERSYSTEM.RollPool";
  if (steps) key += (steps > 0) ? "Eased" : "Hindered";
  if (Math.abs(steps) > 1) key += "Steps";
  return game.i18n.format(key, {pool: game.i18n.localize(`CYPHERSYSTEM.${pool}`), amount: Math.abs(steps)});
}

// The currencies of a character, with the most valuable one first
function getCurrencies(settings) {
  if (!settings.active) return [];
  const count = Number(settings.numberCategories);
  const names = [(count == 1) ? "Shins" : "Copper", "Silver", "Gold", "Platinum", "Mithral", "Adamantine"];
  return names.slice(0, count).map((name, index) => ({
    number: index + 1,
    label: settings["labelCategory" + (index + 1)] || game.i18n.localize("CYPHERSYSTEM." + name),
    quantity: settings["quantity" + (index + 1)]
  })).reverse();
}

// The number of filled boxes after a click on one of them
function clickedBoxes(target) {
  const box = Number(target.dataset.box);
  return target.classList.contains("filled") ? box - 1 : box;
}

export class CypherActorSheetPC extends CypherActorSheet {

  static DEFAULT_OPTIONS = {
    classes: ["pc"],
    position: {
      width: 650,
      height: 750,
    },
    actions: {
      buildCharacter: this.#onBuildCharacter,
      advanceCharacter: this.#onAdvanceCharacter,
      incStress: this.#onIncStress,
      decStress: this.#onDecStress,
      incStressLevel: this.#onIncStressLevel,
      decStressLevel: this.#onDecStressLevel,
      incSupernaturalStress: this.#onIncSupernaturalStress,
      decSupernaturalStress: this.#onDecSupernaturalStress,
      resetStress: this.#onResetStress,
      resetPool: this.#onResetPool,
      rollPool: this.#onRollPool,
      recoveryRoll: this.#onRecoveryRoll,
      rollDiceTray: this.#onRollDiceTray,
      increaseXp: this.#onIncreaseXp,
      decreaseXp: this.#onDecreaseXp,
      resetAdvancement: this.#onResetAdvancement,
      resetRecoveryRolls: this.#onResetRecoveryRolls,
      disableMultiRoll: this.#onDisableMultiRoll,
      powerShiftTemporary: this.#onPowerShiftTemporary,
      itemFavorite: this.#onItemFavorite,
      poolDamage: this.#onPoolDamage,
      takeWound: this.#onTakeWound,
      treatment: this.#onTreatment,
      toggleShieldBox: this.#onToggleShieldBox,
      clearAllWounds: this.#clearAllWounds,
      toggleWoundBox: this.#toggleWoundBox,
      defenseRoll: this.#onDefenseRoll,
      initiativeRoll: this.#onInitiativeRoll,
      rally: this.#onRally,
    }
  }

  static PARTS = {
    pc: { template: "systems/cyphersystem/templates/actor-sheets/pc-sheet.html", scrollable: [".scrollable.active"] }
  }

  static TABS = {
    primary: {
      tabs: [
        { id: 'skills', cssClass: "item", label: "CYPHERSYSTEM.SkillsAndAbilities" }, // not limited
        { id: 'combat', cssClass: "item", label: "CYPHERSYSTEM.Combat" }, // not limited
        { id: 'healing', cssClass: "item", label: "CYPHERSYSTEM.Healing" }, // not limited
        { id: 'items', cssClass: "item", label: "CYPHERSYSTEM.Equipment" }, // not limited
        { id: 'advancement', cssClass: "item", label: "CYPHERSYSTEM.Advancement" }, // not limited
        { id: 'notes', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.Notes", icon: "fa-item fa-regular fa-file-pen" },
        { id: 'description', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.Description", icon: "fa-item fa-regular fa-file-circle-info" },
        { id: 'tags', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.Tags", icon: "fa-item fa-solid fa-hashtag" }, // might change to Recursions
        { id: 'settings', cssClass: "item narrow", icon: "fa-item fa-solid fa-gear" } // not limited
      ],
      initial: "skills"
    },
    gm: {
      tabs: [
        { id: 'skills', cssClass: "item", label: "CYPHERSYSTEM.SkillsAndAbilities" }, // not limited
        { id: 'combat', cssClass: "item", label: "CYPHERSYSTEM.Combat" }, // not limited
        { id: 'healing', cssClass: "item", label: "CYPHERSYSTEM.Healing" }, // not limited
        { id: 'items', cssClass: "item", label: "CYPHERSYSTEM.Equipment" }, // not limited
        { id: 'advancement', cssClass: "item", label: "CYPHERSYSTEM.Advancement" }, // not limited
        { id: 'notes', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.Notes", icon: "fa-item fa-regular fa-file-pen" },
        { id: 'gm-notes', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.GMNotes", icon: "fa-item fa-regular fa-file-shield" },
        { id: 'description', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.Description", icon: "fa-item fa-regular fa-file-circle-info" },
        { id: 'tags', cssClass: "item narrow", tooltip: "CYPHERSYSTEM.Tags", icon: "fa-item fa-solid fa-hashtag" }, // might change to Recursions
        { id: 'settings', cssClass: "item narrow", icon: "fa-item fa-solid fa-gear" } // not limited
      ],
      initial: "skills"
    },
    limited: {
      tabs: [
        { id: 'description', cssClass: "item", label: "CYPHERSYSTEM.Description" }
      ],
      initial: "description"
    }
  }

  /**
  * In the Classic UI, abilities have their own tab, and there are none for healing and advancements
  */
  _getTabsConfig(group) {
    const config = super._getTabsConfig(group);
    if (isNewUI() || group == "limited") return config;

    const tabs = config.tabs.filter((tab) => !["healing", "advancement"].includes(tab.id));
    tabs[0] = { ...tabs[0], label: "CYPHERSYSTEM.Skills" };
    tabs.splice(2, 0, { id: 'abilities', cssClass: "item", label: "CYPHERSYSTEM.Abilities" });
    return { ...config, tabs: tabs };
  }

  /**
  * Additional data preparations
  */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    if (context.sheetSettings.isGM) context.tabs = this._prepareTabs('gm');
    if (context.tabs.tags) {
      if (context.actor.system.settings.general.gameMode === "Strange") {
        context.tabs.tags.icon = "fa-item fa-solid fa-at";
        context.tabs.tags.tooltip = "CYPHERSYSTEM.Recursions";
      } else if (!context.actor.system.settings.general.tags.active || context.actor.system.basic.unmaskedForm !== "Mask")
        delete context.tabs.tags;
    }

    const actorData = context.actor;

    // Sheet settings
    if (context.sheetSettings.isNewUI) {
      const itemButtons = this.actor.system.settings.general.itemButtons;
      context.sheetSettings.showOnHover = (itemButtons == "always") ? "" : "show-on-hover";
      context.sheetSettings.buttonsInMenu = itemButtons == "menu";
      context.itemButtonsChoices = {
        always: "CYPHERSYSTEM.ItemButtonsAlways",
        hover: "CYPHERSYSTEM.ItemButtonsHover",
        menu: "CYPHERSYSTEM.ItemButtonsMenu"
      };
    }
    context.sheetSettings.rollButtons = game.settings.get("cyphersystem", "rollButtons");
    context.sheetSettings.useAllInOne = game.settings.get("cyphersystem", "itemMacrosUseAllInOne");
    context.sheetSettings.multiRollActive = this.actor.getFlag("cyphersystem", "multiRoll.active");
    context.sheetSettings.multiRollEffort = (this.actor.getFlag("cyphersystem", "multiRoll.active") === true && this.actor.getFlag("cyphersystem", "multiRoll.modifiers.effort") != 0) ? "multi-roll-active" : "";
    context.sheetSettings.multiRollMightEdge = (this.actor.getFlag("cyphersystem", "multiRoll.active") === true && this.actor.getFlag("cyphersystem", "multiRoll.modifiers.might.edge") != 0) ? "multi-roll-active" : "";
    context.sheetSettings.multiRollSpeedEdge = (this.actor.getFlag("cyphersystem", "multiRoll.active") === true && this.actor.getFlag("cyphersystem", "multiRoll.modifiers.speed.edge") != 0) ? "multi-roll-active" : "";
    context.sheetSettings.multiRollIntellectEdge = (this.actor.getFlag("cyphersystem", "multiRoll.active") === true && this.actor.getFlag("cyphersystem", "multiRoll.modifiers.intellect.edge") != 0) ? "multi-roll-active" : "";
    context.sheetSettings.isExclusiveTagActive = isExclusiveTagActive(this.actor);
    const diceTraySettings = ["hidden", "left", "right"];
    context.sheetSettings.diceTray = diceTraySettings[game.settings.get("cyphersystem", "diceTray")];

    context.sheetSettings.disabledStaticStats = (this.actor.getFlag("cyphersystem", "disabledStaticStats") || this.actor.getFlag("cyphersystem", "multiRoll.active")) ? "disabled" : "";

    // Select options
    context.unmaskedFormChoices = {
      "Mask": "CYPHERSYSTEM.Mask",
      "Teen": "CYPHERSYSTEM.Teen"
    };

    if (this.actor.system.settings.combat.additionalStepDamageTrack.active && this.actor.system.basic.unmaskedForm !== "Teen") {
      let hurtLabel = this.actor.system.settings.combat.additionalStepDamageTrack.label || game.i18n.localize("CYPHERSYSTEM.Hurt");

      context.damageTrackChoices = {
        "Hale": "CYPHERSYSTEM.Hale",
        "Hurt": hurtLabel,
        "Impaired": "CYPHERSYSTEM.Impaired",
        "Debilitated": "CYPHERSYSTEM.Debilitated"
      };
    } else {
      context.damageTrackChoices = {
        "Hale": "CYPHERSYSTEM.Hale",
        "Impaired": "CYPHERSYSTEM.Impaired",
        "Debilitated": "CYPHERSYSTEM.Debilitated"
      };
    }

    context.gameModeChoices = {
      "Cypher": "CYPHERSYSTEM.Cypher",
      "Unmasked": "CYPHERSYSTEM.Unmasked",
      "Strange": "CYPHERSYSTEM.Strange"
    };

    context.sheetCustomizationChoices = {
      "backgroundImage": {
        "foundry": "CYPHERSYSTEM.BGImageFoundry",
        "cypher-blue": "CYPHERSYSTEM.BGImageCypherBlue",
        "plain metal": "CYPHERSYSTEM.BGImageMetal",
        "paper": "CYPHERSYSTEM.BGImagePaper",
        "plain pride": "CYPHERSYSTEM.BGImagePride",
        "plain blue": "CYPHERSYSTEM.BGImagePlainBlue",
        "plain green": "CYPHERSYSTEM.BGImagePlainGreen",
        "plain grey": "CYPHERSYSTEM.BGImagePlainGrey",
        "plain purple": "CYPHERSYSTEM.BGImagePlainPurple",
        "plain red": "CYPHERSYSTEM.BGImagePlainRed",
        "plain yellow": "CYPHERSYSTEM.BGImagePlainYellow",
        "custom": "CYPHERSYSTEM.BGImageCustom"
      },
      "backgroundIcon": {
        "none": "CYPHERSYSTEM.BGIconNone",
        "bat": "CYPHERSYSTEM.BGIconBat",
        "bat-mask": "CYPHERSYSTEM.BGIconBatMask",
        "battered-axe": "CYPHERSYSTEM.BGIconBatteredAxe",
        "battle-gear": "CYPHERSYSTEM.BGIconBattleGear",
        "bear": "CYPHERSYSTEM.BGIconBear",
        "bow-arrow": "CYPHERSYSTEM.BGIconBowArrow",
        "circuitry": "CYPHERSYSTEM.BGIconCircuitry",
        "csrd-logo": "CYPHERSYSTEM.BGIconCypherLogo",
        "holy-symbol": "CYPHERSYSTEM.BGIconHolySymbol",
        "hood": "CYPHERSYSTEM.BGIconHood",
        "orb-wand": "CYPHERSYSTEM.BGIconOrbWand",
        "wizard-staff": "CYPHERSYSTEM.BGIconWizardStaff",
        "wolf": "CYPHERSYSTEM.BGIconWolf",
        "custom": "CYPHERSYSTEM.BGIconCustom"
      },
      "logoImage": {
        "none": "CYPHERSYSTEM.CSLogoNone",
        "black": "CYPHERSYSTEM.CSLogoBlack",
        "white": "CYPHERSYSTEM.CSLogoWhite",
        "color": "CYPHERSYSTEM.CSLogoColor",
        "custom": "CYPHERSYSTEM.CSLogoCustom"
      }
    };

    context.recoveryRollsChoices = {
      "numberOneActionRecoveries": {
        "1": 1,
        "2": 2,
        "3": 3,
        "4": 4,
        "5": 5,
        "6": 6,
        "7": 7
      },
      "numberTenMinuteRecoveries": {
        "0": 0,
        "1": 1,
        "2": 2
      }
    };

    context.currencyChoices = {
      "1": 1,
      "2": 2,
      "3": 3,
      "4": 4,
      "5": 5,
      "6": 6,
    };

    context.woundSeverityList = ["minor", "moderate", "major"];
    context.woundSeverityLocalizations = {
      minor: "CYPHERSYSTEM.WoundMinor",
      moderate: "CYPHERSYSTEM.WoundModerate",
      major: "CYPHERSYSTEM.WoundMajor",
    };

    // Header
    const teen = (this.actor.system.basic.unmaskedForm == "Teen");
    const basic = this.actor.system.basic;
    const sentenceParts = [basic.descriptor, basic.species, basic.type, basic.focus, basic.additionalSentence];
    context.longName = (teen ? this.actor.system.teen.basic.name : this.actor.name).length > 30;
    context.longSentence = !teen && sentenceParts.join(" ").length > 60;
    // Characters that already have a species keep it if the setting is turned off
    context.showSpecies = context.sheetSettings.useSpecies || !!basic.species;
    context.typeLabel = this.actor.getFlag("cyphersystem", "build")?.realWorld ? "CYPHERSYSTEM.Builder.Profession" : "CYPHERSYSTEM.Type";
    context.pools = this.#pools(context, teen);
    context.canBuild = isNewUI() && canBuild(this.actor);
    context.canAdvance = isNewUI() && canAdvance(this.actor) && !context.canBuild;
    context.wounds = getWounds(this.actor, teen);
    const sentence = this.actor.system.settings.general.additionalSentence;
    const strange = (this.actor.system.settings.general.gameMode == "Strange");
    context.sheetSettings.additionalSentenceLabel = sentence.label || (strange ? "CYPHERSYSTEM.Recursion" : "CYPHERSYSTEM.AdditionalSentence");

    // Combat and advancement
    context.defenses = [
      {use: "block", action: "defenseRoll", label: "CYPHERSYSTEM.Block", pool: "Might", icon: "fas fa-shield"},
      {use: "dodge", action: "defenseRoll", label: "CYPHERSYSTEM.Dodge", pool: "Speed", icon: "fas fa-person-running"},
      {use: "initiative", action: "initiativeRoll", label: "CYPHERSYSTEM.Initiative", pool: "Speed", icon: "fas fa-swords"}
    ];
    for (const defense of context.defenses) Object.assign(defense, rollSteps(this.actor, defense.use, defense.pool, teen));
    context.treatment = rollSteps(this.actor, "treatment", "Intellect", teen);
    context.currencies = getCurrencies(this.actor.system.settings.equipment.currency);
    context.rallies = this.#rallies(context.wounds, teen);
    context.recoveryFormula = recoveryFormula(this.actor);
    context.recoveries = this.#recoveries();
    context.advancements = this.#advancements(context.sheetSettings.c2Damage);

    context.woundExtraChoices = {
      "0": 0,
      "1": 1,
      "2": 2,
      "3": 3,
    }

    if (context.sheetSettings.isNewUI) context.settingsSections = settingsSections(this.actor, context);

    return context;
  }

  // The Pools shown in the header
  #pools(context, teen) {
    const system = (teen) ? this.actor.system.teen : this.actor.system;
    const path = (teen) ? "system.teen.pools" : "system.pools";
    const pools = [];
    for (const name of ["Might", "Speed", "Intellect"]) {
      pools.push({
        name: name,
        label: game.i18n.localize("CYPHERSYSTEM." + name),
        path: `${path}.${name.toLowerCase()}`,
        values: system.pools[name.toLowerCase()],
        hasEdge: true,
        edgeClass: (teen) ? "" : context.sheetSettings[`multiRoll${name}Edge`],
        canRoll: true,
        rollHint: `CYPHERSYSTEM.${name}RollButton`
      });
    }

    const additional = system.settings.general.additionalPool;
    if (additional.active) {
      pools.push({
        label: additional.label || game.i18n.localize("CYPHERSYSTEM.AdditionalPool"),
        path: `${path}.additional`,
        values: system.pools.additional,
        hasEdge: additional.hasEdge
      });
    }
    return pools;
  }

  // Ways to rally. The tooltip explains why one isn't available.
  #rallies(wounds, teen) {
    const might = (teen ? this.actor.system.teen.pools : this.actor.system.pools).might.value;
    return ["minor", "moderate"].map((severity) => {
      const cost = RALLY_COSTS[severity];
      let problem = "";
      if (wounds[severity].value < 1) problem = `CYPHERSYSTEM.NoWoundToRally.${severity}`;
      else if (might < cost) problem = "CYPHERSYSTEM.NotEnoughMight";
      return {
        severity: severity,
        label: "CYPHERSYSTEM.Wound" + severity.capitalize(),
        cost: cost,
        unavailable: Boolean(problem),
        hint: problem ? game.i18n.localize(problem) : game.i18n.format(`CYPHERSYSTEM.RallyHint.${severity}`, {cost: cost})
      };
    });
  }

  // The recoveries with their checkboxes
  #recoveries() {
    const recoveries = this.actor.system.combat.recoveries;
    const settings = this.actor.system.settings.combat;
    const boxes = (name, amount) => Array.from({length: amount}, (_, i) => {
      const field = (i == 0) ? name : name + (i + 1);
      return {name: field, used: recoveries[field]};
    });
    return [
      {label: "CYPHERSYSTEM.RecoveryAction", hint: "CYPHERSYSTEM.RecoveryActionHint", boxes: boxes("oneAction", settings.numberOneActionRecoveries)},
      {label: "CYPHERSYSTEM.RecoveryMinutes", hint: "CYPHERSYSTEM.RecoveryMinutesHint", boxes: boxes("tenMinutes", settings.numberTenMinuteRecoveries)},
      {label: "CYPHERSYSTEM.RecoveryHour", hint: "CYPHERSYSTEM.RecoveryHourHint", boxes: boxes("oneHour", 1)},
      {label: "CYPHERSYSTEM.RecoveryHours", hint: "CYPHERSYSTEM.RecoveryHoursHint", boxes: boxes("tenHours", 1)}
    ].filter((recovery) => recovery.boxes.length > 0)
      // A click on the text changes the first unused box
      .map((recovery) => ({...recovery, next: (recovery.boxes.find((box) => !box.used) ?? recovery.boxes.at(-1)).name}));
  }

  #advancements(newCypher) {
    const taken = this.actor.system.basic.advancement;
    return [
      {name: "stats", label: "CYPHERSYSTEM.AdvancementPool", taken: taken.stats},
      {name: "effort", label: "CYPHERSYSTEM.AdvancementEffort", taken: taken.effort},
      {name: "edge", label: "CYPHERSYSTEM.AdvancementEdge", taken: taken.edge},
      {name: "skill", label: "CYPHERSYSTEM.AdvancementSkill", taken: taken.skill},
      {name: "other", label: "CYPHERSYSTEM.AdvancementOther", taken: taken.other, hint: (newCypher) ? "CYPHERSYSTEM.AdvancementOtherHint" : ""}
    ];
  }

  /**
  * Additional event listeners for PC sheets
  */

  async _onRender(context, options) {
    renderRoundBar(this);
    await super._onRender(context, options);
    const name = this.element.querySelector(".pc-name textarea");
    if (!name) return;

    // Long names have several lines, but the name itself doesn't
    name.addEventListener("keydown", (event) => {
      if (event.key != "Enter") return;
      event.preventDefault();
      name.blur();
    });
    name.addEventListener("input", () => {
      if (name.value.includes("\n")) name.value = name.value.replace(/\s*\n\s*/g, " ");
    });
  }

  /**
  * Combat tab functions
  */
  // Add to stress points
  static #onBuildCharacter() {
    openCharacterBuilder(this.actor);
  }

  static #onAdvanceCharacter() {
    openCharacterAdvancement(this.actor);
  }

  static async #onIncStress(event, target) {
    if (!this.isEditable) return;
    let newValue = this.actor.system.combat.stress.quantity + (isClassicAlt() ? 3 : 1);
    this.actor.update({ "system.combat.stress.quantity": newValue });
  };

  // Subtract from stress points
  static async #onDecStress(event, target) {
    if (!this.isEditable) return;
    let newValue = Math.max(this.actor.system.combat.stress.quantity - (isClassicAlt() ? 3 : 1), 0);
    this.actor.update({ "system.combat.stress.quantity": newValue });
  };

  // Add to stress levels
  static async #onIncStressLevel(event, target) {
    if (!this.isEditable) return;
    let newValue = this.actor.system.combat.stress.levels + 1;
    this.actor.update({ "system.combat.stress.levels": newValue });
  };

  // Subtract from stress levels
  static async #onDecStressLevel(event, target) {
    if (!this.isEditable) return;
    let newValue = Math.max(this.actor.system.combat.stress.levels - 1, 0);
    this.actor.update({ "system.combat.stress.levels": newValue });
  };

  // Add to supernatural stress
  static async #onIncSupernaturalStress(event, target) {
    if (!this.isEditable) return;
    let newValue = this.actor.system.combat.stress.supernaturalLevels + 1;
    this.actor.update({ "system.combat.stress.supernaturalLevels": newValue });
  };

  // Subtract from supernatural stress
  static async #onDecSupernaturalStress(event, target) {
    if (!this.isEditable) return;
    let newValue = Math.max(this.actor.system.combat.stress.supernaturalLevels - 1, 0);
    this.actor.update({ "system.combat.stress.supernaturalLevels": newValue });
  };

  // Reset stress
  static async #onResetStress(event, target) {
    if (!this.isEditable) return;
    return this.actor.update({
      "system.combat.stress.quantity": 0,
      "system.combat.stress.levels": 0,
    });
  };

  // Damage a Pool
  static async #onPoolDamage(event, target) {
    if (!this.isEditable) return;
    poolDamageDialog(this.actor);
  }

  // Take a wound, which becomes more severe if there are no boxes left
  static async #onTakeWound(event, target) {
    if (!this.isEditable) return;
    takeWound(this.actor, target.dataset.severity);
  }

  // Treat a wound
  static async #onTreatment(event, target) {
    if (!this.isEditable) return;
    treatmentDialog(this.actor);
  }

  // Mark or remove a wound of a shield
  static async #onToggleShieldBox(event, target) {
    if (!this.isEditable) return;
    const {itemId, severity} = target.dataset;
    this.actor.items.get(itemId).update({[`system.shield.${severity}.value`]: clickedBoxes(target)});
  }

  // Clear all wounds
  static async #clearAllWounds(event, target) {
    event.preventDefault()
    if (!this.isEditable) return;
    const teen = (this.actor.system.basic.unmaskedForm == "Teen" ? true : false);
    await clearWounds(this.actor, teen);
  }

  // Fill a wound box and those before it, or clear it and those after it
  static async #toggleWoundBox(event, target) {
    event.preventDefault()
    if (!this.isEditable || target.disabled || target.classList.contains("disabled")) return;
    const teen = (this.actor.system.basic.unmaskedForm == "Teen");
    const dead = await setWounds(this.actor, target.dataset.severity, clickedBoxes(target), teen);
    if (dead) ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.WoundDead", {name: this.actor.name}));
  }

  // Block or dodge
  static async #onDefenseRoll(event, target) {
    if (!this.isEditable) return;
    defenseRoll(this.actor, target.dataset.defense);
  }

  static async #onInitiativeRoll() {
    if (!this.isEditable) return;
    if (!game.combat) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoCombatActive"));
    const isCombatant = game.combat.combatants.some(combatant => combatant.actorId == this.actor.id);
    if (!isCombatant && this.actor.getActiveTokens().length == 0) {
      return ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.NoTokensOnScene", {name: this.actor.name}));
    }
    initiativeRoll(this.actor, {ignoreAlt: true});
  }

  // Spend Might points to remove a wound
  static async #onRally(event, target) {
    if (!this.isEditable) return;
    rally(this.actor, target.dataset.severity);
  }

  /**
  * Pool management
  */

  // Reset Might
  static async #onResetPool(event, target) {
    if (!this.isEditable) return;
    const field = target.dataset.field;
    const isTeen = field.includes('.teen.');

    let lastingDamage = 0;
    for (let item of this.actor.items) {
      if (item.type == "lasting-damage" && !item.system.archived && field.endsWith(item.system.basic.pool.toLowerCase()) &&
        (!isTeen || item.system.settings.general.unmaskedForm == "Teen")) {
        lastingDamage = lastingDamage + item.system.basic.damage;
      }
    }
    return this.actor.update({ [`${field}.value`]: foundry.utils.getProperty(this.actor, field).max - lastingDamage });
  };

  /**
  * Roll buttons
  */

  // Might/Speed/Intellect roll button
  static async #onRollPool(event, target) {
    rollEngineMain({ actorUuid: this.actor.uuid, pool: target.dataset.pool, ignoreAlt: true });
  };

  // Recovery roll button
  static async #onRecoveryRoll(event, target) {
    recoveryRollMacro(this.actor, "", true, true);
  };

  // d6 roll button
  static async #onRollDiceTray(event, target) {
    diceRollMacro(target.dice, this.actor);
  };

  /**
  * General PC functions
  */
  // Increase XP
  static async #onIncreaseXp(event, target) {
    if (!this.isEditable) return;
    let newValue = this.actor.system.basic.xp + (isClassicAlt() ? 10 : 1);
    this.actor.update({ "system.basic.xp": newValue });
  };

  // Decrease XP
  static async #onDecreaseXp(event, target) {
    if (!this.isEditable) return;
    let newValue = this.actor.system.basic.xp - (isClassicAlt() ? 10 : 1);
    this.actor.update({ "system.basic.xp": newValue });
  };

  // Reset Advancements
  static async #onResetAdvancement(event, target) {
    this.actor.update({
      "system.basic.advancement.stats": false,
      "system.basic.advancement.effort": false,
      "system.basic.advancement.edge": false,
      "system.basic.advancement.skill": false,
      "system.basic.advancement.other": false
    });
  };

  // Reset Recovery Rolls
  static async #onResetRecoveryRolls(event, target) {
    this.actor.update({
      "system.combat.recoveries.oneAction": false,
      "system.combat.recoveries.oneAction2": false,
      "system.combat.recoveries.oneAction3": false,
      "system.combat.recoveries.oneAction4": false,
      "system.combat.recoveries.oneAction5": false,
      "system.combat.recoveries.oneAction6": false,
      "system.combat.recoveries.oneAction7": false,
      "system.combat.recoveries.tenMinutes": false,
      "system.combat.recoveries.tenMinutes2": false,
      "system.combat.recoveries.oneHour": false,
      "system.combat.recoveries.tenHours": false
    });
  };

  // Disable multi roll
  static async #onDisableMultiRoll(event, target) {
    disableMultiRoll(this.actor);
  };

  // Toggle Temporary Power Shift
  static async #onPowerShiftTemporary(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.closest('.item').dataset.itemId);
    item.update({ "system.basic.temporary": !item.system.basic.temporary });
  };

  // Toggle Favorite
  static async #onItemFavorite(event, target) {
    if (!this.isEditable) return;
    const item = this.actor.items.get(target.closest('.item').dataset.itemId);
    item.update({ "system.favorite": !item.system.favorite });
  };
}
