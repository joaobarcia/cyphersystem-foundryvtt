/**
 * Rolls are compared to a difficulty until the GM turns it off. It's the same setting as in the difficulty window,
 * which the classic rules use too.
 */

const MAX_DIFFICULTY = 15;
const FIRST_DIFFICULTY = 3;

async function save(difficulty, isKept) {
  await game.settings.set("cyphersystem", "persistentRollDifficulty", isKept ? 1 : 0);
  await game.settings.set("cyphersystem", "rollDifficulty", difficulty);
}

export async function toggleTargetDifficulty() {
  const isOn = game.settings.get("cyphersystem", "rollDifficulty") >= 0;
  await save(isOn ? -1 : FIRST_DIFFICULTY, !isOn);
}

export async function changeTargetDifficulty(change) {
  await save(Math.clamp(game.settings.get("cyphersystem", "rollDifficulty") + change, 0, MAX_DIFFICULTY), true);
}
