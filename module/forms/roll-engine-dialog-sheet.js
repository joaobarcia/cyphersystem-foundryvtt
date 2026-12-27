/**
 * Extend the basic ActorSheet with some very simple modifications
 * @extends {ApplicationV2}
 */

import { rollEngineComputation } from "../utilities/roll-engine/roll-engine-computation.js";
import { useEffectiveDifficulty } from "../utilities/roll-engine/roll-engine-main.js";
import { armorHindrance, isImpaired, isNewCypher, speedEffortCost, woundHindrance } from "../utilities/rules-edition.js";
import {
  getBackgroundImage,
  getBackgroundImageOverlayOpacity,
  getBackgroundImagePath
} from "./sheet-customization.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

export class RollEngineDialogSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    tag: "form",
    // The sheet backgrounds are light, so the text has to be dark even if Foundry's interface is dark
    classes: ["cyphersystem", "sheet", "dialog", "themed", "theme-light"],
    position: {
      width: 390,
    },
    window: {
      title: "All-in-One Roll",
      resizable: false
    },
    form: {
      handler: this.#onSubmit,
      closeOnSubmit: false,
      submitOnChange: true,
      submitOnClose: false,
    },
    actions: {
      roll: this.#onRoll,
      pay: this.#onPay,
      cancel: this.#onCancel,
      toggleMore: this.#onToggleMore
    }
  }

  static PARTS = {
    form: {
      template: "systems/cyphersystem/templates/forms/roll-engine-dialog-sheet.html",
      scrollable: [".roll-engine"],
    }
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);

    // Basic data
    let data = this.options.data;
    let actor = fromUuidSync(data.actorUuid);
    context.actor = actor;
    // Most skills and weapons can be used with several Pools. Keep the choice visible after choosing one.
    if (data.choosePool === undefined) {
      const hasChoice = ["skill", "attack"].includes(actor.items.get(data.itemID)?.type);
      data.choosePool = data.pool == "Pool" || (hasChoice && ["Might", "Speed", "Intellect"].includes(data.pool));
    }
    Object.assign(context, data);

    context.title = data.title ?? game.i18n.localize("CYPHERSYSTEM.StatRoll");

    context.useGlobalDifficulty = game.settings.get("cyphersystem", "rollDifficulty");

    context.effortValue = Math.min(actor.system.basic.effort + data.freeEffort, 6);

    // Base stats
    context.mightValue = context.teen
      ? actor.system.teen.pools.might.value
      : actor.system.pools.might.value;
    context.mightMax = context.teen ? actor.system.teen.pools.might.max : actor.system.pools.might.max;
    context.mightEdge = context.teen ? actor.system.teen.pools.might.edge : actor.system.pools.might.edge;

    context.speedValue = context.teen
      ? actor.system.teen.pools.speed.value
      : actor.system.pools.speed.value;
    context.speedMax = context.teen ? actor.system.teen.pools.speed.max : actor.system.pools.speed.max;
    context.speedEdge = context.teen ? actor.system.teen.pools.speed.edge : actor.system.pools.speed.edge;

    context.intellectValue = context.teen
      ? actor.system.teen.pools.intellect.value
      : actor.system.pools.intellect.value;
    context.intellectMax = context.teen
      ? actor.system.teen.pools.intellect.max
      : actor.system.pools.intellect.max;
    context.intellectEdge = context.teen
      ? actor.system.teen.pools.intellect.edge
      : actor.system.pools.intellect.edge;

    // Effort
    context.effortTotal = data.effortToEase + data.effortOtherUses + data.effortDamage - data.freeEffort;
    context.effortUltimateDamageTotal = data.effortToEase + data.effortOtherUses - data.freeEffort;
    context.effortApplied = data.effortToEase + data.effortOtherUses + data.effortDamage;

    // Damage Track
    context.impairedString = "";
    if (isImpaired(actor, context.teen)) {
      const track = context.teen ? actor.system.teen.combat.damageTrack : actor.system.combat.damageTrack;
      context.impairedString = game.i18n.localize(track.state == "Impaired" ? "CYPHERSYSTEM.PCIsImpaired" : "CYPHERSYSTEM.PCIsDebilitated");
    }

    // Hindrance from wounds and armor (new Cypher)
    context.woundHindered = woundHindrance(actor, context.teen);
    context.armorHindered = armorHindrance(actor, context);
    context.woundHinderedString = context.woundHindered
      ? game.i18n.format("CYPHERSYSTEM.WoundHindered", { amount: context.woundHindered })
      : "";
    context.armorHinderedString = context.armorHindered
      ? game.i18n.format("CYPHERSYSTEM.ArmorHindered", { amount: context.armorHindered })
      : "";

    // Stress
    context.stressModifier = 0;
    if (actor.system.settings.combat.stress.active && !context.teen) {
      context.stressModifier = actor.system.combat.stress.levels;
    }

    // Armor
    context.armorCost = speedEffortCost(actor, context.teen);
    context.speedCostArmor =
      context.pool == "Speed" && context.armorCost > 0
        ? game.i18n.format("CYPHERSYSTEM.SpeedEffortAdditionalCostPerLevel", {
          armorCost: context.armorCost
        })
        : "";

    // Summary
    context.summaryFinalDifficulty = summaryFinalDifficulty(context);
    context.summaryTaskModified = summaryTaskModified(context);
    context.summaryStressLevels = summaryStressLevels(context);
    context.totalDamage = context.damage + context.effortDamage * context.damagePerLOE;
    context.rollLabel =
      context.totalDamage > 0
        ? game.i18n.format("CYPHERSYSTEM.RollForDamage", {amount: context.totalDamage})
        : game.i18n.localize("CYPHERSYSTEM.Roll");
    context.summaryTotalCostArray = summaryTotalCost(actor, context, context.teen);
    context.summaryTotalCost = context.summaryTotalCostArray[0];
    context.summaryTotalCostString = context.summaryTotalCostArray[1];
    context.summaryTitle = context.title + ".";
    context.summaryTooMuchEffort = summaryCheckEffort(actor, context);
    context.summaryAllocatePoints =
      context.pool == "Pool" ? game.i18n.localize("CYPHERSYSTEM.AllocatePointsYourself") : "";
    context.summaryGMIRange = game.i18n.format("CYPHERSYSTEM.CurrentGMIRange", {
      gmiRange: context.gmiRange
    });
    context.summaryMacro = summaryMacro(context);
    context.summaryUltimateDamage = summaryUltimateDamage(context);

    // Summary results

    // Undefined if the Pool isn't decided yet
    const poolValue = context[context.pool.toLowerCase() + "Value"];
    context.notEnoughPoints = context.summaryTotalCost > poolValue;

    let ruleBreakingRolls = game.settings.get("cyphersystem", "ruleBreakingRolls");
    context.disabledButton = (context.summaryTooMuchEffort || context.notEnoughPoints) && !ruleBreakingRolls;

    context.pointsLeft =
      poolValue >= context.summaryTotalCost && context.summaryTotalCost > 0
        ? game.i18n.format("CYPHERSYSTEM.PointsLeft", {points: pointsText(poolValue - context.summaryTotalCost, context.pool)})
        : "";

    // MultiRoll data
    context.multiRollActive = actor.getFlag("cyphersystem", "multiRoll.active");
    context.multiRollEffort =
      actor.getFlag("cyphersystem", "multiRoll.active") === true &&
        actor.getFlag("cyphersystem", "multiRoll.modifiers.effort") != 0
        ? "multi-roll-active"
        : "";
    context.multiRollMightEdge =
      actor.getFlag("cyphersystem", "multiRoll.active") === true &&
        actor.getFlag("cyphersystem", "multiRoll.modifiers.might.edge") != 0
        ? "multi-roll-active"
        : "";
    context.multiRollSpeedEdge =
      actor.getFlag("cyphersystem", "multiRoll.active") === true &&
        actor.getFlag("cyphersystem", "multiRoll.modifiers.speed.edge") != 0
        ? "multi-roll-active"
        : "";
    context.multiRollIntellectEdge =
      actor.getFlag("cyphersystem", "multiRoll.active") === true &&
        actor.getFlag("cyphersystem", "multiRoll.modifiers.intellect.edge") != 0
        ? "multi-roll-active"
        : "";

    context.sheetSettings = {};
    context.sheetSettings.backgroundImageBaseSetting = "background-image";
    context.sheetSettings.backgroundImage = getBackgroundImage();
    if (context.sheetSettings.backgroundImage == "custom") {
      context.sheetSettings.backgroundImagePath = "/" + getBackgroundImagePath();
      context.sheetSettings.backgroundOverlayOpacity = getBackgroundImageOverlayOpacity();
    }

    // Select choices
    context.baseDifficultyChoices = [
      { key: "-1", label: game.i18n.localize("CYPHERSYSTEM.None") },
      { key: "0", label: "0" },
      { key: "1", label: "1" },
      { key: "2", label: "2" },
      { key: "3", label: "3" },
      { key: "4", label: "4" },
      { key: "5", label: "5" },
      { key: "6", label: "6" },
      { key: "7", label: "7" },
      { key: "8", label: "8" },
      { key: "9", label: "9" },
      { key: "10", label: "10" },
      { key: "11", label: "11" },
      { key: "12", label: "12" },
      { key: "13", label: "13" },
      { key: "14", label: "14" },
      { key: "15", label: "15" }
    ];

    context.poolChoices = {
      "basic": {
        "Might": "CYPHERSYSTEM.Might",
        "Speed": "CYPHERSYSTEM.Speed",
        "Intellect": "CYPHERSYSTEM.Intellect"
      },
      "withAnyPool": {
        "Might": "CYPHERSYSTEM.Might",
        "Speed": "CYPHERSYSTEM.Speed",
        "Intellect": "CYPHERSYSTEM.Intellect",
        "Pool": "CYPHERSYSTEM.AnyPool"
      },
      "withXP": {
        "Might": "CYPHERSYSTEM.Might",
        "Speed": "CYPHERSYSTEM.Speed",
        "Intellect": "CYPHERSYSTEM.Intellect",
        "XP": "CYPHERSYSTEM.XP"
      },
      "withAnyPoolAndXP": {
        "Might": "CYPHERSYSTEM.Might",
        "Speed": "CYPHERSYSTEM.Speed",
        "Intellect": "CYPHERSYSTEM.Intellect",
        "Pool": "CYPHERSYSTEM.AnyPool",
        "XP": "CYPHERSYSTEM.XP"
      }
    };

    context.skillRatingChoices = [
      { key: "-1", label: "CYPHERSYSTEM.Inability" },
      { key: "0", label: "CYPHERSYSTEM.Practiced" },
      { key: "1", label: "CYPHERSYSTEM.Trained" },
      { key: "2", label: "CYPHERSYSTEM.Specialized" },
      ...(isNewCypher() || context.skillLevel == 3 ? [{ key: "3", label: "CYPHERSYSTEM.Expert" }] : [])
    ];

    context.mainRows = mainRows(actor, context, ruleBreakingRolls);
    context.modifiers = modifiers(context);
    context.notes = [
      context.gmiRange > 1 ? context.summaryGMIRange : "",
      context.speedCostArmor,
      context.impairedString,
      context.summaryTotalCost > 0 ? context.summaryAllocatePoints : "",
      context.summaryMacro,
      context.summaryUltimateDamage
    ].filter(Boolean);
    // Teen forms can't make several rolls for one action
    context.canMultiRoll = actor.system.basic.unmaskedForm != "Teen";
    context.showMore = game.settings.get("cyphersystem", "rollMoreOptions");

    context.effortLevelChoices = {
      "0": game.i18n.localize("CYPHERSYSTEM.None"),
      "1": "1 " + game.i18n.localize("CYPHERSYSTEM.level"),
      "2": "2 " + game.i18n.localize("CYPHERSYSTEM.levels"),
      "3": "3 " + game.i18n.localize("CYPHERSYSTEM.levels"),
      "4": "4 " + game.i18n.localize("CYPHERSYSTEM.levels"),
      "5": "5 " + game.i18n.localize("CYPHERSYSTEM.levels"),
      "6": "6 " + game.i18n.localize("CYPHERSYSTEM.levels")
    };

    context.stepModifierChoices = {
      "eased": "CYPHERSYSTEM.easedBy",
      "hindered": "CYPHERSYSTEM.hinderedBy"
    };

    // Return data
    return context;
  }

  static #onSubmit(event, form, formData) {
    // Everything that depends on the form is calculated in _prepareContext()
    readFormData(this.options.data, formData.object);
    this.render();
  }

  /**
   * Event listeners for roll engine dialog sheets
   */

  static async #onRoll(event, target) {
    let data = this.options.data;
    let actor = fromUuidSync(data.actorUuid);

    // Update data with latest from dialog
    const fd = new foundry.applications.ux.FormDataExtended(this.form);
    readFormData(data, fd.object);

    data.skipRoll = false;
    if (actor.system.basic.unmaskedForm != "Teen") {
      if (data.moreRolls) {
        await enableMultiRoll(actor, data);
        await rollEngineComputation(data);
      } else {
        await rollEngineComputation(data);
        await disableMultiRoll(actor);
      }
    } else {
      await rollEngineComputation(data);
    }
    this.close();
  }

  static async #onPay(event, target) {
    let data = this.options.data;
    let actor = fromUuidSync(data.actorUuid);

    // Update data with latest from dialog
    const fd = new foundry.applications.ux.FormDataExtended(this.form);
    readFormData(data, fd.object);

    data.skipRoll = true;
    if (actor.system.basic.unmaskedForm != "Teen") {
      if (data.moreRolls) {
        await enableMultiRoll(actor, data);
        await rollEngineComputation(data);
      } else {
        await rollEngineComputation(data);
        await disableMultiRoll(actor);
      }
    } else {
      await rollEngineComputation(data);
    }
    this.close();
  }

  static async #onToggleMore() {
    const showMore = game.settings.get("cyphersystem", "rollMoreOptions");
    await game.settings.set("cyphersystem", "rollMoreOptions", !showMore);
    this.render();
  }

  static async #onCancel(event, target) {
    let actor = fromUuidSync(this.options.data.actorUuid);
    if (actor.system.basic.unmaskedForm !== "Teen") {
      await disableMultiRoll(actor);
    }
    this.close();
  }
}


