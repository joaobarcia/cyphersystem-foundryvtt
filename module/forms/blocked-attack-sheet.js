/**
 * Choose who takes the wound of a blocked attack. The text beside each button says what happens. In the same style as the All-in-One Roll.
 */

import { resolveBlock } from "../utilities/new-cypher-actions.js";
import { isLastShieldBox, reducedWound, usableShield } from "../utilities/rules-edition.js";
import { determineWoundTarget, getWounds } from "../utilities/wound-utilities.js";
import { getDialogBackground } from "./sheet-customization.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

export class BlockedAttackSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-blocked-attack",
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "themed", "theme-light"],
    position: { width: 480 },
    window: { title: "CYPHERSYSTEM.BlockedAttack", resizable: false },
    form: { handler: this.#onSubmit, closeOnSubmit: true }
  }

  static PARTS = {
    form: { template: "systems/cyphersystem/templates/forms/blocked-attack-sheet.html" }
  }

  #severity = "minor";

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.options.actor;
    const teen = actor.system.basic.unmaskedForm == "Teen";
    const shield = usableShield(actor, teen);

    context.severities = ["minor", "moderate", "major"].map((severity) => ({
      value: severity,
      label: "CYPHERSYSTEM.Wound" + severity.capitalize(),
      selected: severity == this.#severity
    }));
    context.selfResult = this.#selfResult(getWounds(actor, teen));
    if (shield) context.shieldResult = this.#shieldResult(shield);
    context.sheetSettings = getDialogBackground();
    return context;
  }

  #selfResult(wounds) {
    const reduced = reducedWound(this.#severity);
    if (!reduced) return game.i18n.localize("CYPHERSYSTEM.BlockNoWound");
    return game.i18n.localize("CYPHERSYSTEM.BlockSelf." + determineWoundTarget(wounds, reduced));
  }

  #shieldResult(shield) {
    const target = determineWoundTarget(shield.system.shield, this.#severity);
    const result = isLastShieldBox(shield, target) ? "breaks" : target;
    return game.i18n.format("CYPHERSYSTEM.BlockShield." + result, { shield: shield.name });
  }

  // Update the results
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#severity = this.form.elements.severity.value;
    this.render();
  }

  static async #onSubmit(event) {
    await resolveBlock(this.options.actor, this.#severity, event.submitter?.value);
  }
}
