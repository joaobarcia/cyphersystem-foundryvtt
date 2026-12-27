import {restoreStandardCypher, styledCypher} from "../utilities/cypher-style.js";
import {attackSteps, isNewCypher, skillLevel, weaponDefaults} from "../utilities/rules-edition.js";

/**
* Extend the base Actor entity by defining a custom roll data structure which is ideal for the Cypher system.
* @extends {Actor}
*/
export class CypherItem extends Item {
  /** @override */
  async _preCreate(data, options, user) {
    if (await super._preCreate(data, options, user) === false) return false;

    // Fill in the standard values of new weapons
    if (this.type == "attack" && isNewCypher()) {
      const defaults = weaponDefaults({...this.system.basic, type: ""}, this.system.basic.type);
      for (const key of Object.keys(defaults)) {
        if (data.system?.basic?.[key] !== undefined) delete defaults[key];
      }
      this.updateSource({system: {basic: defaults}});
    }
  }

  /** @override */
  async _preUpdate(changes, options, user) {
    if (await super._preUpdate(changes, options, user) === false) return false;
    if (this.type == "cypher") restoreStandardCypher(this.flags, changes);

    // Fill in the standard values if the type of a weapon changes
    const basic = changes.system?.basic;
    if (this.type == "attack" && isNewCypher() && basic?.type && basic.type != this.system.basic.type) {
      const defaults = weaponDefaults(this.system.basic, basic.type);
      for (const [key, value] of Object.entries(defaults)) {
        if (basic[key] === undefined || basic[key] == this.system.basic[key]) basic[key] = value;
      }
    }
  }

  /** @override */
  prepareData() {
    super.prepareData();
  }

  /** @override */
  prepareBaseData() {
    // Data modifications in this step occur before processing derived data.
  }

  prepareDerivedData() {
    const itemData = this;
    const systemData = itemData.system;
    const flags = itemData.flags.cyphersystem || {};

    // Make separate methods for each Item type (character, npc, etc.) to keep
    // things organized.
    this._prepareAttackData(itemData);
    if (this.type == "cypher") Object.assign(this, styledCypher(this._source));
  }

  _prepareAttackData(itemData) {
    if (itemData.type !== 'attack') return;

    // Make modifications to data here.
    const systemData = itemData.system;

    const totalModifier = skillLevel(systemData.basic.skillRating) + attackSteps(itemData);
    let totalModified = "";

    if (totalModifier == 1) totalModified = game.i18n.localize("CYPHERSYSTEM.eased");
    if (totalModifier >= 2) totalModified = game.i18n.format("CYPHERSYSTEM.easedBySteps", {amount: totalModifier});
    if (totalModifier == -1) totalModified = game.i18n.localize("CYPHERSYSTEM.hindered");
    if (totalModifier <= -2) totalModified = game.i18n.format("CYPHERSYSTEM.hinderedBySteps", {amount: Math.abs(totalModifier)});

    // Assign values
    systemData.totalModified = totalModified;
  }

  async _buildEmbedHTML(config, options) {
    const embed = await super._buildEmbedHTML(config, options);
    if (embed) return embed;
    // As per foundry.js: JournalEntryPage#_embedTextPage
    options = {...options, _embedDepth: options._embedDepth + 1, relativeTo: this};
    const {
      secrets = options.secrets,
      documents = options.documents,
      links = options.links,
      rolls = options.rolls,
      embeds = options.embeds
    } = config;
    foundry.utils.mergeObject(options, {secrets, documents, links, rolls, embeds});

    let toEnrich;
    let key;

    if (config.prependCite) {
      let poolCost = (parseInt(this.system.basic.cost) && this.type === "ability") ? this.system.basic.cost : "";
      if (this.type === "ability" && this.system.basic.cost !== "0") {

        if (this.system.basic.cost) {
          switch (this.system.basic.pool) {
            case "Might": poolCost = " (" + poolCost + " " + ((parseInt(this.system.basic.cost) > 1) ? game.i18n.localize("CYPHERSYSTEM.MightPoints") : game.i18n.localize("CYPHERSYSTEM.MightPoint")) + ")"; break;
            case "Speed": poolCost = " (" + poolCost + " " + ((parseInt(this.system.basic.cost) > 1) ? game.i18n.localize("CYPHERSYSTEM.SpeedPoints") : game.i18n.localize("CYPHERSYSTEM.SpeedPoint")) + ")"; break;
            case "Intellect": poolCost = " (" + poolCost + " " + ((parseInt(this.system.basic.cost) > 1) ? game.i18n.localize("CYPHERSYSTEM.IntellectPoints") : game.i18n.localize("CYPHERSYSTEM.IntellectPoint")) + ")"; break;
            case "Pool": poolCost = " (" + poolCost + " " + ((parseInt(this.system.basic.cost) > 1) ? game.i18n.localize("CYPHERSYSTEM.AnyPoolPoints") : game.i18n.localize("CYPHERSYSTEM.AnyPoolPoint")) + ")"; break;
            case "XP": poolCost = " (" + poolCost + " " + game.i18n.localize("CYPHERSYSTEM.XPPoints") + ")"; break;
          }
        }
      }

      let prependCiteLabel = (config.prependCiteLabel) ? config.prependCiteLabel : this.name;
      let prependCite = "<strong>@UUID[" + this.uuid + "]{" + prependCiteLabel + poolCost + "}:</strong> ";

      key = "CYPHERSYSTEM.Embed.prependCite";

      toEnrich = game.i18n.format(key, {
        prependCite: prependCite,
        description: this.system.description.replace(/^<p>/, "").replace(/<\/p>$/, "")  // strip leading <p> and trailing </p>
      });
    } else {
      toEnrich = this.system.description;
    }

    const container = document.createElement("div");
    container.innerHTML = await foundry.applications.ux.TextEditor.implementation.enrichHTML(toEnrich);
    return container.children;
  }
}
