/**
* Extend the basic ActorSheet with some very simple modifications
* @extends {ApplicationV2}
*/

import {CypherActorSheet, compatibleLogo} from "../actor/actor-sheet.js";
import {CypherItemSheet} from "../item/item-sheet.js";
import {isNewUI} from "../utilities/ui-style.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

export class SheetCustomization extends HandlebarsApplicationMixin(ApplicationV2) {
  
  static DEFAULT_OPTIONS = {
    tag: 'form',
    id: "sheet-cusomization-defaults",
    classes: ["cyphersystem", "sheet", "sheet-customization"],
    position: {
      top: 150,
      width: 650,
    },
    window: {
      title: "CYPHERSYSTEM.SettingSheetCustomizationLabel",
      resizable: false,
    },
    form: {
      handler: this.#onSubmitForm,
      closeOnSubmit: false,
      submitOnChange: true,
      submitOnClose: true,
    }
  }

  static PARTS = {
    form: {
      template: "systems/cyphersystem/templates/forms/sheet-customization.html",
    }
  }

  _initializeApplicationOptions(options) {
    return styleWindow(super._initializeApplicationOptions(options), 620);
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    // Basic data
    context.backgroundImage = getBackgroundImage();
    context.backgroundImagePath = getBackgroundImagePath();
    context.backgroundImageOverlayOpacity = getBackgroundImageOverlayOpacity();

    context.backgroundIcon = getBackgroundIcon();
    context.backgroundIconPath = getBackgroundIconPath();
    context.backgroundIconOpacity = getBackgroundIconOpacity();

    context.logoImage = getLogoImage();
    context.logoImagePath = getLogoImagePath();
    context.logoImageOpacity = getLogoImageOpacity();

    context.sheetCustomizationChoices = {
      "backgroundImage": {
        "foundry": "CYPHERSYSTEM.BGImageFoundry",
        "cypher-blue": "CYPHERSYSTEM.BGImageCypherBlue",
        "plain metal": "CYPHERSYSTEM.BGImageMetal",
        "paper": "CYPHERSYSTEM.BGImagePaper",
        "plain pride": "CYPHERSYSTEM.BGImagePride",
        "plain blue": "CYPHERSYSTEM.BGImagePlainBlue",
        "plain green": "CYPHERSYSTEM.BGImagePlainGreen",
        "plain grey": "CYPHERSYSTEM.BGImagePlainGrey",
        "plain purple": "CYPHERSYSTEM.BGImagePlainPurple",
        "plain red": "CYPHERSYSTEM.BGImagePlainRed",
        "plain yellow": "CYPHERSYSTEM.BGImagePlainYellow",
        "custom": "CYPHERSYSTEM.BGImageCustom"
      },
      "backgroundIcon": {
        "none": "CYPHERSYSTEM.BGIconNone",
        "bat": "CYPHERSYSTEM.BGIconBat",
        "bat-mask": "CYPHERSYSTEM.BGIconBatMask",
        "battered-axe": "CYPHERSYSTEM.BGIconBatteredAxe",
        "battle-gear": "CYPHERSYSTEM.BGIconBattleGear",
        "bear": "CYPHERSYSTEM.BGIconBear",
        "bow-arrow": "CYPHERSYSTEM.BGIconBowArrow",
        "circuitry": "CYPHERSYSTEM.BGIconCircuitry",
        "csrd-logo": "CYPHERSYSTEM.BGIconCypherLogo",
        "holy-symbol": "CYPHERSYSTEM.BGIconHolySymbol",
        "hood": "CYPHERSYSTEM.BGIconHood",
        "orb-wand": "CYPHERSYSTEM.BGIconOrbWand",
        "wizard-staff": "CYPHERSYSTEM.BGIconWizardStaff",
        "wolf": "CYPHERSYSTEM.BGIconWolf",
        "custom": "CYPHERSYSTEM.BGIconCustom"
      },
      "logoImage": {
        "none": "CYPHERSYSTEM.CSLogoNone",
        "black": "CYPHERSYSTEM.CSLogoBlack",
        "white": "CYPHERSYSTEM.CSLogoWhite",
        "color": "CYPHERSYSTEM.CSLogoColor",
        "custom": "CYPHERSYSTEM.CSLogoCustom"
      }
    };

    // The New UI only has the logo, with a picture for each choice
    context.sheetSettings = getDialogBackground();
    context.logos = Object.entries(context.sheetCustomizationChoices.logoImage).map(([value, label]) => ({
      value, label, selected: value == context.logoImage,
      path: ["none", "custom"].includes(value) ? "" : compatibleLogo(value),
      icon: (value == "none") ? "fa-ban" : "fa-folder-open"
    }));

    // Return data
    return context;
  }

