import {isNewCypher} from "../utilities/rules-edition.js";

/**
 * Extend the base Actor entity by defining a custom roll data structure which is ideal for the Cypher system.
 * @extends {Actor}
 */
export class CypherActor extends Actor {
  /** @override */
  prepareBaseData() {
    // Prepare data for the actor. Calling the super version of this executes
    // the following, in order: data reset (to clear active effects),
    // prepareBaseData(), prepareEmbeddedDocuments() (including active effects),
    // prepareDerivedData().
    super.prepareBaseData();
  }

  // Pools of the new Cypher never have less than 0 points. The classic rules stay as they are.
  async _preUpdate(changes, options, user) {
    if ((await super._preUpdate(changes, options, user)) === false) return false;
    if (this.type != "pc" || !isNewCypher()) return;
    for (const pools of [changes.system?.pools, changes.system?.teen?.pools]) {
      for (const pool of Object.values(pools ?? {})) {
        if (!(pool?.value < 0)) continue;
        pool.value = 0;
        // If it was 0 before, nothing changes, but the sheet may show the number that was entered
        if (this.sheet?.rendered) this.sheet.render();
      }
    }
  }

  prepareDerivedData() {
    const actorData = this;
    const systemData = actorData.system;
    const flags = actorData.flags.cyphersystem || {};

    // Make separate methods for each Actor type (character, npc, etc.) to keep
    // things organized.
    this._preparePCData(actorData);
  }

  /**
  * Prepare Character type specific data
  */
  _preparePCData(actorData) {
    if (actorData.type !== 'pc') return;

    // Make modifications to data here.
    const systemData = actorData.system;

    // Update armor
    let armorTotal = 0;
    let speedCostTotal = 0;
    let teenArmorTotal = 0;
    let teenSpeedCostTotal = 0;

    for (let piece of actorData.items) {
      if (piece.type === "armor" && piece.system.active === true && piece.system.archived === false) {
        const cost = Number(parseInt(piece.system.basic.cost ?? 0, 10)) || 0;
        if (piece.system.settings.general.unmaskedForm !== "Teen") {
          armorTotal = armorTotal + piece.system.basic.rating;
          speedCostTotal = speedCostTotal + cost;
        } else {
          teenArmorTotal = teenArmorTotal + piece.system.basic.rating;
          teenSpeedCostTotal = teenSpeedCostTotal + cost;
        }
      }
    }

    systemData.combat.armor.ratingTotal = armorTotal;
    systemData.combat.armor.costTotal = speedCostTotal;
    systemData.teen.combat.armor.armorValueTotal = teenArmorTotal;
    systemData.teen.combat.armor.speedCostTotal = teenSpeedCostTotal;

    prepareWounds(systemData.combat.wounds);
    prepareWounds(systemData.teen.combat.wounds);
  }
}

function prepareWounds(wounds) {
  if (!wounds) return;
  for (const severity of ["minor", "moderate", "major"]) {
    if (!wounds[severity]) continue;
    const extra = Math.min(3, Math.max(0, Number.parseInt(wounds[severity].extra, 10) || 0));
    wounds[severity].max = 3 + extra;
    wounds[severity].value = Math.min(
      Math.max(Number.parseInt(wounds[severity].value, 10) || 0, 0),
      wounds[severity].max
    );
  }
  wounds.dead = (wounds.major.value >= wounds.major.max)
  wounds.hindered = (wounds.moderate.value >= wounds.moderate.max ? 1 : 0) + wounds.major.value
}
