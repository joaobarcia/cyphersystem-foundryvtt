/**
* Extend the basic ActorSheet with some very simple modifications
* @extends {ActorSheet}
*/
import {CypherActorSheet} from "./actor-sheet.js";

export class CypherActorSheetNPC extends CypherActorSheet {

  static DEFAULT_OPTIONS = {
    classes: ["npc"],
  }

  static PARTS = {
    npc: { template: "systems/cyphersystem/templates/actor-sheets/npc-sheet.html", scrollable: [".scrollable.active"] }
  }

  static TABS = {
    primary: {
      tabs: [
        { id: 'description', cssClass: "item", label: "CYPHERSYSTEM.Description" },
        { id: 'notes', cssClass: "item", label: "CYPHERSYSTEM.Notes" },
        { id: 'items', cssClass: "item", label: "CYPHERSYSTEM.Inventory" }, // not limited
        { id: 'settings', cssClass: "item narrow", icon: "fa-item fa-solid fa-gear" } // not limited
      ],
      initial: 'description'
    },
    limited: {
      tabs: [
        { id: 'description', cssClass: "item", label: "CYPHERSYSTEM.Description" },
      ],
      initial: 'description'
    }
  }

  // Older NPCs have their text in the notes, so the sheet opens there if there is no description
  constructor(...args) {
    super(...args);
    const {description, notes} = this.actor.system;
    if (!description && notes) this.tabGroups.primary = "notes";
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    context.sheetSettings.rollButtons = false;
    if (context.sheetSettings.isLimited && this.actor.flags.cyphersystem?.olderEdition) {
      context.enrichedHTML.description = introduction(context.enrichedHTML.description);
    }
    return context;
  }
}

/**
 * Creatures of the older edition have an introduction, and then paragraphs such as "Motive:" and "Combat:". Players with
 * limited permission only see the introduction.
 */
function introduction(html) {
  const {body} = new DOMParser().parseFromString(html, "text/html");
  const elements = [...body.children];
  const first = elements.findIndex(({firstChild}) => firstChild?.nodeName == "STRONG" && firstChild.textContent.trim().endsWith(":"));
  if (first >= 0) for (const element of elements.slice(first)) element.remove();
  return body.innerHTML;
}