  /**
  * Event listeners for roll engine dialog sheets
  */
  // activateListeners(html) {
  //   super.activateListeners(html);

  //   let data = this.object;
  // }

  static async #onSubmitForm(event, form, formData) {
    const data = formData.object;
    if (!isNewUI()) {
      await setBackgroundImage(data.backgroundImage);
      await setBackgroundImagePath(data.backgroundImagePath);
      await setBackgroundImageOverlayOpacity(data.backgroundImageOverlayOpacity);
      await setBackgroundIcon(data.backgroundIcon);
      await setBackgroundIconPath(data.backgroundIconPath);
      await setBackgroundIconOpacity(data.backgroundIconOpacity);
    }
    await setLogoImage(data.logoImage);
    if (data.logoImagePath !== undefined) {
      await setLogoImagePath(data.logoImagePath);
      await setLogoImageOpacity(data.logoImageOpacity);
    }
    await rerenderAllActorWindows();
    await this.render(true);
  };
}

async function rerenderAllActorWindows() {
  for (const window of foundry.applications.instances.values()) {
    if (window.rendered && 
      (window instanceof CypherActorSheet || window instanceof CypherItemSheet)) {
      window.render(false);
    }
  }
}

// Get functions. The backgrounds of the New UI depend on the Interface Style, so the ones chosen here are only for the Classic UI.
export function getBackgroundImage() {
  if (isNewUI()) return "cypher-blue";
  return game.settings.get("cyphersystem", "sheetCustomizationBackgroundImage");
}

export function getBackgroundImagePath() {
  return game.settings.get("cyphersystem", "sheetCustomizationBackgroundImagePath");
}

export function getBackgroundImageOverlayOpacity() {
  return game.settings.get("cyphersystem", "sheetCustomizationBackgroundImageOverlayOpacity");
}

// Background of the smaller windows, such as recoveries
// Small windows are light and wider in the New UI
export function styleWindow(options, width) {
  if (!isNewUI()) return options;
  options.classes = [...new Set([...options.classes, "sheet", "dialog", "themed", "theme-light"])];
  options.position.width = width;
  return options;
}

export function getDialogBackground() {
  const background = {
    backgroundImageBaseSetting: "background-image",
    backgroundImage: getBackgroundImage()
  };
  if (background.backgroundImage == "custom") {
    background.backgroundImagePath = "/" + getBackgroundImagePath();
    background.backgroundOverlayOpacity = getBackgroundImageOverlayOpacity();
  }
  return background;
}

export function getBackgroundIcon() {
  if (isNewUI()) return "none";
  return game.settings.get("cyphersystem", "sheetCustomizationBackgroundIcon");
}

export function getBackgroundIconPath() {
  return game.settings.get("cyphersystem", "sheetCustomizationBackgroundIconPath");
}

export function getBackgroundIconOpacity() {
  return game.settings.get("cyphersystem", "sheetCustomizationBackgroundIconOpacity");
}

export function getLogoImage() {
  return game.settings.get("cyphersystem", "sheetCustomizationLogoImage");
}

export function getLogoImagePath() {
  return game.settings.get("cyphersystem", "sheetCustomizationLogoImagePath");
}

export function getLogoImageOpacity() {
  return game.settings.get("cyphersystem", "sheetCustomizationLogoImageOpacity");
}

// Set functions
export function setBackgroundImage(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationBackgroundImage", value);
}

export function setBackgroundImagePath(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationBackgroundImagePath", value);
}

export function setBackgroundImageOverlayOpacity(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationBackgroundImageOverlayOpacity", value);
}

export function setBackgroundIcon(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationBackgroundIcon", value);
}

export function setBackgroundIconPath(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationBackgroundIconPath", value);
}

export function setBackgroundIconOpacity(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationBackgroundIconOpacity", value);
}

export function setLogoImage(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationLogoImage", value);
}

export function setLogoImagePath(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationLogoImagePath", value);
}

export function setLogoImageOpacity(value) {
  return game.settings.set("cyphersystem", "sheetCustomizationLogoImageOpacity", value);
}