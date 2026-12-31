import {withArticle} from "./article.js";
import {CYPHER_KINDS, CYPHER_POWERS, cypherKind, cypherPower} from "./cypher-types.js";
import {canUse} from "./item-use.js";
import {standardName} from "./cypher-style.js";
import {rulesLink} from "./rules-book.js";
import {byNameAscending} from "./sorting.js";
import {actionTiming, ARMOR_STEPS, isShieldBroken, WEAPONS} from "./rules-edition.js";
import {uiTheme} from "./ui-style.js";

const ARMOR_TYPES = {
  "light armor": "CYPHERSYSTEM.AttackTypeLight",
  "medium armor": "CYPHERSYSTEM.AttackTypeMedium",
  "heavy armor": "CYPHERSYSTEM.AttackTypeHeavy",
  "shield": "CYPHERSYSTEM.Shield",
  "artifact": "CYPHERSYSTEM.AttackTypeArtifact",
  "special ability": "CYPHERSYSTEM.AttackTypeAbility"
};

const ATTACK_TYPES = {
  "light weapon": "CYPHERSYSTEM.AttackTypeLight",
  "medium weapon": "CYPHERSYSTEM.AttackTypeMedium",
  "heavy weapon": "CYPHERSYSTEM.AttackTypeHeavy",
  "artifact": "CYPHERSYSTEM.AttackTypeArtifact",
  "special ability": "CYPHERSYSTEM.AttackTypeAbility"
};

const ATTACK_NAMES = {
  "light weapon": "CYPHERSYSTEM.LightWeapon",
  "medium weapon": "CYPHERSYSTEM.MediumWeapon",
  "heavy weapon": "CYPHERSYSTEM.HeavyWeapon",
  "artifact": "CYPHERSYSTEM.Artifact",
  "special ability": "CYPHERSYSTEM.SpecialAbility"
};

function attackNotes(item) {
  const timing = actionTiming(item);
  const notes = [
    (timing) ? game.i18n.localize(`CYPHERSYSTEM.${timing.capitalize()}Action`) : "",
    item.system.totalModified,
    item.system.basic.range,
    item.system.basic.notes
  ];
  return notes.filter(Boolean).join(", ");
}

function cypherKindText(item) {
  const kind = game.i18n.localize(CYPHER_KINDS[cypherKind(item)]);
  const power = cypherPower(item);
  return (power ? `${kind} (${game.i18n.localize(CYPHER_POWERS[power])})` : kind).toLowerCase();
}

