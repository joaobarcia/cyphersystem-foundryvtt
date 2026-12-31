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

const WEAPON_LABELS = {
  "light weapon": "CYPHERSYSTEM.LightWeapon",
  "medium weapon": "CYPHERSYSTEM.MediumWeapon",
  "heavy weapon": "CYPHERSYSTEM.HeavyWeapon"
};

export const ARMOR_STEPS = {
  "light armor": 1,
  "medium armor": 2,
  "heavy armor": 3
};

// Standard damage and easement, and whether attacking is a First or Last action
export const WEAPONS = {
  "light weapon": {damage: 2, steps: 1, action: "first"},
  "medium weapon": {damage: 4, steps: 0, action: "action", freelyUse: "mediumWeapon"},
  "heavy weapon": {damage: 6, steps: 0, action: "last", freelyUse: "heavyWeapon"}
};

export const FREELY_USE_ARMOR = {
  "light armor": "lightArmor",
  "medium armor": "mediumArmor",
  "heavy armor": "heavyArmor"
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

// Translation key for a skill level such as 1 (trained)
export function skillName(level) {
  const names = {"-1": "Inability", "0": "Practiced", "1": "Trained", "2": "Specialized", "3": "Expert"};
  return "CYPHERSYSTEM." + (names[level] ?? "SkillLevel");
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
      freelyUsed = canFreelyUse(actor, FREELY_USE_ARMOR[item.system.basic.type]);
    }
  }
  return {steps, freelyUsed};
}

function canFreelyUse(actor, equipment) {
  return Boolean(actor.system.settings.combat.freelyUse?.[equipment]);
}

// Pool that is selected at first for an attack, unless the item has its own. The player can always choose another.
export function attackPool(item) {
  const pool = item.system.settings.rollButton.pool;
  if (!isNewCypher() || pool != "Pool" || !WEAPONS[item.system.basic.type]) return pool;
  return (item.system.basic.type == "light weapon") ? "Speed" : "Might";
}

// What eases or hinders (if negative) an attack, without the skill
export function attackModifiers(item) {
  const {type, modifier} = item.system.basic;
  const steps = parseInt(item.system.basic.steps) || 0;
  const total = (modifier == "hindered") ? -steps : steps;
  const weapon = isNewCypher() ? WEAPONS[type] : undefined;
  const list = [];

  // Steps that aren't the standard of the weapon type belong to this item
  if (total) {
    const label = (total == weapon?.steps) ? game.i18n.localize(WEAPON_LABELS[type]).capitalize() : item.name;
    list.push({label: label, steps: total});
  }

  // Attacks with weapons that the character can't freely use are hindered
  if (item.actor?.type == "pc" && weapon?.freelyUse && !canFreelyUse(item.actor, weapon.freelyUse)) {
    list.push({label: game.i18n.localize("CYPHERSYSTEM.NotFreelyUsed"), steps: -1});
  }
  return list;
}

export function attackSteps(item) {
  return sumSteps(attackModifiers(item));
}

export function sumSteps(modifiers = []) {
  return modifiers.reduce((sum, modifier) => sum + modifier.steps, 0);
}

// What eases a block or dodge roll in addition to skills. For armor that hinders, see armorHindrance().
export function defenseModifiers(actor, defense, teen) {
  const steps = (defense == "block") ? armorSteps(actor, teen).steps : 0;
  return (steps) ? [{label: game.i18n.localize("CYPHERSYSTEM.Armor"), steps: steps}] : [];
}

// "first", "last", or "" for abilities and attacks
export function actionTiming(item) {
  if (!isNewCypher()) return "";
  const action = item.system.settings.general.action || WEAPONS[item.system.basic.type]?.action;
  return (["first", "last"].includes(action)) ? action : "";
}

/**
 * Fill in the standard damage and easement of a weapon type. Values that were changed by the user are kept.
 * Returns the values to change.
 */
export function weaponDefaults(basic, newType) {
  const weapon = WEAPONS[newType];
  if (!weapon) return {};
  const old = WEAPONS[basic.type] ?? {damage: 0, steps: 0};
  const steps = (basic.modifier == "hindered") ? -basic.steps : basic.steps;
  const defaults = {};
  if (!basic.damage || basic.damage == old.damage) defaults.damage = weapon.damage;
  if (!steps || steps == old.steps) {
    defaults.steps = weapon.steps;
    defaults.modifier = "eased";
  }
  return defaults;
}

// Armor hinders dodge rolls, or all Speed tasks if the character can't freely use it
export function armorHindrance(actor, data) {
  if (!isNewCypher()) return 0;
  const {steps, freelyUsed} = armorSteps(actor, data.teen);
  if (data.defense == "dodge") return steps;
  if (data.pool == "Speed" && !freelyUsed) return steps;
  return 0;
}

// Best rating among the skills marked as being used for this kind of roll ("block", "dodge", "treatment", or "initiative")
export function markedSkillLevel(actor, use, teen) {
  const levels = [];
  for (const item of actor.items) {
    if (item.type != "skill" || item.system.archived) continue;
    if ((item.system.settings.general.unmaskedForm == "Teen") != Boolean(teen)) continue;
    const {defense, initiative} = item.system.settings.general;
    if ((use == "initiative") ? initiative : defense == use) levels.push(skillLevel(item.system.basic.rating));
  }
  return (levels.length > 0) ? Math.max(...levels) : 0;
}

// Steps by which skills, armor, and wounds usually ease or hinder (if negative) a "block", "dodge", "initiative", or "treatment" roll
export function usualSteps(actor, use, teen) {
  const pools = {block: "Might", dodge: "Speed", initiative: "Speed", treatment: "Intellect"};
  const armor = (use == "block") ? armorSteps(actor, teen).steps : -armorHindrance(actor, {teen: teen, defense: use, pool: pools[use]});
  return markedSkillLevel(actor, use, teen) + armor - woundHindrance(actor, teen);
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

export function isLastShieldBox(item, severity) {
  const {value, max} = item.system.shield.major;
  return severity == "major" && value + 1 >= max;
}

// The wound the character takes after blocking an attack. Nothing if there is no wound.
export function reducedWound(severity) {
  return {major: "moderate", moderate: "minor"}[severity];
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

// For example "CYPHERSYSTEM.SpeedPoints"
export function pointsName(amount, pool) {
  if (pool == "XP") return "CYPHERSYSTEM.XP";
  const name = (pool == "Pool") ? "AnyPool" : pool;
  return `CYPHERSYSTEM.${name}${amount == 1 ? "Point" : "Points"}`;
}
