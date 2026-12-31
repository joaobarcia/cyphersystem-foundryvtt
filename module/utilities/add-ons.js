import {compatibleLogo} from "../actor/actor-sheet.js";
import {getLogoImage, getLogoImagePath} from "../forms/sheet-customization.js";
import {isNewCypher} from "./rules-edition.js";
import {getWounds} from "./wound-utilities.js";

/**
 * Data for add-on modules that support this system, but don't know the wounds of the new Cypher,
 * or that expect the system to describe its items. Also dice for Dice So Nice.
 */

// Dice So Nice: dice for each interface style, with its fonts. Only dark dice glow, because numbers on light ones get hard to read.
const DICE = {
  standard: {
    foreground: "#a04a4e", background: "#141216", edge: "#2a2529", texture: "none", material: "plastic", font: "Modesto Condensed", labelInk: "glowing"
  },
  // Ivory
  fantasy: {foreground: "#3b1c08", background: "#d9c9a0", edge: "#d9c9a0", texture: "stone", material: "pristine", font: "Almendra"},
  scienceFiction: {
    foreground: "#8ff0ff", background: "#0a5a72", edge: "#07384a", texture: "metal", material: "metal", font: "Tomorrow", labelInk: "glowing"
  },
  horror: {
    foreground: "#6f9360", background: "#161815", edge: "#22261f", texture: "stone", material: "stone", font: "Special Elite", labelInk: "glowing"
  }
};

export function activateAddOns() {
  const isActive = id => game.modules.get(id)?.active;
  // After the modules have prepared their own data. Health Estimate also does this in "setup", but adds its hook earlier.
  if (isActive("healthEstimate")) Hooks.once("setup", activateHealthEstimate);
  if (isActive("party-overview")) Hooks.once("setup", activatePartyOverview);
  if (isActive("item-piles")) Hooks.once("item-piles-ready", activateItemPiles);
  if (isActive("dice-so-nice")) Hooks.once("diceSoNiceReady", activateDice);
}

const woundsOf = actor => getWounds(actor, actor.system.basic.unmaskedForm == "Teen");

/**
 * From 1 (unharmed) to 0 (dead). Major wounds count the most, because the last one is deadly.
 * Even all minor and moderate wounds together leave about half.
 */
export function woundFraction({minor, moderate, major}) {
  const share = ({value, max}) => Math.min(value / max, 1);
  return (1 - share(major)) * (1 - 0.35 * share(moderate)) * (1 - 0.2 * share(minor));
}

function activateHealthEstimate() {
  const provider = game.healthEstimate?.provider;
  if (!provider?.fraction) return;
  const fraction = provider.fraction.bind(provider);
  provider.fraction = token => {
    return isNewCypher() && token.actor?.type == "pc" ? woundFraction(woundsOf(token.actor)) : fraction(token);
  };
}

async function activatePartyOverview() {
  if (!isNewCypher()) return;
  try {
    const {availableSystemProviders, registerSystem} = await import(foundry.utils.getRoute("modules/party-overview/module/api.js"));
    const native = `native.${game.system.id}`;
    const Provider = availableSystemProviders[native].constructor;
    // Otherwise, it would stay the default
    delete availableSystemProviders[native];
    registerSystem(game.system.id, class extends Provider {
      get template() {
        return "systems/cyphersystem/templates/add-ons/party-overview.html";
      }

      getActorDetails(actor) {
        const details = super.getActorDetails(actor);
        return details && {...details, wounds: woundsOf(actor)};
      }
    });
  } catch (error) {
    console.warn("Cypher System | Party Overview can't show wounds.", error);
  }
}

function activateItemPiles() {
  game.itempiles.API.addSystemIntegration({
    // Not newer than the settings that Item Piles had for this system until 3.3, so those stay in existing worlds
    VERSION: "1.0.0",
    ACTOR_CLASS_TYPE: "pc",
    ITEM_QUANTITY_ATTRIBUTE: "system.basic.quantity",
    // Prices are categories, such as "expensive", so GMs set the amounts in Item Piles
    ITEM_PRICE_ATTRIBUTE: "flags.item-piles.system.price",
    ITEM_FILTERS: [{path: "type", filters: "ability,lasting-damage,power-shift,recursion,skill,tag"}],
    ITEM_SIMILARITIES: ["name", "type"],
    // The first kind of money on the character sheet. GMs can add the others in the settings of Item Piles.
    CURRENCIES: [{
      type: "attribute",
      name: game.i18n.localize("CYPHERSYSTEM.Currency"),
      img: "icons/commodities/currency/coins-plain-gold.webp",
      abbreviation: "{#} ¤",
      data: {path: "system.settings.equipment.currency.quantity1"},
      primary: true,
      exchangeRate: 1
    }]
  });
}

function activateDice(dice3d) {
  if (!isNewCypher()) return;
  const id = game.system.id;
  const choice = getLogoImage();
  const logo = choice == "none" ? "" : choice == "custom" ? getLogoImagePath() : compatibleLogo(choice);
  // Dice So Nice shows the path of any other file as text
  const hasLogo = /\.(png|jpe?g|gif|webp)$/i.test(logo);

  for (const [style, look] of Object.entries(DICE)) {
    dice3d.addColorset({
      name: `${id}-${style}`,
      description: game.i18n.localize(`CYPHERSYSTEM.DiceStyle.${style}`),
      category: game.system.title,
      outline: "none",
      // The Cypher logo has the color of the numbers
      labelComposite: choice == "custom" ? "source-over" : "tint",
      ...look
    });
  }

  dice3d.addSystem({id, name: game.system.title});
  // Dice So Nice adds a dot to 6 and 9, but with these fonts, the number covers it
  const numbers = last => Array.from({length: last}, (_, index) => [6, 9].includes(index + 1) ? `${index + 1}.` : String(index + 1));
  const addDie = (type, labels) => dice3d.addDicePreset({type, system: id, labels, labelScale: 0.62});
  addDie("d10", [...numbers(9), "0"]);
  addDie("d12", numbers(12));
  // The logo of the sheets instead of the 20
  addDie("d20", [...numbers(19), hasLogo ? logo : "20"]);

  // Only for players who haven't chosen their own dice
  const colorset = `${id}-${game.settings.get("cyphersystem", "interfaceStyle")}`;
  dice3d.addRole({id: "basic", defaults: {global: {system: id, colorset}}});
}
