/**
 * New UI: a window with the portraits of the system. A click on a portrait chooses it.
 */

import {portraits} from "../utilities/portraits.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class PortraitGallery extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-portraits",
    classes: ["cyphersystem", "edition-window", "themed", "theme-light"],
    position: {width: 720, height: 640},
    window: {title: "CYPHERSYSTEM.Builder.ChoosePortrait", resizable: true},
    actions: {choosePortrait: this.#onChoose}
  };

  static PARTS = {
    content: {template: "systems/cyphersystem/templates/forms/portrait-gallery.html", scrollable: [".edition-content"]}
  };

  // The current picture, and what happens with the chosen one
  constructor({current, callback, ...options}) {
    super(options);
    this.current = current;
    this.callback = callback;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.portraits = portraits.map(portrait => ({...portrait, isChosen: portrait.path == this.current}));
    return context;
  }

  static async #onChoose(_event, target) {
    this.callback(target.dataset.path);
    await this.close();
  }
}
