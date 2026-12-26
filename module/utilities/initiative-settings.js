import {initiativeRoll} from "./new-cypher-actions.js";
import {isNewCypher} from "./rules-edition.js";

export async function initiativeSettings() {
  // In the new Cypher, PCs make a Speed roll with their skill instead of a plain d20 roll
  CONFIG.Combat.documentClass = class CypherCombat extends CONFIG.Combat.documentClass {
    /** @override */
    async rollInitiative(ids, options = {}) {
      ids = (typeof ids == "string") ? [ids] : ids;
      if (!isNewCypher() || options.formula || this != game.combat) return super.rollInitiative(ids, options);

      // Hidden combatants keep the default roll, which is only shown to the GM
      const characters = new Map();
      const others = [];
      for (const id of ids) {
        const combatant = this.combatants.get(id);
        if (combatant?.isOwner && combatant.actor?.type == "pc" && !combatant.hidden) characters.set(combatant.actorId, combatant.actor);
        else others.push(id);
      }

      // Don't open several dialogs at once
      const rollOptions = (ids.length > 1) ? {skipDialog: true} : {};
      for (const actor of characters.values()) await initiativeRoll(actor, rollOptions);
      return (others.length > 0) ? super.rollInitiative(others, options) : this;
    }
  };

  // Set an initiative formula for the system
  CONFIG.Combat.initiative = {
    formula: "1d20",
    decimals: 0
  };

  Combatant.prototype._getInitiativeFormula = function () {
    let combatant = this.actor;
    const bonus = combatant.system.settings?.general?.initiativeBonus || 0;
    if (combatant.type == "pc") {
      return "1d20";
    } else if (combatant.type == "npc" || combatant.type == "companion") {
      return String(combatant.system.basic.level * 3) + " + " + bonus + " - 0.5";
    } else if (combatant.type == "community" && combatant.hasPlayerOwner) {
      return String(combatant.system.basic.rank * 3) + " + " + bonus;
    } else if (combatant.type == "community" && !combatant.hasPlayerOwner) {
      return String(combatant.system.basic.rank * 3) + " + " + bonus + " - 0.5";
    } else {
      if (combatant.system.basic.level >= 1) {
        return String(combatant.system.basic.level * 3) + "- 0.5";
      } else {
        return String(combatant.system.basic.level * 3);
      }
    }
  };
}