// The options that are always visible, as rows of buttons
function mainRows(actor, data, ruleBreakingRolls) {
  const isAttack = actor.items.get(data.itemID)?.type == "attack" || data.damage > 0 || data.effortDamage > 0;
  const effortLimit = ruleBreakingRolls ? 6 : data.effortValue;
  const unlimitedDamage = ruleBreakingRolls || data.ultimateDamage;
  const effortLeft = effortLimit - data.effortToEase - data.effortOtherUses - (unlimitedDamage ? 0 : data.effortDamage);

  const rows = [];
  if (data.choosePool) rows.push(poolRow(data.pool));

  const assets = numberRow("assets", "CYPHERSYSTEM.Assets", data.assets, isNewCypher() ? 3 : 2);
  if (assets.choices[3]) {
    assets.choices[3].class = "exception";
    assets.choices[3].hint = game.i18n.localize("CYPHERSYSTEM.ThreeAssetsHint");
  }
  rows.push(assets);

  rows.push(numberRow("effortToEase", isAttack ? "CYPHERSYSTEM.EffortForTask" : "CYPHERSYSTEM.Effort", data.effortToEase, effortLimit, effortLeft));
  if (isAttack && unlimitedDamage) {
    rows.push(numberRow("effortDamage", "CYPHERSYSTEM.EffortForDamage", data.effortDamage, 6));
  } else if (isAttack) {
    rows.push(numberRow("effortDamage", "CYPHERSYSTEM.EffortForDamage", data.effortDamage, effortLimit, effortLeft));
  }
  return rows;
}

