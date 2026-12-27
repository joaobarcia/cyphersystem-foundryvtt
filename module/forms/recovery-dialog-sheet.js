/**
 * Choose a recovery, with a preview of what it does. In the same style as the All-in-One Roll.
 */

import { availableRecoveries, removedWounds, takeRecovery } from "../utilities/new-cypher-actions.js";
import { recoveryFormula, woundsAfterRest } from "../utilities/rules-edition.js";
import { getWounds } from "../utilities/wound-utilities.js";
import {
  getBackgroundImage,
  getBackgroundImageOverlayOpacity,
  getBackgroundImagePath
} from "./sheet-customization.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

const RECOVERIES = [
  { value: "oneAction", type: "oneAction", label: "CYPHERSYSTEM.RecoveryAction" },
  { value: "lastAction", type: "oneAction", label: "CYPHERSYSTEM.RecoveryLast" },
  { value: "tenMinutes", type: "tenMinutes", label: "CYPHERSYSTEM.RecoveryMinutes" },
  { value: "oneHour", type: "oneHour", label: "CYPHERSYSTEM.RecoveryHour" },
  { value: "tenHours", type: "tenHours", label: "CYPHERSYSTEM.RecoveryHours" }
];

export class RecoveryDialogSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-recovery",
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "themed", "theme-light"],
    position: { width: 480 },
    window: { title: "CYPHERSYSTEM.RecoveryRoll", resizable: false },
    form: { handler: this.#onSubmit, closeOnSubmit: true }
  }

  static PARTS = {
    form: { template: "systems/cyphersystem/templates/forms/recovery-dialog-sheet.html" }
  }

  #choice = { recovery: "", preferMinor: false };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.options.actor;
    const available = availableRecoveries(actor).map((recovery) => recovery.type);
    if (!this.#choice.recovery) this.#choice.recovery = available[0];
    const chosen = RECOVERIES.find((recovery) => recovery.value == this.#choice.recovery);

    context.recoveries = RECOVERIES.map((recovery) => ({
      ...recovery,
      selected: recovery == chosen,
      disabled: !available.includes(recovery.type)
    }));

    // Some recoveries can remove either minor or moderate wounds
    const wounds = getWounds(actor, actor.system.basic.unmaskedForm == "Teen");
    const moderateFirst = woundsAfterRest(wounds, chosen.type, false);
    const minorFirst = woundsAfterRest(wounds, chosen.type, true);
    context.canChoose = moderateFirst.minor != minorFirst.minor || moderateFirst.moderate != minorFirst.moderate;
    context.preferMinor = context.canChoose && this.#choice.preferMinor;

    const removed = removedWounds(wounds, context.preferMinor ? minorFirst : moderateFirst);
    context.wounds = removed
      ? game.i18n.format("CYPHERSYSTEM.WoundsRemoved", { wounds: removed })
      : game.i18n.localize("CYPHERSYSTEM.NoWoundsRemoved");
    context.newDay = (chosen.type == "tenHours");
    context.formula = recoveryFormula(actor, (chosen.value == "lastAction") ? 2 : 0);

    context.sheetSettings = {
      backgroundImageBaseSetting: "background-image",
      backgroundImage: getBackgroundImage()
    };
    if (context.sheetSettings.backgroundImage == "custom") {
      context.sheetSettings.backgroundImagePath = "/" + getBackgroundImagePath();
      context.sheetSettings.backgroundOverlayOpacity = getBackgroundImageOverlayOpacity();
    }
    return context;
  }

  // Update the preview
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#readForm();
    this.render();
  }

  #readForm() {
    const { recovery, prefer } = this.form.elements;
    this.#choice.recovery = recovery.value;
    if (prefer) this.#choice.preferMinor = (prefer.value == "minor");
  }

  static async #onSubmit() {
    this.#readForm();
    await takeRecovery(this.options.actor, this.#choice.recovery, this.#choice.preferMinor);
  }
}
