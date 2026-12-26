/**
 * Everything that depends on the rules edition (classic Cypher System or the new Cypher).
 * Keep rules logic here instead of in the sheets, so that every sheet and macro uses the same rules.
 */

// Steps by which a skill rating eases (or hinders) a task
export const SKILL_LEVELS = {
  "Inability": -1,
  "Practiced": 0,
  "Trained": 1,
  "Specialized": 2,
  "Expert": 3
};

export const ARMOR_STEPS = {
  "light armor": 1,
  "medium armor": 2,
  "heavy armor": 3
};

export const RALLY_COSTS = {
  "minor": 2,
  "moderate": 5,
  "major": 10
};

export const TREATMENT_DIFFICULTIES = {
  "minor": 0,
  "moderate": 3,
  "major": 6
};

export function isNewCypher() {
  return game.settings.get("cyphersystem", "damageRules") == "c2";
}

export function skillLevel(rating) {
  return SKILL_LEVELS[rating] ?? 0;
}

// Impaired and debilitated only exist in the classic rules
export function isImpaired(actor, teen) {
  if (isNewCypher()) return false;
  const track = (teen) ? actor.system.teen.combat.damageTrack : actor.system.combat.damageTrack;
  if (track.state == "Impaired") return track.applyImpaired;
  if (track.state == "Debilitated") return track.applyDebilitated;
  return false;
}

// Additional cost per level of Speed Effort, which only exists in the classic rules
export function speedEffortCost(actor, teen) {
  if (isNewCypher()) return 0;
  return (teen) ? actor.system.teen.combat.armor.speedCostTotal : actor.system.combat.armor.costTotal;
}

export function woundHindrance(actor, teen) {
  if (!isNewCypher()) return 0;
  const wounds = (teen) ? actor.system.teen.combat.wounds : actor.system.combat.wounds;
  const allModerate = (wounds.moderate.value >= wounds.moderate.max) ? 1 : 0;
  return allModerate + wounds.major.value;
}

// Armor eases block rolls and hinders dodge rolls. Only the heaviest active armor counts.
export function armorSteps(actor, teen) {
  let steps = 0;
  let freelyUsed = true;
  for (const item of actor.items) {
    if (item.type != "armor" || !item.system.active || item.system.archived) continue;
    if ((item.system.settings.general.unmaskedForm == "Teen") != Boolean(teen)) continue;
    const itemSteps = ARMOR_STEPS[item.system.basic.type] ?? 0;
    if (itemSteps > steps) {
      steps = itemSteps;
      freelyUsed = item.system.basic.freelyUsed;
    }
  }
  return {steps, freelyUsed};
}

// Armor hinders dodge rolls, or all Speed tasks if the character can't freely use it
export function armorHindrance(actor, data) {
  if (!isNewCypher()) return 0;
  const {steps, freelyUsed} = armorSteps(actor, data.teen);
  if (data.defense == "dodge") return steps;
  if (data.pool == "Speed" && !freelyUsed) return steps;
  return 0;
}

// Best rating among the skills marked as being used for this kind of roll ("block", "dodge", or "treatment")
export function markedSkillLevel(actor, use, teen) {
  const levels = [];
  for (const item of actor.items) {
    if (item.type != "skill" || item.system.archived) continue;
    if ((item.system.settings.general.unmaskedForm == "Teen") != Boolean(teen)) continue;
    if (item.system.settings.general.defense == use) levels.push(skillLevel(item.system.basic.rating));
  }
  return (levels.length > 0) ? Math.max(...levels) : 0;
}

// The active shield, unless it's broken
export function usableShield(actor, teen) {
  return actor.items.find(item => item.type == "armor" && item.system.basic.type == "shield"
    && item.system.active && !item.system.archived
    && (item.system.settings.general.unmaskedForm == "Teen") == Boolean(teen)
    && !isShieldBroken(item));
}

export function isShieldBroken(item) {
  return item.system.shield.major.value >= item.system.shield.major.max;
}

export function recoveryFormula(actor, extra = 0) {
  if (!isNewCypher()) return actor.system.combat.recoveries.roll;
  const bonus = actor.system.basic.tier + (actor.system.combat.recoveries.bonus || 0) + extra;
  return (bonus < 0) ? "1d6" + bonus : "1d6+" + bonus;
}

/**
 * Wounds removed by resting. Returns the new number of wounds.
 * preferMinor: remove all minor wounds in place of one moderate wound.
 */
export function woundsAfterRest(wounds, recovery, preferMinor) {
  const result = {minor: wounds.minor.value, moderate: wounds.moderate.value, major: wounds.major.value};
  if (recovery == "tenMinutes") {
    result.minor = 0;
  } else if (recovery == "oneHour") {
    if (preferMinor || result.moderate == 0) result.minor = 0;
    else result.moderate -= 1;
  } else if (recovery == "tenHours") {
    if (result.moderate == 0) {
      result.minor = 0;
    } else if (preferMinor) {
      result.minor = 0;
      result.moderate = 1;
    } else {
      result.moderate = 0;
    }
  }
  return result;
}