function poolRow(pool) {
  const choices = ["Might", "Speed", "Intellect"].map((value) => {
    return { value, label: "CYPHERSYSTEM." + value, selected: value == pool };
  });
  return { name: "pool", label: "CYPHERSYSTEM.Pool", choices };
}

// Choices that need more than what is left are disabled
function numberRow(name, label, selected, limit, left = limit) {
  const choices = [];
  for (let value = 0; value <= Math.max(limit, selected); value++) {
    choices.push({
      value,
      label: value == 0 ? "CYPHERSYSTEM.None" : String(value),
      class: value == 0 ? "none" : "",
      selected: value == selected,
      disabled: value > selected && value - selected > left
    });
  }
  return { name, label, choices };
}

// Explains why the task is eased or hindered
function modifiers(data) {
  const skill = data.skillRatingChoices.find((choice) => choice.key == data.skillLevel);
  const situation = data.easedOrHindered == "hindered" ? -data.difficultyModifier : data.difficultyModifier;
  const list = [
    [skill?.label ?? "CYPHERSYSTEM.SkillLevel", data.skillLevel],
    ["CYPHERSYSTEM.Assets", data.assets],
    ["CYPHERSYSTEM.Effort", data.effortToEase],
    ["CYPHERSYSTEM.DifficultyModifier", situation],
    ["CYPHERSYSTEM.Wounds", -data.woundHindered],
    ["CYPHERSYSTEM.Armor", -data.armorHindered],
    ["CYPHERSYSTEM.Stress", -data.stressModifier],
    ["CYPHERSYSTEM.Bonus", data.bonus]
  ];
  return list
    .filter(([label, value]) => value)
    .map(([label, value]) => ({ label: game.i18n.localize(label), value: value > 0 ? `+${value}` : `−${-value}` }));
}

