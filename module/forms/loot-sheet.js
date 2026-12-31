/**
 * New UI: the GM rolls items for a list, and gives them to a character or offers them in the chat. The bar in gm-bar.js opens the window.
 */

import {closeCharacterMenu, cyphersOfLimit, toggleCharacterMenu} from "../utilities/character-menu.js";
import {CYPHER_POWERS} from "../utilities/cypher-types.js";
import {chosenGenreNames} from "../utilities/genres.js";
import {offerItems} from "../utilities/offered-items.js";
import {giveLoot, LOOT_KINDS, POWER_CHANCES, randomLoot} from "../utilities/loot.js";
import {itemTooltip} from "./content-page-sheet.js";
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

  // Stay the same when the window is opened again, until Foundry is reloaded
  static #kinds = ["manifest", "attack", "armor", "equipment"];
  static #powers = [];  // all if it's empty
  static #amount = 1;

  #items = [];

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const kinds = Object.entries(LOOT_KINDS)
      .map(([value, {label, icon, pack}]) => ({value, label, icon, pack, chosen: LootSheet.#kinds.includes(value)}));
    const packs = [...new Set(kinds.map(kind => kind.pack))];
    context.kindGroups = packs.map(pack => ({label: game.packs.get(pack).metadata.label, kinds: kinds.filter(kind => kind.pack == pack)}));
    context.powers = LootSheet.#kinds.includes("manifest") && Object.keys(POWER_CHANCES)
      .map(value => ({value, label: CYPHER_POWERS[value], chosen: LootSheet.#powers.includes(value)}));
    context.allPowers = !LootSheet.#powers.length;
    context.cannotRoll = !LootSheet.#kinds.length;
    context.amount = LootSheet.#amount;
    context.genres = chosenGenreNames(packs.map(pack => game.packs.get(pack))).join(", ") || game.i18n.localize("CYPHERSYSTEM.AllGenres");
    context.items = this.#items.map(item => ({item, tooltip: itemTooltip(item)}));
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
    LootSheet.#kinds = [...this.form.querySelectorAll("[name=kinds]:checked")].map(input => input.value);
    LootSheet.#powers = [...this.form.querySelectorAll("[name=powers]:checked")].map(input => input.value);
    if (event.target.name == "allPowers" || LootSheet.#powers.length == Object.keys(POWER_CHANCES).length) LootSheet.#powers = [];
    this.render();
  }

  static #onChangeAmount(event, target) {
    LootSheet.#amount = Math.clamp(LootSheet.#amount + Number(target.dataset.change), 1, MAX_AMOUNT);
    this.render();
  }

  static async #onRoll() {
    const items = await randomLoot(LootSheet.#kinds, LootSheet.#amount, LootSheet.#powers.length ? LootSheet.#powers : undefined, this.#items);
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
    this.close();
  }

  // They are gone from the window, so that nobody gets them twice
  static async #onSend() {
    const items = this.#items;
    this.#items = [];
    await offerItems(items);
    this.close();
  }
}

export function openLoot() {
  const window = foundry.applications.instances.get(LootSheet.DEFAULT_OPTIONS.id) ?? new LootSheet();
  window.render({force: true});
}
