/**
 * New UI: the GM rolls items for a list, and gives them to a character or offers them in the chat. The bar in gm-bar.js opens the window.
 */

import {closeCharacterMenu, cyphersOfLimit, toggleCharacterMenu} from "../utilities/character-menu.js";
import {CYPHER_POWERS} from "../utilities/cypher-types.js";
import {chosenGenreNames} from "../utilities/genres.js";
import {offerItems} from "../utilities/offered-items.js";
import {giveLoot, LOOT_KINDS, POWER_CHANCES, randomLoot} from "../utilities/loot.js";
import {getDialogBackground} from "./sheet-customization.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;
const MAX_AMOUNT = 20;

export class LootSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "loot",
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "themed", "theme-light"],
    position: {width: 620},
    window: {title: "CYPHERSYSTEM.GenerateLoot", resizable: false},
    form: {submitOnChange: false, closeOnSubmit: false},
    actions: {
      changeAmount: this.#onChangeAmount,
      rollItems: this.#onRoll,
      openItem: this.#onOpen,
      removeItem: this.#onRemove,
      removeAll: this.#onRemoveAll,
      giveItems: this.#onGive,
      sendItems: this.#onSend
    }
  };

  static PARTS = {
    form: {template: "systems/cyphersystem/templates/forms/loot-sheet.html"}
  };

  // Chosen in the window, but not saved
  #kinds = ["manifest", "attack", "armor", "equipment"];
  #powers = [];  // all if it's empty
  #amount = 1;
  #items = [];

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const kinds = Object.entries(LOOT_KINDS)
      .map(([value, {label, icon, pack}]) => ({value, label, icon, pack, chosen: this.#kinds.includes(value)}));
    const packs = [...new Set(kinds.map(kind => kind.pack))];
    context.kindGroups = packs.map(pack => ({label: game.packs.get(pack).metadata.label, kinds: kinds.filter(kind => kind.pack == pack)}));
    context.powers = this.#kinds.includes("manifest") && Object.keys(POWER_CHANCES)
      .map(value => ({value, label: CYPHER_POWERS[value], chosen: this.#powers.includes(value)}));
    context.allPowers = !this.#powers.length;
    context.cannotRoll = !this.#kinds.length;
    context.amount = this.#amount;
    context.genres = chosenGenreNames(packs.map(pack => game.packs.get(pack))).join(", ") || game.i18n.localize("CYPHERSYSTEM.AllGenres");
    context.items = this.#items;
    context.isEmpty = !this.#items.length;
    context.sheetSettings = getDialogBackground();
    return context;
  }

  // The menu belongs to a button of this window
  async _preRender(context, options) {
    closeCharacterMenu();
    return super._preRender(context, options);
  }

  _onClose(options) {
    closeCharacterMenu();
    super._onClose(options);
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#kinds = [...this.form.querySelectorAll("[name=kinds]:checked")].map(input => input.value);
    this.#powers = [...this.form.querySelectorAll("[name=powers]:checked")].map(input => input.value);
    if (event.target.name == "allPowers" || this.#powers.length == Object.keys(POWER_CHANCES).length) this.#powers = [];
    this.render();
  }

  static #onChangeAmount(event, target) {
    this.#amount = Math.clamp(this.#amount + Number(target.dataset.change), 1, MAX_AMOUNT);
    this.render();
  }

  static async #onRoll() {
    const items = await randomLoot(this.#kinds, this.#amount, this.#powers.length ? this.#powers : undefined, this.#items);
    if (!items.length) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoMoreLoot"));
    this.#items.push(...items);
    await this.render();
    this.element.querySelector(".loot-item:last-child").scrollIntoView({block: "nearest"});
  }

  static #onOpen(event, target) {
    this.#items[target.dataset.index].sheet.render({force: true});
  }

  static #onRemove(event, target) {
    this.#items.splice(target.dataset.index, 1);
    this.render();
  }

  static #onRemoveAll() {
    this.#items = [];
    this.render();
  }

  static #onGive(event, target) {
    const getNote = this.#items.some(item => item.type == "cypher") ? cyphersOfLimit : null;
    toggleCharacterMenu(target, actor => this.#give(actor), {getNote});
  }

  async #give(actor) {
    const items = this.#items;
    this.#items = [];
    await giveLoot(actor, items);
    ui.notifications.info(game.i18n.format("CYPHERSYSTEM.ItemGiven", {item: items.map(item => item.name).join(", "), name: actor.name}));
    this.render();
  }

  // They are gone from the window, so that nobody gets them twice
  static async #onSend() {
    const items = this.#items;
    this.#items = [];
    await offerItems(items);
    this.render();
  }
}

export function openLoot() {
  const window = foundry.applications.instances.get(LootSheet.DEFAULT_OPTIONS.id) ?? new LootSheet();
  window.render({force: true});
}