// Update the roll data with the form. Select elements return strings, so numbers have to be parsed.
function readFormData(data, formData) {
  const number = (value) => parseInt(value) || 0;

  data.baseDifficulty = Number.isNaN(parseInt(formData.baseDifficulty)) ? -1 : parseInt(formData.baseDifficulty);
  data.pool = formData.pool || "Pool";
  data.easedOrHindered = formData.easedOrHindered;
  for (const field of ["skillLevel", "assets", "effortToEase", "effortOtherUses", "damage", "effortDamage", "freeEffort", "difficultyModifier", "bonus", "poolPointCost"]) {
    data[field] = number(formData[field]);
  }
  data.damagePerLOE = number(formData.damagePerLOE) || 3;
  data.moreRolls = Boolean(formData.moreRolls);
  data.effortTotal = data.effortToEase + data.effortOtherUses + data.effortDamage - data.freeEffort;
}

async function enableMultiRoll(actor, data) {
  let pool = actor.system.pools;
  let totalCostArray = summaryTotalCost(actor, data, data.teen);

  let oldEffortModifier = actor.getFlag("cyphersystem", "multiRoll.modifiers.effort") || 0;
  let oldMightEdgeModifier = actor.getFlag("cyphersystem", "multiRoll.modifiers.might.edge") || 0;
  let oldSpeedEdgeModifier = actor.getFlag("cyphersystem", "multiRoll.modifiers.speed.edge") || 0;
  let oldIntellectEdgeModifier =
    actor.getFlag("cyphersystem", "multiRoll.modifiers.intellect.edge") || 0;

  let mightCost = data.pool == "Might" ? totalCostArray[2] : 0;
  let speedCost = data.pool == "Speed" ? totalCostArray[2] : 0;
  let intellectCost = data.pool == "Intellect" ? totalCostArray[2] : 0;

  let effortModifier = Math.max(data.effortTotal, 0) * -1;
  let mightEdgeModifier = Math.min(actor.system.pools.might.edge, mightCost) * -1;
  let speedEdgeModifier = Math.min(actor.system.pools.speed.edge, speedCost) * -1;
  let intellectEdgeModifier = Math.min(actor.system.pools.intellect.edge, intellectCost) * -1;

  await actor.update({
    "system.basic.effort": actor.system.basic.effort + effortModifier,
    "system.pools.might.edge": pool.might.edge + mightEdgeModifier,
    "system.pools.speed.edge": pool.speed.edge + speedEdgeModifier,
    "system.pools.intellect.edge": pool.intellect.edge + intellectEdgeModifier,
    "flags.cyphersystem.multiRoll.active": true,
    "flags.cyphersystem.multiRoll.modifiers.effort": oldEffortModifier + effortModifier,
    "flags.cyphersystem.multiRoll.modifiers.might.edge": oldMightEdgeModifier + mightEdgeModifier,
    "flags.cyphersystem.multiRoll.modifiers.speed.edge": oldSpeedEdgeModifier + speedEdgeModifier,
    "flags.cyphersystem.multiRoll.modifiers.intellect.edge":
      oldIntellectEdgeModifier + intellectEdgeModifier
  });
}

