/**
 * The GM chooses which genres players see in the compendiums.
 */

import {genreOptions} from "../utilities/genres.js";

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
    context.genres = genreOptions();
    return context;
  }

  static async #onSubmit(event, form, formData) {
    const chosen = [...form.querySelectorAll("[name=genre]:checked")].map(box => box.value);
    await game.settings.set("cyphersystem", "genres", chosen);
  }
}
