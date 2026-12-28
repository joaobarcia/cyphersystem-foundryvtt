/**
 * Horror Mode: GM intrusions happen on a roll of 1–2. The range increases whenever a roll causes an intrusion,
 * or in combat with each round instead. The GM increases it as time passes. It uses the GM intrusion range for everyone.
 */

const MAX_RANGE = 20;

const getRange = () => game.settings.get("cyphersystem", "globalGMIRange");

// The settings from before are kept in it, as Horror Mode replaces ranges of single characters
export function registerHorrorMode() {
  game.settings.register("cyphersystem", "horrorMode", {
    scope: "world",
    type: Object,
    default: {active: false},
    config: false
  });
}

export function isHorrorMode() {
  return game.settings.get("cyphersystem", "horrorMode").active;
}

export async function toggleHorrorMode() {
  const {active, before} = game.settings.get("cyphersystem", "horrorMode");
  const next = active ? before : {range: 2, isGlobal: true};
  const horrorMode = active
    ? {active: false}
    : {active: true, before: {range: getRange(), isGlobal: game.settings.get("cyphersystem", "useGlobalGMIRange")}};
  await game.settings.set("cyphersystem", "globalGMIRange", next.range);
  await game.settings.set("cyphersystem", "useGlobalGMIRange", next.isGlobal);
  await game.settings.set("cyphersystem", "horrorMode", horrorMode);
}

export async function changeHorrorRange(change) {
  await game.settings.set("cyphersystem", "globalGMIRange", Math.clamp(getRange() + change, 1, MAX_RANGE));
}

export function activateHorrorMode() {
  // Only one GM changes the range
  const isResponsible = () => game.users.activeGM?.isSelf && isHorrorMode();

  Hooks.on("createChatMessage", message => {
    if (!isResponsible() || game.combats.some(combat => combat.active && combat.started)) return;
    const range = message.flags.data?.gmiRange;
    if (range && message.rolls[0]?.total <= range) changeHorrorRange(1);
  });

  Hooks.on("updateCombat", (combat, changes) => {
    // The first round doesn't count, and neither does going back
    if (isResponsible() && changes.round > 1 && changes.round > combat.previous.round) changeHorrorRange(1);
  });
}