export async function disableMultiRoll(actor) {
  let pool = actor.system.pools;

  let oldEffortModifier = actor.getFlag("cyphersystem", "multiRoll.modifiers.effort") || 0;
  let oldMightEdgeModifier = actor.getFlag("cyphersystem", "multiRoll.modifiers.might.edge") || 0;
  let oldSpeedEdgeModifier = actor.getFlag("cyphersystem", "multiRoll.modifiers.speed.edge") || 0;
  let oldIntellectEdgeModifier =
    actor.getFlag("cyphersystem", "multiRoll.modifiers.intellect.edge") || 0;

  await actor.update({
    "system.basic.effort": actor.system.basic.effort - oldEffortModifier,
    "system.pools.might.edge": pool.might.edge - oldMightEdgeModifier,
    "system.pools.speed.edge": pool.speed.edge - oldSpeedEdgeModifier,
    "system.pools.intellect.edge": pool.intellect.edge - oldIntellectEdgeModifier,
    "flags.cyphersystem.multiRoll.active": false,
    "flags.cyphersystem.multiRoll.modifiers.effort": 0,
    "flags.cyphersystem.multiRoll.modifiers.might.edge": 0,
    "flags.cyphersystem.multiRoll.modifiers.speed.edge": 0,
    "flags.cyphersystem.multiRoll.modifiers.intellect.edge": 0
  });
}

