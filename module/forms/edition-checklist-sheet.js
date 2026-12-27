/**
 * What to check by hand after switching to the new Cypher, for each character. It updates itself while the GM edits sheets.
 */

import {charactersToCheck, creaturesToCheck, setDamageSeverities, severityOfDamage} from "../utilities/edition-checklist.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

const HOOKS = ["createActor", "updateActor", "deleteActor", "createItem", "updateItem", "deleteItem"];

// Explanations, in the same order as the findings of a character
export const FINDINGS = ["FreelyUse", "Weapons", "Wounds", "Recovery", "Shields", "Skills", "Creatures", "Texts"].map(key => ({
  label: `CYPHERSYSTEM.Checklist.${key}`,
  text: `CYPHERSYSTEM.Checklist.${key}Hint`
}));

export class EditionChecklistSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-edition-checklist",
    classes: ["cyphersystem", "edition-window", "themed", "theme-light"],
    position: {width: 680, height: 760},
    window: {title: "CYPHERSYSTEM.Checklist.Title", resizable: true},
    actions: {
      openEntry: this.#onOpenEntry,
      toggleDone: this.#onToggleDone,
      setSeverities: this.#onSetSeverities
    }
  };

  static PARTS = {
    content: {template: "systems/cyphersystem/templates/forms/edition-checklist-sheet.html", scrollable: [".edition-content"]}
  };

  #hooks = [];
  #openDetails = new Set();
  #refresh = foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 200);

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const done = game.settings.get("cyphersystem", "editionChecklistDone");

    context.explanations = FINDINGS;
    context.characters = charactersToCheck().map(({actor, findings}) => ({
      uuid: actor.uuid,
      id: actor.id,
      name: actor.name,
      done: done.includes(actor.id),
      findings: findings.map(({label, entries}) => ({
        label: `CYPHERSYSTEM.Checklist.${label}`,
        entries: entries.map(entry => ({...entry, uuid: entry.uuid ?? actor.uuid}))
      }))
    }));
    context.creatures = creaturesToCheck().map(actor => ({
      uuid: actor.uuid,
      name: actor.name,
      damage: actor.system.combat.damage,
      severity: "CYPHERSYSTEM.Wound" + severityOfDamage(actor.system.combat.damage).capitalize()
    }));
    context.isFinished = context.characters.length == 0 && context.creatures.length == 0;
    context.open = Object.fromEntries([...this.#openDetails].map(name => [name, true]));
    return context;
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    this.#hooks = HOOKS.map(name => [name, Hooks.on(name, this.#refresh)]);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    for (const details of this.element.querySelectorAll("details")) {
      details.addEventListener("toggle", () => {
        if (details.open) this.#openDetails.add(details.dataset.name);
        else this.#openDetails.delete(details.dataset.name);
      });
    }
  }

  _onClose(options) {
    super._onClose(options);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
  }

  // An item, or a character with the tab where this is changed
  static async #onOpenEntry(event, target) {
    const document = await fromUuid(target.dataset.uuid);
    const {tab} = target.dataset;
    document?.sheet.render({force: true, ...(tab && {tab: {primary: tab, gm: tab}})});
  }

  static async #onToggleDone(event, target) {
    const done = new Set(game.settings.get("cyphersystem", "editionChecklistDone"));
    if (target.checked) done.add(target.dataset.id);
    else done.delete(target.dataset.id);
    await game.settings.set("cyphersystem", "editionChecklistDone", [...done]);
    this.render();
  }

  static async #onSetSeverities(event, target) {
    target.disabled = true;
    const amount = await setDamageSeverities();
    ui.notifications.info(game.i18n.format("CYPHERSYSTEM.Checklist.CreaturesChanged", {amount: amount}));
    this.render();
  }
}

// Once after switching to the new Cypher
export async function showChecklistAfterSwitch() {
  if (!game.users.activeGM?.isSelf || !game.settings.get("cyphersystem", "showEditionChecklist")) return;
  await game.settings.set("cyphersystem", "showEditionChecklist", false);
  new EditionChecklistSheet().render({force: true});
}
