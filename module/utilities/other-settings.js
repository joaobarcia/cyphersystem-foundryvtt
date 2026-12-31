/**
 * New UI: the sections and options in the settings tabs of items, and of actors other than characters. In the same format
 * as those of characters in sheet-settings.js.
 */

const LISTS = {
  attacks: ["Attacks"], ammo: ["Ammo"], armor: ["Armor"], cyphers: ["Cyphers", "Cyphers"], artifacts: ["Artifacts", "Artifacts"],
  oddities: ["Oddities", "Oddities"], materials: ["CraftingMaterial", "IotumAndParts"]
};

const label = key => "CYPHERSYSTEM." + key;

function fieldOf(document) {
  return (path, extra = {}) => ({name: "system." + path, value: foundry.utils.getProperty(document.system, path), ...extra});
}

// Only the first section is open
function toSections(sections) {
  return Object.entries(sections)
    .map(([id, options]) => ({id, label: label("Options." + id), options: options.filter(Boolean)}))
    .filter(section => section.options.length > 0)
    .map((section, index) => ({...section, open: index == 0}));
}

export function actorSettings(actor) {
  const field = fieldOf(actor);
  const toggle = (key, path, hint) => ({label: label(key), hint, toggle: field(path)});
  const isMarker = actor.type == "marker";

  const General = [
    !isMarker && {label: label("InitiativeBonus"), hint: "OtherInitiativeBonus", text: field("settings.general.initiativeBonus", {type: "number"})},
    isMarker && {
      ...toggle("CountQuantityOnInitiative", "settings.general.isCounter", "OtherCounter"),
      text: field("settings.general.counting", {type: "number"})
    },
    actor.type == "companion" && toggle("SortSkillsByRating", "settings.skills.sortByRating", "SkillsSortByRating"),
    toggle("HideArchive", "settings.general.hideArchive", "GeneralHideArchive"),
    ...(isMarker ? ["Notes", "Description", "Equipment"].map(tab => toggle("Hide" + tab, "settings.general.hide" + tab, "OtherHideTab")) : [])
  ];
  const Lists = Object.entries(LISTS).map(([list, [name, placeholder]]) => ({
    ...toggle(name, `settings.equipment.${list}.active`, "OtherList"),
    text: placeholder && field(`settings.equipment.${list}.label`, {placeholder: label(placeholder)})
  }));
  return toSections({General, Lists});
}

