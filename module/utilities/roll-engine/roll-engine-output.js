import {executeMacroAsGM} from "../../macros/macros-scripting.js";
import {
  addCharacterToCombatTracker,
  setInitiativeForCharacter
} from "../actor-utilities.js";
import {classicRollCard} from "../classic-chat.js";
import {isNewUI} from "../ui-style.js";
import {rollCard} from "./roll-card.js";
import {resetDifficulty, useEffectiveDifficulty} from "./roll-engine-main.js";

export async function rollEngineOutput(data) {
  let actor = fromUuidSync(data.actorUuid);

  // Undefined if the difficulty isn't known
  let success;
  if (!data.skipRoll && data.baseDifficulty >= 0) {
    const difficultyBeaten = useEffectiveDifficulty(data.baseDifficulty) ? data.difficulty + data.difficultyModifierTotal : data.difficulty;
    success = difficultyBeaten >= data.finalDifficulty;
    data.baseDifficulty = parseInt(data.baseDifficulty);
  }
  const initiative = data.roll.total + (data.difficultyModifierTotal * 3) + data.bonus;

  const card = await (isNewUI() ? rollCard : classicRollCard)(actor, data, success, initiative);
  const messageData = {
    speaker: ChatMessage.getSpeaker({actor: actor}),
    flags: {
      "itemID": data.itemID,
      "data": data
    }
  };

  let rollMessage;
  if (data.skipRoll) {
    ChatMessage.create({...messageData, content: card});
  } else {
    rollMessage = await data.roll.toMessage({...messageData, flavor: card});

    // Handle initiative
    if (data.initiativeRoll) {
      await addCharacterToCombatTracker(actor);
      await setInitiativeForCharacter(actor, initiative);
    }
  }

  // Reset difficulty
  if (game.settings.get("cyphersystem", "persistentRollDifficulty") == 0) {
    if (game.user.isGM) {
      await resetDifficulty();
    } else {
      await game.socket.emit("system.cyphersystem", {operation: "resetDifficulty"});
    }
  }

  // statRoll hook
  Hooks.call("rollEngine", actor, data);

  // Execute macro
  if (data.macroUuid) {
    // Check for macro
    let macro = await fromUuid(data.macroUuid);
    if (!macro) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.MacroNotFound"));

    // Wait for Dice So Nice animation
    if (rollMessage) {
      await game.dice3d?.waitFor3DAnimationByMessageID(rollMessage.id);
    }

    // Get and pass targets
    let targetArray = Array.from(game.user.targets);
    let targetIDs = [];

    for (let target in targetArray) {
      targetIDs.push(targetArray[target].id);
    }

    data.targetIDs = targetIDs;

    // Execute macro
    if (data.macroExecuteAsGM && !game.user.isGM) {
      await game.socket.emit('system.cyphersystem', {operation: 'executeMacroAsGM', macroUuid: data.macroUuid, rollData: data});
    } else {
      await macro.execute({"rollData": data});
    }
  }
}
