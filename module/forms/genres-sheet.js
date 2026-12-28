/**
 * The GM chooses which genres players see in the compendiums.
 */

import {genreGroups} from "../utilities/genres.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class GenresSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-genres",
    tag: "form",
    classes: ["cyphersystem", "edition-window", "themed", "theme-light"],
    position: {width: 440},
    window: {title: "CYPHERSYSTEM.SettingGenres", resizable: true},
    form: {handler: this.#onSubmit, closeOnSubmit: true}
  };

  static PARTS = {
    content: {template: "systems/cyphersystem/templates/forms/genres-sheet.html", scrollable: [".edition-content"]}
  };

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.groups = genreGroups();
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.#updateGroups();
  }

  // The box of a group is for all of its genres
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    if (event.target.matches("[data-group]")) {
      for (const box of event.target.closest(".genre-group").querySelectorAll("[name=genre]")) box.checked = event.target.checked;
    }
    this.#updateGroups();
  }

  #updateGroups() {
    for (const groupBox of this.element.querySelectorAll("[data-group]")) {
      const boxes = [...groupBox.closest(".genre-group").querySelectorAll("[name=genre]")];
      groupBox.checked = boxes.every(box => box.checked);
      groupBox.indeterminate = !groupBox.checked && boxes.some(box => box.checked);
    }
  }

  static async #onSubmit(event, form, formData) {
    const chosen = [...form.querySelectorAll("[name=genre]:checked")].map(box => box.value);
    await game.settings.set("cyphersystem", "genres", chosen);
  }
}