export function itemSettings(item, context) {
  const field = fieldOf(item);
  const {actor} = context;
  const inCharacter = actor?.type == "pc";
  const general = item.system.settings?.general ?? {};
  const unmasked = actor?.system.settings.general.gameMode == "Unmasked";
  const option = (key, hint, parts) => ({label: label(key), hint, ...parts});
  const select = (path, choices) => ({selects: [field(path, {choices})]});
  const number = path => ({text: field(path, {type: "number", placeholder: "0"})});
  const roll = "settings.rollButton.";
  const {type} = item;
  const hasRoll = ["ability", "attack", "power-shift", "skill"].includes(type);
  const isTag = ["tag", "recursion"].includes(type);

  function generalOptions() {
    const categories = {ability: context.abilityCategoryChoices, skill: context.skillCategoryChoices, equipment: context.equipmentCategoryChoices, tag: context.tagsCategoryChoices}[type];
    const canSort = inCharacter && categories && (type == "tag" || type == "equipment" || general.unmaskedForm == "Mask");
    const kind = (type == "cypher") ? "Cypher" : "Artifact";
    return [
      canSort && option("SortUnder", "ItemSorting", select("settings.general.sorting", categories)),
      canSort && general.sorting == "Spell" && {child: true, ...option("Tier", "ItemSpellTier", select("settings.general.spellTier", context.spellTierChoices))},
      type == "attack" && option("UsedAs", "ItemAction", select("settings.general.action", context.attackActionChoices)),
      type == "ability" && inCharacter && option("UsedAs", "ItemAction", select("settings.general.action", context.abilityActionChoices)),
      type == "skill" && option("UseForDefense", "ItemDefense", select("settings.general.defense", context.defenseChoices)),
      type == "skill" && option("UseAsInitiativeRoll", "ItemInitiative", {toggle: field("settings.general.initiative")}),
      ["ability", "skill"].includes(type) && inCharacter && unmasked
        && option("UnmaskedForm", "ItemUnmaskedForm", select("settings.general.unmaskedForm", context.unmaskedFormChoices)),
      ["cypher", "artifact"].includes(type) && option("NameOfUnidentified" + kind, "ItemUnidentified", {
        text: field("settings.general.nameUnidentified", {placeholder: label("Unidentified" + kind)})
      }),
      type == "tag" && option("ExclusiveTag", "ItemExclusive", {toggle: field("exclusive")})
    ];
  }

  function rollOptions() {
    if (!hasRoll) return [];
    const isAttack = type == "attack";
    return [
      !["skill", "attack"].includes(type) && option("SkillLevel", "ItemSkill", select(roll + "skill", context.skillRatingChoices)),
      option("Assets", "ItemAssets", select(roll + "assets", context.numberAssetChoices)),
      !isAttack && type != "power-shift" && option("DifficultyModifier", "ItemModifier", {
        ...select(roll + "stepModifier", context.stepModifierChoices), ...number(roll + "additionalSteps")
      }),
      option("Bonus", "ItemBonus", number(roll + "bonus")),
      type != "ability" && option("Pool", "ItemPool", select(roll + "pool", context.poolChoices.withAnyPool)),
      type != "ability" && option("PoolCost", "ItemPoolCost", number(roll + "additionalCost")),
      !general.initiative && !isAttack && option("Damage", "ItemDamage", number(roll + "damage"))
    ];
  }

  function effortOptions() {
    if (!hasRoll) return [];
    return [
      option("EffortForTask", "ItemEffort", select(roll + "effort1", context.effortLevelChoices)),
      !general.initiative && option("EffortForDamage", "ItemEffort", select(roll + "effort3", context.effortLevelChoices)),
      !general.initiative && option("DamageLevelEffort", "ItemDamagePerEffort", number(roll + "damagePerLOE")),
      option("EffortForOther", "ItemEffort", select(roll + "effort2", context.effortLevelChoices)),
      option("FreeLevelsOfEffort", "ItemFreeEffort", select(roll + "freeEffort", context.effortLevelChoices))
    ];
  }

  function statOptions() {
    if (!isTag) return [];
    return ["Might", "Speed", "Intellect"].flatMap(pool => {
      const path = "settings.statModifiers." + pool.toLowerCase();
      return [option(pool + "Pool", "ItemStat", number(path + ".value")), option(pool + "Edge", "ItemStat", number(path + ".edge"))];
    });
  }

  function macroOptions() {
    const uuid = path => ({text: field(path, {placeholder: label("macroUuid")})});
    if (isTag) return [option(type == "tag" ? "ExecuteMacroTag" : "ExecuteMacroRecursion", "ItemMacro", uuid("settings.macroUuid"))];
    if (!hasRoll) return [];
    return [
      option("ExecuteMacro", "ItemMacro", uuid(roll + "macroUuid")),
      option("ExecuteMacroAsGM", "ItemMacroAsGM", {toggle: field(roll + "macroExecuteAsGM")})
    ];
  }

  function priceOptions() {
    if (!["ammo", "armor", "artifact", "attack", "cypher", "equipment", "material", "oddity"].includes(type)) return [];
    return [
      option("PriceCategory", "ItemPrice", select("price.category", context.priceCategoryChoices)),
      option("PriceTag", "ItemPrice", {text: field("price.priceTag", {placeholder: label("PriceTag")})})
    ];
  }

  function copyOptions() {
    const copies = {ability: ["skill", "attack", "armor"], attack: ["equipment"], armor: ["equipment"]}[type];
    if (!actor || !copies) return [];
    return [option("CopyAs", "ItemCopy", {
      buttons: copies.map(copy => ({action: "copyAs" + copy.capitalize(), label: "TYPES.Item." + copy}))
    })];
  }

  return toSections({
    General: generalOptions(), Roll: rollOptions(), Effort: effortOptions(), Stats: statOptions(),
    Price: priceOptions(), Macro: macroOptions(), Copy: copyOptions()
  });
}
