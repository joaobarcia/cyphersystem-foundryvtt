/**
 * Choose whose wound to treat, with a preview of what it takes. In the same style as the All-in-One Roll.
 */

import { treatWound } from "../utilities/new-cypher-actions.js";
import { TREATMENT_DIFFICULTIES } from "../utilities/rules-edition.js";
import { getWounds } from "../utilities/wound-utilities.js";
import { getDialogBackground } from "./sheet-customization.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

export class TreatmentDialogSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-treatment",
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "themed", "theme-light"],
    position: { width: 480 },
    window: { title: "CYPHERSYSTEM.Treatment", resizable: false },
    form: { handler: this.#onSubmit, closeOnSubmit: true }
  }

  static PARTS = {
    form: { template: "systems/cyphersystem/templates/forms/treatment-dialog-sheet.html" }
  }

  #choice = { patient: "", severity: "" };

  // This character or another PC
  get #patients() {
    const actor = this.options.actor;
    const others = game.actors.filter((other) => other.type == "pc" && other.hasPlayerOwner && other.uuid != actor.uuid);
    return [actor, ...others];
  }

  get #patient() {
    const patients = this.#patients;
    return patients.find((patient) => patient.uuid == this.#choice.patient) ?? patients[0];
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const patient = this.#patient;
    const wounds = getWounds(patient, patient.system.basic.unmaskedForm == "Teen");

    // Without ownership, the wounds of the other character might not be visible, so all severities are possible
    const severities = Object.keys(TREATMENT_DIFFICULTIES);
    const treatable = severities.filter((severity) => !patient.isOwner || wounds[severity].value > 0);
    if (!treatable.includes(this.#choice.severity)) this.#choice.severity = treatable[0];
    const chosen = this.#choice.severity;

    context.patients = this.#patients.map((other) => ({
      uuid: other.uuid,
      name: other.name,
      selected: other == patient
    }));
    context.severities = severities.map((severity) => ({
      value: severity,
      label: "CYPHERSYSTEM.Wound" + severity.capitalize(),
      selected: severity == chosen,
      disabled: !treatable.includes(severity)
    }));

    if (chosen) {
      const pace = game.settings.get("cyphersystem", "treatmentTime");
      const difficulty = TREATMENT_DIFFICULTIES[chosen];
      context.needsRoll = difficulty > 0;
      context.summary = context.needsRoll
        ? game.i18n.format("CYPHERSYSTEM.TreatmentDifficulty", { difficulty: difficulty })
        : game.i18n.localize("CYPHERSYSTEM.TreatmentNoRoll");
      context.time = game.i18n.format("CYPHERSYSTEM.TreatmentDuration", {
        time: game.i18n.localize(`CYPHERSYSTEM.TreatmentTime.${pace}.${chosen}`)
      });
    } else {
      context.nothingToTreat = true;
      context.summary = game.i18n.format("CYPHERSYSTEM.NothingToTreat", { name: patient.name });
    }

    context.sheetSettings = getDialogBackground();
    return context;
  }

  // Update the preview
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#readForm();
    this.render();
  }

  #readForm() {
    const { patient, severity } = this.form.elements;
    this.#choice.patient = patient.value;
    this.#choice.severity = severity.value;
  }

  static async #onSubmit() {
    this.#readForm();
    await treatWound(this.options.actor, this.#patient, this.#choice.severity);
  }
}