export async function registerHandlebars() {
  Handlebars.registerHelper("expanded", function (itemID) {
    if (game.user.expanded != undefined) {
      return game.user.expanded[itemID] == true;
    } else {
      return false;
    }
  });

  Handlebars.registerHelper("recursion", function (actor, itemID) {
    let item = actor.items.get(itemID);
    let actorRecursion = !actor.getFlag("cyphersystem", "recursion") ? "" : actor.getFlag("cyphersystem", "recursion");
    let itemRecursion = "@" + item.name.toLowerCase();
    if (actorRecursion == itemRecursion) {
      return true;
    } else {
      return false;
    }
  });

  Handlebars.registerHelper("sum", function () {
    let sum = 0;
    for (let argument in arguments) {
      if (Number.isInteger(arguments[argument])) sum = sum + arguments[argument];
    }
    return sum;
  });

  Handlebars.registerHelper("woundBoxes", function (wounds, severity, isObserver) {
    const severityData = wounds[severity];
    if (!severityData) return "";
    const max = Math.min(6, Math.max(3, Number.parseInt(severityData.max, 10) || 3));
    const value = Math.min(Math.max(Number.parseInt(severityData.value, 10) || 0, 0), max);
    const disabled = (isObserver) ? "disabled" : "";
    let output = "";
    for (let i = 1; i <= max; i++) {
      const filled = (i <= value) ? "filled": "";
      let marker = "";
      if (severity == "moderate" && i == max) {
        marker = "H";
      } else if (severity == "major") {
        marker = (i < max) ? "H" : '<i class="fa-item fas fa-skull"></i>';
      }
      const markerHtml = (marker) ? `<span class="wound-marker">${marker}</span>` : "";
      output += `<a data-action="toggleWoundBox" class="wound-box ${filled} ${disabled}" data-severity="${severity}" data-box="${i}" aria-label="${i}">${markerHtml}</a>`
    }
    return output;
  });

  // The theme of Foundry that fits the interface style
  Handlebars.registerHelper("uiTheme", uiTheme);

  // The title of a section, as a link to a page of the rules, and to a heading on it
  Handlebars.registerHelper("rulesLink", function (key, page, anchor) {
    return new Handlebars.SafeString(rulesLink(game.i18n.localize(key), page, (typeof anchor == "string") ? anchor : null));
  });

  // "is a" or "is an", depending on the next word, or its placeholder
  Handlebars.registerHelper("withArticle", function (key, next, placeholder) {
    return withArticle(game.i18n.localize(key), next || game.i18n.localize(placeholder));
  });

  // Input that is as wide as its text, for the sentence of a character
  Handlebars.registerHelper("sentenceInput", function (name, value, placeholder, disabled) {
    const input = document.createElement("input");
    const text = game.i18n.localize(placeholder);
    input.type = "text";
    input.name = name;
    input.placeholder = text;
    input.size = Math.max(3, (value || text).length);
    input.setAttribute("value", value ?? "");
    input.toggleAttribute("disabled", disabled === true);
    return new Handlebars.SafeString(input.outerHTML);
  });

  // New UI: a click on a row rolls or uses the item, a click on its name shows the description
  Handlebars.registerHelper("rowAction", function (action, ...args) {
    const options = args.pop();
    const settings = options.data.root.sheetSettings;
    const possible = (action == "itemUse") ? canUse(args[0]) : settings.rollButtons == 1;
    return new Handlebars.SafeString(`data-action="${(possible && !settings.isObserver) ? action : "clickItemDescription"}"`);
  });

  Handlebars.registerHelper("enrichedHTMLItems", function (sheetData, type, itemID) {
    if (type == "description") return sheetData.enrichedHTML.itemDescription[itemID];
    if (type == "level") return sheetData.enrichedHTML.itemLevel[itemID];
    if (type == "depletion") return sheetData.enrichedHTML.itemDepletion[itemID];
  });

  Handlebars.registerHelper("cypherType", function (sheetData, itemID) {
    return sheetData.cypherType[itemID];
  });

  // New UI: columns for the type of an attack and for everything else
  Handlebars.registerHelper("attackType", function (item) {
    const key = ATTACK_TYPES[item.system.basic.type];
    return (key) ? game.i18n.localize(key) : "–";
  });

  Handlebars.registerHelper("armorType", function (item) {
    const key = ARMOR_TYPES[item.system.basic.type];
    return (key) ? game.i18n.localize(key) : "–";
  });

  // For example "standard" or "manifest (low)"
  Handlebars.registerHelper("cypherKind", cypherKindText);

  // What an item is, for example "Cypher, manifest (low)" or "Heavy weapon"
  Handlebars.registerHelper("itemNote", function (item) {
    const {type} = item.system.basic;
    if (item.type == "cypher") {
      return `${game.i18n.localize("TYPES.Item.cypher")}, ${cypherKindText(item)}`;
    }
    // Other weapons, such as grenades, have the type of special abilities
    if (item.type == "attack" && !(type in WEAPONS)) return game.i18n.localize("CYPHERSYSTEM.Weapon");
    return (type || game.i18n.localize("TYPES.Item." + item.type)).capitalize();
  });

  // Standard name of a manifest cypher that is shown with its fantasy or science fiction name
  Handlebars.registerHelper("standardName", standardName);

  // For example "3 Might"
  Handlebars.registerHelper("abilityCost", function (item) {
    const {cost, pool} = item.system.basic;
    if (!cost || cost == "0") return "";
    const key = ["Might", "Speed", "Intellect", "XP"].includes(pool) ? pool : "AnyPool";
    return cost + " " + game.i18n.localize("CYPHERSYSTEM." + key);
  });

  Handlebars.registerHelper("attackNotes", attackNotes);

  // Type and notes in one line, for example "medium weapon, long range"
  Handlebars.registerHelper("attackSummary", function (item) {
    const key = ATTACK_NAMES[item.system.basic.type];
    const type = (key) ? game.i18n.localize(key) : "";
    return [type, attackNotes(item)].filter(Boolean).join(", ");
  });

  // Classic UI: everything in parentheses
  Handlebars.registerHelper("createAttackNotes", function (item) {
    const outputArray = [];
    let output = "";

    // Add attack type
    if (item.system.basic.type == "light weapon") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.LightWeapon"));
    } else if (item.system.basic.type == "medium weapon") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.MediumWeapon"));
    } else if (item.system.basic.type == "heavy weapon") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.HeavyWeapon"));
    } else if (item.system.basic.type == "artifact") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.Artifact"));
    } else if (item.system.basic.type == "special ability") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.SpecialAbility"));
    }

    // Add First or Last action
    const timing = actionTiming(item);
    if (timing) outputArray.push(game.i18n.localize(`CYPHERSYSTEM.${timing.capitalize()}Action`));

    // Add total modified
    if (item.system.totalModified) {
      outputArray.push(item.system.totalModified);
    }

    // Add range
    if (item.system.basic.range) {
      outputArray.push(item.system.basic.range);
    }

    // Add notes
    if (item.system.basic.notes) {
      outputArray.push(item.system.basic.notes);
    }

    // Put everything together in the output
    if (outputArray.length >= 1) {
      output = "(" + outputArray.join(", ") + ")";
    }

    return output;
  });

  // Shows whether an ability is a First or Last action
  Handlebars.registerHelper("actionLabel", function (item) {
    const timing = actionTiming(item);
    return (timing) ? `(${game.i18n.localize(`CYPHERSYSTEM.${timing.capitalize()}Action`)})` : "";
  });

  // Wound boxes of a shield, grouped by severity
  Handlebars.registerHelper("shieldBoxes", function (item, isObserver) {
    const disabled = (isObserver) ? "disabled" : "";
    let output = `<b>${game.i18n.localize("CYPHERSYSTEM.ShieldWounds")}</b>`;
    for (const severity of ["minor", "moderate", "major"]) {
      const {value, max} = item.system.shield[severity];
      const label = game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize());
      output += `<span class="shield-severity">${label}</span>`;
      for (let i = 1; i <= max; i++) {
        output += `<a data-action="toggleShieldBox" class="wound-box ${(i <= value) ? "filled" : ""} ${disabled}" data-item-id="${item._id}" data-severity="${severity}" data-box="${i}" title="${label}"></a>`;
      }
    }
    if (isShieldBroken(item)) output += `<b class="wound-dead">${game.i18n.localize("CYPHERSYSTEM.ShieldBroken")}</b>`;
    return output;
  });

  // Steps by which armor eases block rolls and hinders dodge rolls
  Handlebars.registerHelper("armorStepsLabel", function (item) {
    const steps = ARMOR_STEPS[item.system.basic.type] ?? 0;
    return (steps) ? "+" + steps + "/−" + steps : "–";
  });

  Handlebars.registerHelper("createArmorNotes", function (item) {
    const outputArray = [];
    let output = "";

    // Add attack type
    if (item.system.basic.type == "light armor") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.LightArmor"));
    } else if (item.system.basic.type == "medium armor") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.MediumArmor"));
    } else if (item.system.basic.type == "heavy armor") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.HeavyArmor"));
    } else if (item.system.basic.type == "shield") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.Shield"));
    } else if (item.system.basic.type == "artifact") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.Artifact"));
    } else if (item.system.basic.type == "special ability") {
      outputArray.push(game.i18n.localize("CYPHERSYSTEM.SpecialAbility"));
    }

    // Add notes
    if (item.system.basic.notes) {
      outputArray.push(item.system.basic.notes);
    }

    // Put everything together in the output
    if (outputArray.length >= 1) {
      output = "(" + outputArray.join(", ") + ")";
    }

    return output;
  });

  Handlebars.registerHelper("tagOnItem", function (array, value) {
    if (!Array.isArray(array)) array = [];
    if (!value) value = "";
    if (array.includes(value)) {
      return "";
    } else {
      return "tag-inactive";
    }
  });

  Handlebars.registerHelper("activeTags", function (actorSheet, tagIDs, recursionIDs) {
    if (!Array.isArray(tagIDs)) tagIDs = [];
    if (!Array.isArray(recursionIDs)) recursionIDs = [];
    let tagArray = [];
    let recursionArray = [];
    let tagOutput = "";
    let recursionOutput = "";
    let isObserver = (actorSheet.sheetSettings.isObserver) ? "disabled" : "";

    for (let item of actorSheet.items) {
      if (item.type == "tag" && tagIDs.includes(item._id) && actorSheet.actor.system.settings.general.tags.active) {
        tagArray.push(item);
      } else if (item.type == "recursion" && recursionIDs.includes(item._id) && actorSheet.actor.system.settings.general.gameMode == "Strange") {
        recursionArray.push(item);
      }
    }

    tagArray.sort(byNameAscending);
    recursionArray.sort(byNameAscending);

    for (let tag of tagArray) {
      let inactive = (!tag.system.active) ? "tag-inactive" : "";
      let exclusive = (tag.system.exclusive) ? "<i class='fa-item fas fa-exclamation'></i>" : "";
      let title = (tag.system.active) ? game.i18n.format("CYPHERSYSTEM.ArchiveItemsWithTag", {tag: tag.name}) : game.i18n.format("CYPHERSYSTEM.UnarchiveItemsWithTag", {tag: tag.name});
      tagOutput = tagOutput + `<a class="tag-items ${inactive} ${isObserver}" data-action="toggleTag" data-item-id="${tag._id}" title="${title}">` + exclusive + `<i class="fa-item fas fa-hashtag"></i> ${tag.name}</a> `;
    }

    for (let recursion of recursionArray) {
      let inactive = (!recursion.system.active) ? "tag-inactive" : "";
      let title = game.i18n.format("CYPHERSYSTEM.TranslateToRecursion", {recursion: recursion.name});
      recursionOutput = recursionOutput + `<a class="tag-items ${inactive} ${isObserver}" data-action="toggleTag" data-item-id="${recursion._id}" title="${title}"><i class="fa-item fas fa-at"></i> ${recursion.name}</a> `;
    }

    if (tagOutput) tagOutput = "<p>" + tagOutput + "</p>";
    if (recursionOutput) recursionOutput = "<p>" + recursionOutput + "</p>";

    return recursionOutput + tagOutput;
  });

  Handlebars.registerHelper("itemPrice", function (actor, item) {
    if (!["category", "priceTag", "both"].includes(actor.system.settings.general.showPrice)) return;

    let priceString = "";
    let priceStringCategory = "";

    if (!item.system.price) {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.None");
      priceString = "<p>" + game.i18n.format("CYPHERSYSTEM.PriceDescription", {price: priceStringCategory}) + "</p>";

      return priceString;
    }

    let priceTag = item.system.price.priceTag;

    if (item.system.price.category == "none") {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.None");
    } else if (item.system.price.category == "inexpensive") {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.PriceInexpensive");
    } else if (item.system.price.category == "moderate") {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.PriceModerate");
    } else if (item.system.price.category == "expensive") {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.PriceExpensive");
    } else if (item.system.price.category == "very expensive") {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.PriceVeryExpensive");
    } else if (item.system.price.category == "exorbitant") {
      priceStringCategory = game.i18n.localize("CYPHERSYSTEM.PriceExorbitant");
    }

    if (actor.system.settings.general.showPrice == "category") {
      priceString = "<p>" + game.i18n.format("CYPHERSYSTEM.PriceDescription", {price: priceStringCategory}) + "</p>";
    } else if (actor.system.settings.general.showPrice == "priceTag") {
      if (priceTag != "") {
        priceString = "<p>" + game.i18n.format("CYPHERSYSTEM.PriceDescription", {price: priceTag}) + "</p>";
      } else {
        priceString = "<p>" + game.i18n.format("CYPHERSYSTEM.PriceDescription", {price: game.i18n.localize("CYPHERSYSTEM.None")}) + "</p>";
      }
    } else if (actor.system.settings.general.showPrice == "both") {
      if (priceTag != "") {
        priceString = "<p>" + game.i18n.format("CYPHERSYSTEM.PriceDescription", {price: priceStringCategory + "/" + item.system.price.priceTag}) + "</p>";
      } else {
        priceString = "<p>" + game.i18n.format("CYPHERSYSTEM.PriceDescription", {price: priceStringCategory}) + "</p>";
      }
    }

    return priceString;
  });

  Handlebars.registerHelper("translateItemPrice", function (price) {
    let priceString = "";

    if (price == "none") priceString = game.i18n.localize("CYPHERSYSTEM.None");
    else if (price == "inexpensive") priceString = game.i18n.localize("CYPHERSYSTEM.PriceInexpensive");
    else if (price == "moderate") priceString = game.i18n.localize("CYPHERSYSTEM.PriceModerate");
    else if (price == "expensive") priceString = game.i18n.localize("CYPHERSYSTEM.PriceExpensive");
    else if (price == "very expensive") priceString = game.i18n.localize("CYPHERSYSTEM.PriceVeryExpensive");
    else if (price == "exorbitant") priceString = game.i18n.localize("CYPHERSYSTEM.PriceExorbitant");

    return priceString;
  });
}