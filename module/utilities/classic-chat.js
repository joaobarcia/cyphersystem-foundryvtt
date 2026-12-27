/**
 * The chat messages of the Classic UI
 */

import {htmlEscape} from "./html-escape.js";
import {useEffectiveDifficulty} from "./roll-engine/roll-engine-main.js";

/* -------------------------------------------- */
/*  Rolls                                       */
/* -------------------------------------------- */

export async function classicRollCard(actor, data, success, initiativeResult) {
  // Get show details setting
  let showDetails = game.settings.get("cyphersystem", "showRollDetails");

  // Title and description
  let title = (data.title) ? `<b>` + data.title + `</b><br>` : `<b>` + game.i18n.localize("CYPHERSYSTEM.StatRoll") + `</b>`;
  let itemDescription = "";
  let itemDescriptionInfo = "";
  if (actor.items.get(data.itemID)) {
    let item = actor.items.get(data.itemID);

    itemDescription = (item.system.description) ? `<img class="description-image-chat" src="${item.img}" width="50" height="50"/>` + await foundry.applications.ux.TextEditor.implementation.enrichHTML(item.system.description, {async: true, relativeTo: item}) : `<img class="description-image-chat" src="${item.img}" width="50" height="50"/>`;

    let styleDescriptionHidden = `<div style="display: none" class="chat-card-item-description">`;
    let styleDescriptionShow = `<div class="chat-card-item-description expanded">`;
    let styleDescription = (game.settings.get("cyphersystem", "alwaysShowDescriptionOnRoll")) ? styleDescriptionShow : styleDescriptionHidden;

    itemDescriptionInfo = styleDescription + `<div style="min-height: 50px">` + itemDescription + `</div></div>`;

    title = `<a class="chat-description"><b>` + title + `</a></b>`;
  }

  // --- Difficulty block

  // Base difficulty
  let baseDifficultyInfo = (useEffectiveDifficulty(data.baseDifficulty) == false && data.baseDifficulty >= 0) ? game.i18n.localize("CYPHERSYSTEM.BaseDifficulty") + ": " + data.baseDifficulty + "<br>" : "";

  // Steps eased/hindered
  let modifiedBy = "";
  if (data.difficultyModifierTotal != 0) {
    if (data.difficultyModifierTotal > 1) {
      modifiedBy = game.i18n.format("CYPHERSYSTEM.EasedBySteps", {amount: data.difficultyModifierTotal});
    } else if (data.difficultyModifierTotal == 1) {
      modifiedBy = game.i18n.localize("CYPHERSYSTEM.Eased");
    } else if (data.difficultyModifierTotal == -1) {
      modifiedBy = game.i18n.localize("CYPHERSYSTEM.Hindered");
    } else if (data.difficultyModifierTotal < -1) {
      modifiedBy = game.i18n.format("CYPHERSYSTEM.HinderedBySteps", {amount: Math.abs(data.difficultyModifierTotal)});
    }
  }

  // Final task difficulty
  let taskDifficulty = game.i18n.localize("CYPHERSYSTEM.TaskUnmodifiedChat");
  if (data.baseDifficulty >= 0 && data.finalDifficulty >= 0) {
    taskDifficulty = game.i18n.localize("CYPHERSYSTEM.Difficulty") + ": " + data.finalDifficulty + " (" + Math.max(0, data.finalDifficulty * 3) + ")";
  } else if (modifiedBy) {
    taskDifficulty = modifiedBy;
  };

  // Skill information
  let skillRating = {
    "-1": `${game.i18n.localize("CYPHERSYSTEM.SkillLevel")}: ${game.i18n.localize("CYPHERSYSTEM.Inability")}<br>`,
    "0": `${game.i18n.localize("CYPHERSYSTEM.SkillLevel")}: ${game.i18n.localize("CYPHERSYSTEM.Practiced")}<br>`,
    "1": `${game.i18n.localize("CYPHERSYSTEM.SkillLevel")}: ${game.i18n.localize("CYPHERSYSTEM.Trained")}<br>`,
    "2": `${game.i18n.localize("CYPHERSYSTEM.SkillLevel")}: ${game.i18n.localize("CYPHERSYSTEM.Specialized")}<br>`,
    "3": `${game.i18n.localize("CYPHERSYSTEM.SkillLevel")}: ${game.i18n.localize("CYPHERSYSTEM.Expert")}<br>`
  };
  let skillInfo = (skillRating[data.skillLevel] || skillRating[0]);

  // Asset information
  let assetsInfo = `${game.i18n.localize("CYPHERSYSTEM.Assets")}: ${data.assets}<br>`;

  // effortToEase information
  let effortToEaseInfo = (data.effortToEase != 1) ?
    `${game.i18n.localize("CYPHERSYSTEM.Effort")}: ${data.effortToEase} ${game.i18n.localize("CYPHERSYSTEM.levels")}<br>` :
    `${game.i18n.localize("CYPHERSYSTEM.Effort")}: ${data.effortToEase} ${game.i18n.localize("CYPHERSYSTEM.level")}<br>`;

  // Stress information
  let stressInfo = "";

  if (actor.system.settings.combat.stress.active && data.stressModifier == 1) {
    stressInfo = `${game.i18n.localize("CYPHERSYSTEM.Stress")}: ${data.stressModifier} ${game.i18n.localize("CYPHERSYSTEM.level")}<br>`;
  } else if (actor.system.settings.combat.stress.active && data.stressModifier >= 2) {
    stressInfo = `${game.i18n.localize("CYPHERSYSTEM.Stress")}: ${data.stressModifier} ${game.i18n.localize("CYPHERSYSTEM.levels")}<br>`;
  }

  // Additional step(s) information
  let difficultyInfo = "";
  if (data.easedOrHindered == "eased") {
    if (data.difficultyModifier > 1) {
      difficultyInfo = `${game.i18n.format("CYPHERSYSTEM.EasedByExtraSteps", {amount: data.difficultyModifier})}<br>`;
    } else if (data.difficultyModifier == 1) {
      difficultyInfo = `${game.i18n.localize("CYPHERSYSTEM.EasedByExtraStep")}<br>`;
    } else if (data.difficultyModifier < -1) {
      difficultyInfo = `${game.i18n.format("CYPHERSYSTEM.HinderedByExtraSteps", {amount: Math.abs(data.difficultyModifier)})}<br>`;
    } else if (data.difficultyModifier == -1) {
      difficultyInfo = `${game.i18n.localize("CYPHERSYSTEM.HinderedByExtraStep")}<br>`;
    }
  } else if (data.easedOrHindered == "hindered") {
    if (data.difficultyModifier < -1) {
      difficultyInfo = `${game.i18n.format("CYPHERSYSTEM.EasedByExtraSteps", {amount: data.difficultyModifier})}<br>`;
    } else if (data.difficultyModifier == -1) {
      difficultyInfo = `${game.i18n.localize("CYPHERSYSTEM.EasedByExtraStep")}<br>`;
    } else if (data.difficultyModifier > 1) {
      difficultyInfo = `${game.i18n.format("CYPHERSYSTEM.HinderedByExtraSteps", {amount: Math.abs(data.difficultyModifier)})}<br>`;
    } else if (data.difficultyModifier == 1) {
      difficultyInfo = `${game.i18n.localize("CYPHERSYSTEM.HinderedByExtraStep")}<br>`;
    }
  }

  // Details style
  let styleDifficultyDetailsHidden = `<div class="roll-result-difficulty-details" style="display: none">`;
  let styleDifficultyDetailsExpanded = `<div class="roll-result-difficulty-details expanded">`;
  let styleDifficultyDetails = (showDetails) ? styleDifficultyDetailsExpanded : styleDifficultyDetailsHidden;

  let difficultyDetailsInfo = styleDifficultyDetails + baseDifficultyInfo + skillInfo + assetsInfo + effortToEaseInfo + stressInfo + difficultyInfo + `</div>`;

  // Create block
  let difficultyBlock = `<div class="roll-result-box"><b><a class="roll-result-difficulty">` + taskDifficulty + `</a></b><br>` + difficultyDetailsInfo + `</div>`;

  if (data.skipRoll || taskDifficulty == "") {
    difficultyBlock = "";
  }

  // --- Damage block

  // Base damage
  let baseDamageInfo = (data.damage == 1) ?
    game.i18n.format("CYPHERSYSTEM.BaseDamagePoint", {baseDamage: data.damage}) + "<br>" :
    game.i18n.format("CYPHERSYSTEM.BaseDamagePoints", {baseDamage: data.damage}) + "<br>";

  // Effect damage
  let effectDamageInfo = (data.damageEffect == 1) ?
    game.i18n.format("CYPHERSYSTEM.EffectDamagePoint", {baseDamage: data.damageEffect}) + "<br>" :
    game.i18n.format("CYPHERSYSTEM.EffectDamagePoints", {baseDamage: data.damageEffect}) + "<br>";

  // Damage information
  let damageInfo = "";
  if (data.totalDamage == 1 && data.damageEffect == 0) {
    damageInfo = game.i18n.format("CYPHERSYSTEM.DamageInflictedPoint", {totalDamage: data.totalDamage});
  } else if (data.totalDamage >= 2 && data.damageEffect == 0) {
    damageInfo = game.i18n.format("CYPHERSYSTEM.DamageInflictedPoints", {totalDamage: data.totalDamage});
  } else if (data.totalDamage > 0 && data.damageEffect >= 1 && data.damageEffect <= 2) {
    damageInfo = game.i18n.format("CYPHERSYSTEM.DamageInflictedPoints", {totalDamage: data.damageWithEffect});
  } else if (data.totalDamage > 0 && data.damageEffect >= 3) {
    damageInfo = game.i18n.format("CYPHERSYSTEM.DamageWithEffectInfo", {totalDamage: data.totalDamage, damageWithEffect: data.damageWithEffect});
  }

  // Effort information
  let effortDamageInfo = "";
  if (data.damageEffort == 1) {
    effortDamageInfo = `${game.i18n.localize("CYPHERSYSTEM.Effort")}: ${data.damageEffort} ${game.i18n.localize("CYPHERSYSTEM.point")}<br>`;
  } else {
    effortDamageInfo = `${game.i18n.localize("CYPHERSYSTEM.Effort")}: ${data.damageEffort} ${game.i18n.localize("CYPHERSYSTEM.points")}<br>`;
  }

  // Details style
  let styleDamageDetailsHidden = `<div class="roll-result-damage-details" style="display: none">`;
  let styleDamageDetailsExpanded = `<div class="roll-result-damage-details expanded">`;
  let styleDamageDetails = (showDetails) ? styleDamageDetailsExpanded : styleDamageDetailsHidden;

  let damageDetailsInfo = styleDamageDetails + baseDamageInfo + effectDamageInfo + effortDamageInfo + `</div>`;

  // Create block
  let damageInfoBlock = "";
  if (damageInfo != "") {
    damageInfoBlock = `<div class="roll-result-box"><b><a class="roll-result-damage">` + damageInfo + `</a></b><br>` + damageDetailsInfo + `</div>`;
  }

  // --- Cost info block

  // Cost information
  let poolCostInfo = {
    "Might": function () {
      return (data.poolPointCost != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.points")}` :
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.point")}`;
    },
    "Speed": function () {
      return (data.poolPointCost != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.points")}` :
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.point")}`;
    },
    "Intellect": function () {
      return (data.poolPointCost != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.points")}` :
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.point")}`;
    },
    "Pool": function () {
      return (data.poolPointCost != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.points")}` :
        `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost} ${game.i18n.localize("CYPHERSYSTEM.point")}`;
    },
    "XP": function () {
      return `${game.i18n.localize("CYPHERSYSTEM.BaseCost")}: ${data.poolPointCost}  ${game.i18n.localize("CYPHERSYSTEM.XP")}`;
    }
  };

  let costTotalInfo = {
    "Might": function () {
      return (data.costTotal != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.MightPoints")}` :
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.MightPoint")}`;
    },
    "Speed": function () {
      return (data.costTotal != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.SpeedPoints")}` :
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.SpeedPoint")}`;
    },
    "Intellect": function () {
      return (data.costTotal != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.IntellectPoints")}` :
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.IntellectPoint")}`;
    },
    "Pool": function () {
      return (data.costTotal != 1) ?
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.AnyPoolPoints")}` :
        `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.AnyPoolPoint")}`;
    },
    "XP": function () {
      return `${game.i18n.localize("CYPHERSYSTEM.Cost")}: ${data.costTotal} ${game.i18n.localize("CYPHERSYSTEM.XP")}`;
    }
  };

  // Effort info
  let effortCost = data.costCalculated - data.poolPointCost;
  let effortInfo = (data.costCalculated == 1) ?
    `${game.i18n.localize("CYPHERSYSTEM.Effort")}: ${effortCost} ${game.i18n.localize("CYPHERSYSTEM.point")}<br>` :
    `${game.i18n.localize("CYPHERSYSTEM.Effort")}: ${effortCost} ${game.i18n.localize("CYPHERSYSTEM.points")}<br>`;

  // Edge info
  let edgeInfo = `${game.i18n.localize("CYPHERSYSTEM.Edge")}: ${data.edge}`;

  // Details style
  let styleCostDetailsHidden = `<div class="roll-result-cost-details" style="display: none">`;
  let styleCostDetailsExpanded = `<div class="roll-result-cost-details expanded">`;
  let styleCostDetails = (showDetails) ? styleCostDetailsExpanded : styleCostDetailsHidden;

  let poolCostInfoString = poolCostInfo[data.pool]() + "<br>";
  let costTotalInfoString = costTotalInfo[data.pool]();

  let costDetailsInfo = styleCostDetails + poolCostInfoString + effortInfo + edgeInfo + `</div>`;

  let costInfoBlock = "";
  if (data.poolPointCost != 0 || data.costCalculated != 0) {
    costInfoBlock = `<div class="roll-result-box"><b><a class="roll-result-cost">` + costTotalInfoString + `</a></b>` + costDetailsInfo + `</div>`;
  }

  // --- Roll result block

  // Determine result with bonus/penalty
  let advantageInfo = (data.advantage > 0) ? " + 3" : "";
  let operator = (data.bonus < 0) ? "-" : "+";
  let bonusInfo = (data.bonus != 0 && data.bonus != "") ? " " + operator + " " + Math.abs(data.bonus) : "";
  let resultInfo = (bonusInfo || advantageInfo) ? "<span class='roll-result'>" + game.i18n.localize("CYPHERSYSTEM.Result") + ": " + data.rollTotal + " [" + data.roll.total + bonusInfo + advantageInfo + "]" + "</span><br>" : "";

  // Determine special effect
  let effect = "";
  let boxColor = "";

  if (data.roll.total == 17 && !data.impairedStatus && data.totalDamage >= 1) {
    effect = "<br><span class='roll-effect effect1718'>" + game.i18n.localize("CYPHERSYSTEM.OneDamage") + "</span>";
    boxColor = "box1718";
  } else if (data.roll.total == 18 && !data.impairedStatus && data.totalDamage >= 1) {
    effect = "<br><span class='roll-effect effect1718'>" + game.i18n.localize("CYPHERSYSTEM.TwoDamage") + "</span>";
    boxColor = "box1718";
  } else if (data.roll.total == 19 && !data.impairedStatus && data.totalDamage >= 1) {
    effect = "<br><span class='roll-effect effect1920'>" + game.i18n.localize("CYPHERSYSTEM.DamageOrMinorEffectRoll") + "</span>";
    boxColor = "box1920";
  } else if (data.roll.total == 19 && !data.impairedStatus && data.totalDamage <= 0) {
    effect = "<br><span class='roll-effect effect1920'>" + game.i18n.localize("CYPHERSYSTEM.MinorEffectRoll") + "</span>";
    boxColor = "box1920";
  } else if (data.roll.total == 20 && !data.impairedStatus && data.totalDamage >= 1) {
    effect = "<br><span class='roll-effect effect1920'>" + game.i18n.localize("CYPHERSYSTEM.DamageOrMajorEffectRoll") + "</span>";
    boxColor = "box1920";
  } else if (data.roll.total == 20 && !data.impairedStatus && data.totalDamage <= 0) {
    effect = "<br><span class='roll-effect effect1920'>" + game.i18n.localize("CYPHERSYSTEM.MajorEffectRoll") + "</span>";
    boxColor = "box1920";
  } else if ([17, 18, 19, 20].includes(data.roll.total) && data.impairedStatus && data.totalDamage >= 1) {
    effect = "<br><span class='roll-effect effect1718'>" + game.i18n.localize("CYPHERSYSTEM.OneDamage") + "</span>";
    boxColor = "box1718";
  } else if (data.roll.total == 1) {
    boxColor = "box1";
  }

  let gmiEffect = "";
  if (data.roll.total <= data.gmiRange) {
    gmiEffect = "<br><span class='roll-effect intrusion'>" + game.i18n.localize("CYPHERSYSTEM.GMIntrusion") + "</span>";
    boxColor = "box1";
  }

  // Create multi roll
  let multiRollInfo = (actor.getFlag("cyphersystem", "multiRoll.active")) ? "<div class='multi-roll-active'>" + game.i18n.localize("CYPHERSYSTEM.MultiRoll") + "</div>" : "";

  // Create reroll info
  let rerollInfo = "";

  if (data.reroll) {
    if (data.advantage) {
      rerollInfo = "<div>" + game.i18n.localize("CYPHERSYSTEM.RerollWithAdvantage") + "</div>";
    } else {
      rerollInfo = "<div>" + game.i18n.localize("CYPHERSYSTEM.Reroll") + "</div>";
    }
  }

  // Create beatenDifficulty
  let beatenDifficulty = "<span class='roll-difficulty'>" + game.i18n.localize("CYPHERSYSTEM.RollBeatDifficulty") + " " + data.difficultyResult + "</span>";

  // Add initiative result
  let initiativeInfo = (data.initiativeRoll) ? "<br><span class='roll-initiative'>" + game.i18n.localize("CYPHERSYSTEM.Initiative") + ": " + initiativeResult + "</span > " : "";

  // Create success info
  let successInfo = "";
  if (success !== undefined) {
    successInfo = (success) ? "<br><span class='roll-effect effect1920'>" + game.i18n.localize("CYPHERSYSTEM.Success") + "</span>" : "<br><span class='roll-effect intrusion'>" + game.i18n.localize("CYPHERSYSTEM.Failure") + "</span>";
  };

  // Create info block
  let info = difficultyBlock + costInfoBlock + damageInfoBlock;

  // Add reroll button
  let actorUuid = (actor) ? actor.uuid : "";
  let dataString = htmlEscape(JSON.stringify(data));
  let reRollButton = ` <a class='reroll-stat' title='${game.i18n.localize("CYPHERSYSTEM.RerollHint")}' data-user='${game.user.id}' data-data='${dataString}'><i class="fa-item fas fa-dice-d20"></i></a>`;

  // Add regain points button
  let regainPointsButton = "";
  if (data.costTotal > 0 && data.roll.total == 20 && ["Might", "Speed", "Intellect"].includes(data.pool)) {
    regainPointsButton = `<a class='regain-points' title='${game.i18n.localize("CYPHERSYSTEM.RegainPoints")}' data-user='${game.user.id}' data-actor-uuid='${actorUuid}' data-cost='${data.costTotal}' data-pool='${data.pool}' data-teen='${data.teen}'><i class="fa-item fas fa-coins"></i></a>`;
  }

  // Put buttons together
  let chatButtons = `<div class="chat-card-buttons" data-actor-uuid="${actorUuid}">` + regainPointsButton + reRollButton + `</div>`;

  // HR if info
  let infoHR = (info) ? "<hr class='roll-result-hr'>" : "";

  // Put it all together into the chat flavor
  let flavor = "<div class='roll-flavor'><div class='roll-result-box'>" + title + rerollInfo + multiRollInfo + itemDescriptionInfo + "</div><hr class='roll-result-hr'>" + info + infoHR + `<div class='roll-result-box ${boxColor}'>` + resultInfo + beatenDifficulty + initiativeInfo + successInfo + effect + gmiEffect + "</div>" + chatButtons + "</div>";

  if (data.skipRoll) {
    return "<div class='roll-flavor'><div class='roll-result-box'>" + title + itemDescriptionInfo + "</div>" + infoHR + info + "</div>";
  }
  return flavor;
}

export function classicSelectedTokenRoll(title, data, roll) {
  const difficulty = Math.max(0, Math.floor(roll.total / 3));

  let modifiedBy = "";
  if (data.difficultyModifier != 0) {
    if (data.difficultyModifier > 1) {
      modifiedBy = game.i18n.format("CYPHERSYSTEM.EasedBySteps", {
        amount: data.difficultyModifier
      });
    } else if (data.difficultyModifier == 1) {
      modifiedBy = game.i18n.localize("CYPHERSYSTEM.Eased");
    } else if (data.difficultyModifier == -1) {
      modifiedBy = game.i18n.localize("CYPHERSYSTEM.Hindered");
    } else if (data.difficultyModifier < -1) {
      modifiedBy = game.i18n.format("CYPHERSYSTEM.HinderedBySteps", {
        amount: Math.abs(data.difficultyModifier)
      });
    }
  }

  let easedOrHinderedInfo = "";
  let finalDifficulty = data.baseDifficulty - data.difficultyModifier;
  let taskDifficulty = !useEffectiveDifficulty(data.baseDifficulty)
    ? "<br>" +
    game.i18n.localize("CYPHERSYSTEM.FinalDifficulty") +
    ": " +
    finalDifficulty +
    " (" +
    Math.max(0, finalDifficulty * 3) +
    ")"
    : "";
  if (modifiedBy) {
    easedOrHinderedInfo = modifiedBy + taskDifficulty + "<hr class='hr-chat'>";
  }

  // Create difficulty info
  let baseDifficultyInfo =
    data.baseDifficulty >= 0
      ? "<br>" +
      game.i18n.localize("CYPHERSYSTEM.BaseDifficulty") +
      ": " +
      data.baseDifficulty +
      " (" +
      Math.max(0, data.baseDifficulty * 3) +
      ")"
      : "";

  // Create beatenDifficulty info
  let beatenDifficulty = roll.total < 0 ? Math.ceil(roll.total / 3) : Math.floor(roll.total / 3);

  if (useEffectiveDifficulty(data.baseDifficulty)) {
    let operator = data.difficultyModifier < 0 ? "-" : "+";
    let effectiveDifficulty = beatenDifficulty + data.difficultyModifier;
    if (effectiveDifficulty < 0) effectiveDifficulty = 0;
    var difficultyResult =
      effectiveDifficulty +
      " [" +
      beatenDifficulty +
      operator +
      Math.abs(data.difficultyModifier) +
      "]";
  } else {
    if (beatenDifficulty < 0) beatenDifficulty = 0;
    var difficultyResult = beatenDifficulty + " (" + beatenDifficulty * 3 + ")";
  }

  let beatenDifficultyInfo =
    "<span class='roll-difficulty'>" +
    game.i18n.localize("CYPHERSYSTEM.RollBeatDifficulty") +
    " " +
    difficultyResult +
    "</span>";

  // Create success info
  let successInfo = "";
  if (data.baseDifficulty >= 0) {
    let difficultyBeaten = difficulty;
    successInfo =
      difficultyBeaten >= finalDifficulty
        ? "<br><span class='roll-effect effect1920'>" +
        game.i18n.localize("CYPHERSYSTEM.Success") +
        "</span>"
        : "<br><span class='roll-effect intrusion'>" +
        game.i18n.localize("CYPHERSYSTEM.Failure") +
        "</span>";
  }

  return "<div class='roll-flavor'>" +
    title +
    baseDifficultyInfo +
    "<hr class='hr-chat'>" +
    easedOrHinderedInfo +
    beatenDifficultyInfo +
    successInfo +
    "</div>";
}

export function classicDiceRoll(dice) {
  let reRollButton = `<div class="chat-card-buttons"><a class="reroll-dice-roll" title="${game.i18n.localize("CYPHERSYSTEM.Reroll")}" data-dice="${dice}" data-user="${game.user.id}"><i class="fa-item fas fa-dice-d20"></i></a></div>`;
  return "<div class='roll-flavor'><b>" + dice + " " + game.i18n.localize("CYPHERSYSTEM.Roll") + "</b>" + reRollButton + "</div>";
}

export function classicRecovery(actor, dice, recoveryUsed) {
  let reRollButton = `<div style="text-align: right"><a class="reroll-recovery" data-dice="${dice}" data-user="${game.user.id}" data-actor-uuid="${actor.uuid}"><i class="fa-item fas fa-dice-d20"></i></a></div>`;
  return game.i18n.format("CYPHERSYSTEM.UseARecoveryRoll", {name: actor.name, recoveryUsed: recoveryUsed}) + reRollButton;
}

/* -------------------------------------------- */
/*  Other messages                              */
/* -------------------------------------------- */

export function classicMarkItemIdentified(actor, item) {
  let content = game.i18n.format("CYPHERSYSTEM.PCAskingForIdentification", {actor: actor.name}) + `<div class='chat-card-buttons'><a class='confirm' data-item='${item._id}' data-actor='${actor.id}'><i class="fa-item fas fa-check"></i> ${game.i18n.localize("CYPHERSYSTEM.Confirm")}</a></div>`;

  return content;
}

export function classicAskForIntrusion(actor, actorId) {
  let refuseButton = (actor.system.basic.xp > 0) ? ` | <a class='refuse-intrusion ' data-actor='${actorId}'><i class="fa-item fas fa-times"></i> ${game.i18n.localize("CYPHERSYSTEM.Refuse")}</a>` : "";

  let content = game.i18n.format("CYPHERSYSTEM.ProposingIntrusion", {actor: actor.name}) + `<div class='chat-card-buttons' data-actor='${actorId}'><a class='accept-intrusion' data-actor='${actorId}'><i class="fa-item fas fa-check"></i> ${game.i18n.localize("CYPHERSYSTEM.Accept")}</a>` + refuseButton + "</div>";

  return content;
}

export function classicIntrusionAccepted(actor, selectedActorId) {
  let selectedActor = game.actors.get(selectedActorId);
  let content = (selectedActorId) ? game.i18n.format("CYPHERSYSTEM.IntrusionAcceptedAndGaveXP", {actor: actor.name, selectedActor: selectedActor.name}) : game.i18n.format("CYPHERSYSTEM.IntrusionAccepted", {actor: actor.name});

  return content;
}

export function classicIntrusionRefused(actor) {
  let content = game.i18n.format("CYPHERSYSTEM.IntrusionRefused", {actor: actor.name});

  return content;
}

export function classicRegainPoints(actor, cost, pool, teen) {
  pool = pool.toLowerCase();

  let name = (teen) ? actor.system.teen.basic.name : actor.name;

  let poolPoints = "";
  if (pool == "might") {
    poolPoints = (cost == 1) ? game.i18n.localize("CYPHERSYSTEM.MightPoint") : game.i18n.localize("CYPHERSYSTEM.MightPoints");
  }
  if (pool == "speed") {
    poolPoints = (cost == 1) ? game.i18n.localize("CYPHERSYSTEM.SpeedPoint") : game.i18n.localize("CYPHERSYSTEM.SpeedPoints");
  }
  if (pool == "intellect") {
    poolPoints = (cost == 1) ? game.i18n.localize("CYPHERSYSTEM.IntellectPoint") : game.i18n.localize("CYPHERSYSTEM.IntellectPoints");
  }

  let content = game.i18n.format("CYPHERSYSTEM.RegainedPoints", {actor: name, cost: cost, poolPoints: poolPoints});

  return content;
}

export function classicItem(item) {
  let brackets = "";
  let description = `<hr style="margin:3px 0;"><img class="description-image-chat" src="${item.img}" width="50" height="50"/>` + item.system.description;
  let points = "";
  let notes = "";
  let name = item.name;
  if (item.system.basic.notes != "") notes = ", " + item.system.basic.notes;
  if (item.type == "skill") {
    brackets = " (" + item.system.basic.rating + ")";
  } else if (item.type == "power-shift") {
    brackets = " (" + item.system.basic.shifts + " " + game.i18n.localize("CYPHERSYSTEM.Shifts") + ")";
  } else if (item.type == "ability") {
    points = (item.system.basic.cost == "1") ? " " + game.i18n.localize("CYPHERSYSTEM.point") : " " + game.i18n.localize("CYPHERSYSTEM.points");
    if (item.system.basic.cost != 0 && item.system.basic.cost != 0) brackets = " (" + item.system.basic.cost + " " + item.system.basic.pool + points + ")";
  } else if (item.type == "attack") {
    points = (item.system.basic.damage == 1) ? " " + game.i18n.localize("CYPHERSYSTEM.PointOfDamage") : " " + game.i18n.localize("CYPHERSYSTEM.PointsOfDamage");
    let damage = ", " + item.system.basic.damage + " " + points;
    let attackType = item.system.basic.type;
    let range = "";
    if (item.system.basic.range != "") range = ", " + item.system.basic.range;
    brackets = " (" + attackType + damage + range + notes + ")";
  } else if (item.type == "armor") {
    brackets = " (" + item.system.basic.type + notes + ")";
  } else if (item.type == "lasting-damage") {
    let permanent = "";
    if (item.system.basic.type == "Permanent") permanent = ", " + game.i18n.localize("CYPHERSYSTEM.permanent");
    brackets = " (" + item.system.basic.pool + permanent + ")";
  } else {
    if (item.system.basic.level) brackets = " (" + game.i18n.localize("CYPHERSYSTEM.level") + " " + item.system.basic.level + ")";
  }
  return "<b>" + item.type.capitalize() + ": " + name + "</b>" + brackets + description;
}

// Message of a macro that uses up something, such as ammo or XP
export function classicMacro(name, info) {
  return "<div class='roll-flavor'><div class='roll-result-box'><b>" + name + "</b></div><hr class='roll-result-hr'>" + `<div class="roll-result-box">${info}</div>` + "</div>";
}

export function classicAdditionalPoolCost(totalCost, baseCost, edge, label) {
  const totalKey = (totalCost == 1) ? "CYPHERSYSTEM.CostTotalFourthPoolPoint" : "CYPHERSYSTEM.CostTotalFourthPoolPoints";
  const baseKey = (baseCost == 1) ? "CYPHERSYSTEM.FourthPoolBaseCostPoint" : "CYPHERSYSTEM.FourthPoolBaseCostPoints";
  const edgeInfo = (edge === undefined) ? "" : "<br>" + game.i18n.localize("CYPHERSYSTEM.Edge") + ": " + edge;
  const details = `<div class="roll-result-cost-details" style="display: none">` + game.i18n.format(baseKey, {baseCost: baseCost}) + edgeInfo + `</div>`;
  return `<b><a class="roll-result-cost">` + game.i18n.format(totalKey, {totalCost: totalCost, label: label}) + `</a></b>` + details;
}

export function classicAttackDifficulty(reasons, finalDifficulty, note) {
  const result = game.i18n.format("CYPHERSYSTEM.ThisIsADifficultyTask", {difficulty: finalDifficulty + " (" + finalDifficulty * 3 + ")"});
  return game.i18n.localize("CYPHERSYSTEM.TaskDifficulty") + '<hr class="hr-chat">' + reasons +
    "<hr class='hr-chat'><div class='difficulty-result'>" + result + "</div>" +
    (note ? "<div class='note-roll-dialog'>" + note + "</div>" : "");
}