function summaryFinalDifficulty(data) {
  let difficultyModifier =
    data.easedOrHindered == "hindered" ? data.difficultyModifier * -1 : data.difficultyModifier;
  let sum =
    data.skillLevel + data.assets + data.effortToEase + difficultyModifier - data.stressModifier - data.woundHindered - data.armorHindered;
  let finalDifficulty = useEffectiveDifficulty(data.baseDifficulty)
    ? parseInt(data.baseDifficulty)
    : Math.max(parseInt(data.baseDifficulty) - sum, 0);
  let targetNumber = finalDifficulty * 3;
  let finalDifficultyString =
    data.baseDifficulty >= 0
      ? game.i18n.localize("CYPHERSYSTEM.FinalDifficulty") +
      ": " +
      finalDifficulty +
      " (" +
      targetNumber +
      ")" +
      "."
      : "";

  return finalDifficultyString;
}

function summaryStressLevels(data) {
  let stressLevelString = "";

  if (data.stressModifier == 1) {
    stressLevelString =
      game.i18n.localize("CYPHERSYSTEM.Stress") +
      ": " +
      game.i18n.localize("CYPHERSYSTEM.TaskHinderedByStep");
  } else if (data.stressModifier >= 2) {
    stressLevelString =
      game.i18n.localize("CYPHERSYSTEM.Stress") +
      ": " +
      game.i18n.format("CYPHERSYSTEM.TaskHinderedBySteps", { amount: data.stressModifier });
  }

  return stressLevelString;
}

