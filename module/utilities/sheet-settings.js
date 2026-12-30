/**
 * New UI: the sections and options in the settings tab of a character.
 *
 * An option can have these parts: a toggle, a text, selects, a sort toggle, or several checks or texts.
 * Children depend on the option above them. The hint is the key of the tooltip, which an icon after the name shows.
 */

const SEVERITIES = {minor: "CYPHERSYSTEM.WoundMinor", moderate: "CYPHERSYSTEM.WoundModerate", major: "CYPHERSYSTEM.WoundMajor"};
const CURRENCIES = ["Copper", "Silver", "Gold", "Platinum", "Mithral", "Adamantine"];

export function settingsSections(actor, context) {
  const teen = actor.system.basic.unmaskedForm == "Teen";
  const settings = actor.system.settings;

  // The name and value of a field
  function field(path, extra = {}) {
    return {name: "system." + path, value: foundry.utils.getProperty(actor.system, path), ...extra};
  }

  // The names of the lists of a type
  function categories(path, type) {
    const names = {1: type == "Ability" ? "Abilities" : type == "Equipment" ? "Equipment" : type + "s", 2: type + "CategoryTwo", 3: type + "CategoryThree", 4: type + "CategoryFour"};
    return Object.entries(names).map(([number, name]) => field(`${path}.labelCategory${number}`, {placeholder: "CYPHERSYSTEM." + name}));
  }

  function character() {
    const general = teen ? "teen.settings.general" : "settings.general";
    const wounds = teen ? "teen.combat.wounds" : "combat.wounds";
    const pool = teen ? actor.system.teen.settings.general.additionalPool : settings.general.additionalPool;
    return [
      {
        label: "CYPHERSYSTEM.FreelyUse", hint: "CombatFreelyUse",
        checks: ["mediumWeapon", "heavyWeapon", "lightArmor", "mediumArmor", "heavyArmor"].map(name =>
          field("settings.combat.freelyUse." + name, {label: "CYPHERSYSTEM." + name[0].toUpperCase() + name.slice(1)}))
      },
      {
        label: "CYPHERSYSTEM.Options.ExtraWounds", hint: "CombatWounds",
        selects: Object.entries(SEVERITIES).map(([severity, label]) => field(`${wounds}.${severity}.extra`, {label, choices: numbers(0, 3)}))
      },
      !teen && {
        label: "CYPHERSYSTEM.Options.Recoveries", hint: "CombatRecoveries",
        selects: [
          field("settings.combat.numberOneActionRecoveries", {label: "CYPHERSYSTEM.RecoveryAction", choices: numbers(1, 7)}),
          field("settings.combat.numberTenMinuteRecoveries", {label: "CYPHERSYSTEM.RecoveryMinutes", choices: numbers(0, 2)})
        ]
      },
      {
        label: "CYPHERSYSTEM.AdditionalPoolSetting", hint: "GeneralAdditionalPoolActive",
        toggle: field(general + ".additionalPool.active"),
        text: field(general + ".additionalPool.label", {placeholder: "CYPHERSYSTEM.AdditionalPool"})
      },
      !teen && pool.active && {
        child: true, label: "CYPHERSYSTEM.Options.HasEdge", hint: "GeneralAdditionalPoolHasEdge",
        toggle: field(general + ".additionalPool.hasEdge")
      },
      {label: "CYPHERSYSTEM.RollTwoD20", hint: "GeneralRollTwoD20", toggle: field(general + ".rollTwoD20")}
    ];
  }

  function lists() {
    const byPrice = settings.equipment.materials.displayMode == "price";

    // A list that can be turned off and have another name
    function list(path, label, hint, placeholder, sort) {
      return {
        label: "CYPHERSYSTEM." + label, hint, sort,
        toggle: field(path + ".active"),
        text: placeholder && field(path + ".label", {placeholder: "CYPHERSYSTEM." + placeholder})
      };
    }

    return [
      {
        label: "CYPHERSYSTEM.Skills",
        sort: field("settings.skills.sortByRating", {label: "CYPHERSYSTEM.Options.SortByRating", hint: "SkillsSortByRating"})
      },
      !teen && list("settings.skills.powerShifts", "PowerShifts", "SkillsPowerShifts", "PowerShifts"),
      list("settings.combat.armor", "ArmorList", "CombatArmor"),
      list("settings.combat.ammo", "AmmoList", "CombatAmmo"),
      list("settings.combat.lastingDamage", "LastingAndPermanentDamageSetting", "CombatLastingDamage"),
      list("settings.equipment.cyphers", "Cyphers", "EquipmentCyphersActive", "Cyphers",
        field("settings.equipment.cyphers.sortByType", {label: "CYPHERSYSTEM.Options.SortByType", hint: "EquipmentCyphersSortByType"})),
      list("settings.equipment.artifacts", "Artifacts", "EquipmentArtifacts", "Artifacts"),
      list("settings.equipment.oddities", "Oddities", "EquipmentOddities", "Oddities"),
      list("settings.equipment.materials", "CraftingMaterial", "EquipmentMaterialsActive", "IotumAndParts",
        field("settings.equipment.materials.sortByLevel", {
          label: "CYPHERSYSTEM.Options." + (byPrice ? "SortByPrice" : "SortByLevel"), hint: "EquipmentMaterialsSortByLevel"
        })),
      settings.equipment.materials.active && {
        child: true, label: "CYPHERSYSTEM.DisplayMode", hint: "EquipmentMaterialsDisplayMode",
        selects: [field("settings.equipment.materials.displayMode", {choices: context.materialsDisplayModeChoices})]
      }
    ];
  }

  function names() {
    return [
      !teen && {label: "CYPHERSYSTEM.Skills", hint: "SkillsLabelCategory", texts: categories("settings.skills", "Skill")},
      !teen && {
        label: "CYPHERSYSTEM.Abilities", hint: "AbilitiesLabel",
        texts: [...categories("settings.abilities", "Ability"), field("settings.abilities.labelSpells", {placeholder: "CYPHERSYSTEM.Spells"})]
      },
      {label: "CYPHERSYSTEM.Equipment", hint: "EquipmentLabelCategory", texts: categories("settings.equipment", "Equipment")},
      !teen && settings.general.tags.active && {label: "CYPHERSYSTEM.Tags", hint: "GeneralTagsLabelCategory", texts: categories("settings.general.tags", "Tag")}
    ];
  }

  function display() {
    const currency = settings.equipment.currency;
    const count = Number(currency.numberCategories);
    const currencies = CURRENCIES.slice(0, count).map((name, index) =>
      field("settings.equipment.currency.labelCategory" + (index + 1), {placeholder: "CYPHERSYSTEM." + (count == 1 ? "Shins" : name)}));
    return [
      {
        label: "CYPHERSYSTEM.ItemButtons", hint: "GeneralItemButtons",
        selects: [field("settings.general.itemButtons", {choices: context.itemButtonsChoices})]
      },
      {
        label: "CYPHERSYSTEM.Currency", hint: "EquipmentCurrencyActive",
        toggle: field("settings.equipment.currency.active"),
        selects: [field("settings.equipment.currency.numberCategories", {choices: numbers(1, 6)})]
      },
      currency.active && {child: true, label: "CYPHERSYSTEM.Options.Names", hint: "EquipmentCurrencyLabelCategory", texts: currencies.reverse()},
      currency.active && {
        child: true, label: "CYPHERSYSTEM.Options.HideNames", hint: "EquipmentCurrencyHideLabels",
        toggle: field("settings.equipment.currency.hideLabels")
      },
      {label: "CYPHERSYSTEM.ShowPrice", hint: "GeneralShowPrice", selects: [field("settings.general.showPrice", {choices: context.showPriceChoices})]},
      {label: "CYPHERSYSTEM.HideArchive", hint: "GeneralHideArchive", toggle: field("settings.general.hideArchive")},
      {label: "CYPHERSYSTEM.HideEmptyCategories", hint: "GeneralHideEmptyCategories", toggle: field("settings.general.hideEmptyCategories")},
      {label: "CYPHERSYSTEM.Options.HideStar", hint: "GeneralHideFavoriteButton", toggle: field("settings.general.hideFavoriteButton")}
    ];
  }

  function rules() {
    if (teen) return [];
    const strange = settings.general.gameMode == "Strange";
    return [
      {label: "CYPHERSYSTEM.GameMode", hint: "GeneralGameMode", selects: [field("settings.general.gameMode", {choices: context.gameModeChoices})]},
      {label: "CYPHERSYSTEM.Focus", hint: "GeneralHasFocus", toggle: field("settings.general.hasFocus")},
      {
        label: "CYPHERSYSTEM.AdditionalSentenceField", hint: "GeneralAdditionalSentence",
        toggle: field("settings.general.additionalSentence.active"),
        text: field("settings.general.additionalSentence.label", {placeholder: "CYPHERSYSTEM." + (strange ? "Recursion" : "AdditionalSentence")})
      },
      {
        label: "CYPHERSYSTEM.Stress", hint: "CombatStressActive",
        toggle: field("settings.combat.stress.active"),
        text: field("settings.combat.stress.label", {placeholder: "CYPHERSYSTEM.Stress"})
      },
      settings.combat.stress.active && {
        child: true, label: "CYPHERSYSTEM.SupernaturalStressLabel", hint: "CombatStressSupernaturalStress",
        toggle: field("settings.combat.stress.supernaturalStressActive"),
        text: field("settings.combat.stress.supernaturalStressLabel", {placeholder: "CYPHERSYSTEM.Options.SupernaturalStress"})
      },
      {label: "CYPHERSYSTEM." + (strange ? "ShowTagsInRecursionTab" : "ShowTagsTab"), hint: "GeneralTagsActive", toggle: field("settings.general.tags.active")}
    ];
  }

  const sections = {Character: character(), Lists: lists(), Categories: names(), Display: display(), Rules: rules()};
  return Object.entries(sections)
    .map(([id, options]) => ({id, label: "CYPHERSYSTEM.Options." + id, open: id == "Character", options: options.filter(Boolean)}))
    .filter(section => section.options.length > 0);
}

function numbers(first, last) {
  const choices = {};
  for (let number = first; number <= last; number++) choices[number] = String(number);
  return choices;
}

// Foundry restores the scroll position before it opens the sections, when the tab is still too short. So open them first.
export function openSections(element, states) {
  for (const section of element.querySelectorAll("details[data-sync]")) section.open = states[section.dataset.sync] ?? section.open;
}
