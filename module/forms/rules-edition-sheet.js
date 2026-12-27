/**
 * Switch to the other rules edition, with an explanation of what changes and what the GM has to do.
 */

import {charactersToCheck, creaturesToCheck} from "../utilities/edition-checklist.js";
import {isNewCypher} from "../utilities/rules-edition.js";
import {FINDINGS} from "./edition-checklist-sheet.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class RulesEditionSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-rules-edition",
    tag: "form",
    classes: ["cyphersystem", "edition-window", "themed", "theme-light"],
    position: {width: 620},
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
    context.characters = charactersToCheck().map(({actor, findings}) => ({
      name: actor.name,
      findings: findings.map(({label}) => game.i18n.localize(`CYPHERSYSTEM.Checklist.${label}`)).join(", ")
    }));
    // Without characters there is nothing to explain
    context.isUsed = game.actors.size > 0;
    context.explanations = FINDINGS;
    return context;
  }

  static async #onSubmit() {
    const toNewCypher = !isNewCypher();
    await game.settings.set("cyphersystem", "damageRules", toNewCypher ? "c2" : "classic");

    // The defaults of the new edition
    await game.settings.set("cyphersystem", "showButtonsOnHover", toNewCypher);
    await game.settings.set("cyphersystem", "itemMacrosUseAllInOne", toNewCypher);

    const hasChecklist = toNewCypher && (charactersToCheck().length > 0 || creaturesToCheck().length > 0);
    await game.settings.set("cyphersystem", "showEditionChecklist", hasChecklist);

    game.socket.emit("reload");  // for everyone else
    foundry.utils.debouncedReload();
  }
}
