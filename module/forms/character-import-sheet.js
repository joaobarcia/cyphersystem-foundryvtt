/**
 * Import a character from the official character generator. Afterwards, the window shows what to check.
 */

import {convertCharacter, isFoundryExport, isGeneratorCharacter} from "../utilities/character-import.js";
import {isNewCypher} from "../utilities/rules-edition.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

export class CharacterImportSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    id: "cypher-character-import",
    classes: ["cyphersystem", "edition-window", "themed", "theme-light"],
    position: {width: 480},
    window: {title: "CYPHERSYSTEM.Import.Title", resizable: true},
    actions: {
      chooseFile: this.#onChooseFile,
      openEntry: this.#onOpenEntry
    }
  };

  static PARTS = {
    content: {template: "systems/cyphersystem/templates/forms/character-import-sheet.html", scrollable: [".edition-content"]}
  };

  #result = null;
  #error = "";

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.error = this.#error;
    if (!this.#result) return context;

    const {actor, checks} = this.#result;
    context.actor = actor;
    // All items with the same note together
    const groups = Map.groupBy(checks, check => check.note);
    context.checks = [...groups].map(([note, entries]) => ({
      note: note,
      entries: entries.map(({name}) => ({name: name, uuid: actor.items.find(item => item.name == name)?.uuid ?? actor.uuid}))
    }));
    return context;
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    this.element.querySelector("input[type=file]")?.addEventListener("change", (event) => this.#import(event.target.files[0]));
  }

  static #onChooseFile() {
    this.element.querySelector("input[type=file]").click();
  }

  static async #onOpenEntry(event, target) {
    const document = await fromUuid(target.dataset.uuid);
    document?.sheet.render({force: true});
  }

  async #import(file) {
    if (!file) return;
    try {
      const data = readFile(await file.text());
      const {actor, checks} = await convertCharacter(data);
      this.#result = {actor: await Actor.create(actor), checks: checks};
      this.#error = "";
      await this.#result.actor.sheet.render({force: true, position: {left: 100}});
    } catch (error) {
      console.error(error);
      this.#error = (error instanceof ImportError) ? error.message : "CYPHERSYSTEM.Import.Failed";
    }
    await this.render();
    this.bringToFront();
  }
}

class ImportError extends Error {}

function readFile(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ImportError("CYPHERSYSTEM.Import.WrongFile");
  }
  if (isFoundryExport(data)) throw new ImportError("CYPHERSYSTEM.Import.FoundryFile");
  if (!isGeneratorCharacter(data)) throw new ImportError("CYPHERSYSTEM.Import.WrongFile");
  return data;
}

// A button in the list of actors, for everyone who can create one
export function addImportButton(html) {
  const buttons = html.querySelector(".directory-header .header-actions");
  if (!isNewCypher() || !buttons || buttons.querySelector(".cypher-import") || !game.user.can("ACTOR_CREATE")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cypher-import";
  button.dataset.tooltip = "CYPHERSYSTEM.Import.ButtonHint";
  const logo = document.createElement("img");
  const color = document.body.classList.contains("theme-light") ? "black" : "white";
  logo.src = `systems/cyphersystem/icons/background/compatible-cypher-${color}.png`;
  logo.alt = "";
  logo.width = logo.height = 34;
  button.append(logo, game.i18n.localize("CYPHERSYSTEM.Import.Title"));
  button.addEventListener("click", () => new CharacterImportSheet().render({force: true}));
  buttons.append(button);
}
