import {updateRollDifficultyForm} from "../../forms/roll-difficulty-sheet.js";
import {rollEngineComputation} from "./roll-engine-computation.js";
import {rollEngineForm} from "./roll-engine-form.js";
import {isNewUI} from "../ui-style.js";

export async function rollEngineMain(data) {
  data = Object.assign(
    {
      actorUuid: undefined,
      itemID: undefined,
      macroUuid: undefined,
      macroExecuteAsGM: undefined,
      teen: undefined,
      skipDialog: !game.settings.get("cyphersystem", "itemMacrosUseAllInOne"),
      ultimateDamage: game.settings.get("cyphersystem", "ultimateDamage"),
      ignoreAlt: false,
      skipRoll: false,
      initiativeRoll: false,
      reroll: false,
      advantage: 0,
      gmiRange: undefined,
      title: "",
      baseDifficulty: undefined,
      pool: "Pool",
      skillLevel: 0,
      assets: 0,
      effortToEase: 0,
      effortOtherUses: 0,
      damage: 0,
      effortDamage: 0,
      damagePerLOE: 3,
      freeEffort: 0,
      difficultyModifier: 0,
      itemModifiers: [],
      easedOrHindered: "eased",
      bonus: 0,
      poolPointCost: 0
    },
    data
  );

  // Find actor
  if (!data.actorUuid) data.actorUuid = game.user.character?.uuid;
  let actor = data.actorUuid ? fromUuidSync(data.actorUuid) : undefined;

  // Find item
  let item = actor && data.itemID ? actor.items.get(data.itemID) : undefined;

  // Check for PC actor
  if (!actor || actor.type != "pc")
    return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.MacroOnlyAppliesToPC"));

  // In the Classic UI, the Alt key also works on the sheets
  if (!isNewUI()) data.ignoreAlt = false;

  // Skip dialog?
  if (!data.ignoreAlt && game.keyboard.isModifierActive("Alt")) data.skipDialog = !data.skipDialog;
  if (actor.getFlag("cyphersystem", "multiRoll.active")) data.skipDialog = false;
  if (data.reroll) data.skipDialog = true;

  // The All-in-One Roll can't use XP, so the sheet goes on without it
  if (data.pool == "XP" && data.ignoreAlt) data.skipDialog = true;
  if (data.pool == "XP" && !data.skipDialog)
    return ui.notifications.warn(
      game.i18n.localize("CYPHERSYSTEM.CantUseAIOMacroWithAbilitiesUsingXP")
    );

  if (!data.baseDifficulty) {
    data.baseDifficulty = game.settings.get("cyphersystem", "rollDifficulty");
  }

  // Set defaults for functions
  if (data.teen === undefined) {
    data.teen = actor.system.basic.unmaskedForm == "Teen" ? true : false;
  }

  if (item) data.initiativeRoll = item.system.settings.general.initiative;

  // Fallback for empty data
  if (!data.poolPointCost) {
    data.poolPointCost = 0;
  }
  if (!data.bonus) {
    data.bonus = 0;
  }
  if (!data.difficultyModifier) {
    data.difficultyModifier = 0;
  }
  if (!data.damage) {
    data.damage = 0;
  }
  if (!data.damagePerLOE) {
    data.damagePerLOE = 0;
  }

  // Set GMI Range
  if (data.gmiRange === undefined) {
    if (game.settings.get("cyphersystem", "useGlobalGMIRange")) {
      data.gmiRange = game.settings.get("cyphersystem", "globalGMIRange");
    } else if (!game.settings.get("cyphersystem", "useGlobalGMIRange")) {
      data.gmiRange = actor.system.basic.gmiRange;
    }
  }

  // Set default basic modifiers
  if (data.skillLevel == "Expert") data.skillLevel = 3;
  if (data.skillLevel == "Specialized") data.skillLevel = 2;
  if (data.skillLevel == "Trained") data.skillLevel = 1;
  if (data.skillLevel == "Practiced") data.skillLevel = 0;
  if (data.skillLevel == "Inability") data.skillLevel = -1;

  // Check for macro
  if (data.macroUuid) {
    let macro = fromUuidSync(data.macroUuid);
    if (!macro) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.MacroNotFound"));
  }

  // Check for macro GM permission
  if (data.macroUuid && data.macroExecuteAsGM === undefined) {
    data.macroExecuteAsGM = item.system.settings.rollButton.macroExecuteAsGM || false;
  }

  // Go to the next step after checking whether dialog should be skipped
  if (!data.skipDialog) {
    rollEngineForm(data);
  } else if (data.skipDialog) {
    rollEngineComputation(data);
  }
}

export function useEffectiveDifficulty(difficulty) {
  let setting = game.settings.get("cyphersystem", "effectiveDifficulty");
  if (setting === 0) {
    return false;
  } else if (setting === 1) {
    return true;
  } else if (setting === 2) {
    if (difficulty == -1) {
      return true;
    } else {
      return false;
    }
  }
}

export async function resetDifficulty() {
  if (game.user.isGM) {
    await game.settings.set("cyphersystem", "rollDifficulty", -1);
    await updateRollDifficultyForm();
    await game.socket.emit("system.cyphersystem", {operation: "updateRollDifficultyForm"});
  }
}
