/**
 * Damage to a Pool, with a preview of what happens. In the same style as the All-in-One Roll.
 */

import {applyPoolDamage, damageToSeverity, determineWoundTarget, getWounds} from "../utilities/wound-utilities.js";
import {getDialogBackground} from "./sheet-customization.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class PoolDamageSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-pool-damage",
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "themed", "theme-light"],
    position: {width: 480},
    window: {title: "CYPHERSYSTEM.PoolDamage", resizable: false},
    form: {handler: this.#onSubmit, closeOnSubmit: true},
    actions: {increase: this.#onIncrease, decrease: this.#onDecrease}
  };

  static PARTS = {
    form: {template: "systems/cyphersystem/templates/forms/pool-damage-sheet.html"}
  };

  #choice = {pool: "Might", damage: 1};

  get #teen() {
    return this.options.actor.system.basic.unmaskedForm == "Teen";
  }

  #points(pool) {
    const {system} = this.options.actor;
    return (this.#teen ? system.teen : system).pools[pool.toLowerCase()].value;
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const {pool, damage} = this.#choice;
    const points = this.#points(pool);
    context.pools = ["Might", "Speed", "Intellect"].map(name => ({
      name, label: "CYPHERSYSTEM." + name, selected: name == pool
    }));
    context.damage = damage;
    context.nothing = damage < 1;
    context.summary = game.i18n.format("CYPHERSYSTEM.Options.PoolChange", {
      pool: game.i18n.localize("CYPHERSYSTEM." + pool), before: points, after: Math.max(points - damage, 0)
    });
    context.consequence = this.#consequence(damage - points);
    context.sheetSettings = getDialogBackground();
    return context;
  }

  #consequence(excess) {
    const severity = damageToSeverity(excess);
    if (!severity) return game.i18n.localize("CYPHERSYSTEM.Options.NoWound");
    const target = determineWoundTarget(getWounds(this.options.actor, this.#teen), severity);
    return game.i18n.format(target == severity ? "CYPHERSYSTEM.Options.ExcessWound" : "CYPHERSYSTEM.Options.ExcessWoundOverflow", {
      excess, wound: game.i18n.localize("CYPHERSYSTEM.Wound" + target.capitalize()).toLowerCase()
    });
  }

  #readForm() {
    const {pool, damage} = this.form.elements;
    this.#choice = {pool: pool.value, damage: Math.max(parseInt(damage.value) || 0, 0)};
  }

  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event);
    this.#readForm();
    this.render();
  }

  #change(amount) {
    this.#readForm();
    this.#choice.damage = Math.max(this.#choice.damage + amount, 0);
    this.render();
  }

  static #onIncrease() {
    this.#change(1);
  }

  static #onDecrease() {
    this.#change(-1);
  }

  static async #onSubmit() {
    this.#readForm();
    const {actor} = this.options;
    const {pool, damage} = this.#choice;
    if (damage < 1) return;
    const wound = await applyPoolDamage(actor, pool, damage, this.#teen);
    if (wound?.dead) ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.WoundDead", {name: actor.name}));
  }
}
