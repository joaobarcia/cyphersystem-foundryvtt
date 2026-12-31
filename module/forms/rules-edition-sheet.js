/**
 * Switch to the other rules edition, with an explanation of what changes and what the GM has to do.
 */

import {charactersToCheck, creaturesToCheck} from "../utilities/edition-checklist.js";
import {isNewCypher} from "../utilities/rules-edition.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

// Can also be changed later in the settings
const STYLES = ["interfaceStyle", "cypherStyle"];

export class RulesEditionSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-rules-edition",
    tag: "form",
    classes: ["cyphersystem", "edition-window", "themed", "theme-light"],
    position: {width: 540},
    window: {title: "CYPHERSYSTEM.SettingDamageRules", resizable: true},
    form: {handler: this.#onSubmit, closeOnSubmit: true}
  };

  static PARTS = {
    content: {template: "systems/cyphersystem/templates/forms/rules-edition-sheet.html", scrollable: [".edition-content"]},
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.toNewCypher = !isNewCypher();
    if (!context.toNewCypher) return context;

    context.changes = ["Wounds", "Armor", "Recovery", "Interface"].map(key => "CYPHERSYSTEM.EditionChange." + key);
    context.styles = STYLES.map(key => {
      const {name, choices} = game.settings.settings.get(`cyphersystem.${key}`);
      return {key: key, name: name, choices: choices, selected: game.settings.get("cyphersystem", key)};
    });
    context.toCheck = charactersToCheck().map(({actor, findings}) => ({
      name: actor.name,
      findings: findings.map(({label}) => game.i18n.localize(`CYPHERSYSTEM.Checklist.${label}`)).join(", ")
    }));
    const creatures = creaturesToCheck().length;
    if (creatures > 0) {
      context.toCheck.push({
        name: game.i18n.localize("CYPHERSYSTEM.Checklist.Creatures"),
        findings: game.i18n.format("CYPHERSYSTEM.Checklist.CreaturesFound", {amount: creatures})
      });
    }
    return context;
  }

  static async #onSubmit(event, form, formData) {
    const toNewCypher = !isNewCypher();
    await game.settings.set("cyphersystem", "damageRules", toNewCypher ? "c2" : "classic");

    // The defaults of the new edition
    await game.settings.set("cyphersystem", "showButtonsOnHover", toNewCypher);
    await game.settings.set("cyphersystem", "itemMacrosUseAllInOne", toNewCypher);

    for (const key of STYLES) {
      if (toNewCypher) await game.settings.set("cyphersystem", key, formData.object[key]);
    }

    const hasChecklist = toNewCypher && (charactersToCheck().length > 0 || creaturesToCheck().length > 0);
    await game.settings.set("cyphersystem", "showEditionChecklist", hasChecklist);

    game.socket.emit("reload");  // for everyone else
    foundry.utils.debouncedReload();
  }
}