function summaryTaskModified(data) {
  let difficultyModifier =
    data.easedOrHindered == "hindered" ? data.difficultyModifier * -1 : data.difficultyModifier;

  let sum =
    data.skillLevel + data.assets + data.effortToEase + difficultyModifier - data.stressModifier - data.woundHindered - data.armorHindered;

  let taskModifiedString = "";

  if (sum <= -2) {
    taskModifiedString = game.i18n.format("CYPHERSYSTEM.TaskHinderedBySteps", {
      amount: Math.abs(sum)
    });
  } else if (sum == -1) {
    taskModifiedString = game.i18n.localize("CYPHERSYSTEM.TaskHinderedByStep");
  } else if (sum == 0) {
    taskModifiedString = game.i18n.localize("CYPHERSYSTEM.TaskUnmodified");
  } else if (sum == 1) {
    taskModifiedString = game.i18n.localize("CYPHERSYSTEM.TaskEasedByStep");
  } else if (sum >= 2) {
    taskModifiedString = game.i18n.format("CYPHERSYSTEM.TaskEasedBySteps", { amount: sum });
  }

  return taskModifiedString;
}

function summaryTotalCost(actor, data, teen) {
  let armorCost = data.pool == "Speed" ? speedEffortCost(actor, teen) : 0;
  let impairedCost = isImpaired(actor, teen) ? 1 : 0;

  let edge = 0;
  if (!teen) {
    if (data.pool == "Might") edge = actor.system.pools.might.edge;
    if (data.pool == "Speed") edge = actor.system.pools.speed.edge;
    if (data.pool == "Intellect") edge = actor.system.pools.intellect.edge;
  } else {
    if (data.pool == "Might") edge = actor.system.teen.pools.might.edge;
    if (data.pool == "Speed") edge = actor.system.teen.pools.speed.edge;
    if (data.pool == "Intellect") edge = actor.system.teen.pools.intellect.edge;
  }

  let firstLOECosts2Points = game.settings.get("cyphersystem", "FirstLOECosts2Points") ? 0 : 1;
  let effortCost =
    firstLOECosts2Points + data.effortTotal * 2 + data.effortTotal * armorCost + data.effortTotal * impairedCost;

  let costWithoutEdge =
    data.effortTotal >= 1 ? data.poolPointCost + effortCost : data.poolPointCost;

  let totalCost = costWithoutEdge - edge;
  if (totalCost < 0) totalCost = 0;

  return [totalCost, pointsText(totalCost, data.pool), costWithoutEdge];
}

// For example "2 Speed points"
function pointsText(amount, pool) {
  const name = (pool == "Pool") ? "AnyPool" : pool;
  return amount + " " + game.i18n.localize(`CYPHERSYSTEM.${name}${amount == 1 ? "Point" : "Points"}`);
}

export function summaryCheckEffort(actor, data) {
  let tooMuchEffortString = "";

  if (data.effortApplied > 6) {
    tooMuchEffortString = game.i18n.localize("CYPHERSYSTEM.SpendTooMuchEffort");
  } else if (!data.ultimateDamage && data.effortTotal > actor.system.basic.effort) {
    tooMuchEffortString = game.i18n.localize("CYPHERSYSTEM.SpendTooMuchEffort");
  } else if (data.ultimateDamage && data.effortUltimateDamageTotal > Math.min(actor.system.basic.effort, 6)) {
    tooMuchEffortString = game.i18n.localize("CYPHERSYSTEM.SpendTooMuchEffort");
  }

  return tooMuchEffortString;
}

function summaryMacro(data) {
  let summaryMacroString = "";

  if (data.macroUuid) {
    let macro = fromUuidSync(data.macroUuid);
    summaryMacroString = game.i18n.format("CYPHERSYSTEM.MacroUsed", { macro: macro.name });
  }

  return summaryMacroString;
}

function summaryUltimateDamage(data) {
  let ultimateDamageString = "";

  if (data.ultimateDamage && data.totalDamage > 0) {
    ultimateDamageString = game.i18n.localize("CYPHERSYSTEM.UltimateDamageUsed");
  }

  return ultimateDamageString;
}
