import {isNewCypher} from "./rules-edition.js";
import {getWounds} from "./wound-utilities.js";

/**
 * Data for add-on modules that support this system, but don't know the wounds of the new Cypher,
 * or that expect the system to describe its items.
 */

export function activateAddOns() {
  const isActive = id => game.modules.get(id)?.active;
  // After the modules have prepared their own data. Health Estimate also does this in "setup", but adds its hook earlier.
  if (isActive("healthEstimate")) Hooks.once("setup", activateHealthEstimate);
  if (isActive("party-overview")) Hooks.once("setup", activatePartyOverview);
  if (isActive("item-piles")) Hooks.once("item-piles-ready", activateItemPiles);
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
