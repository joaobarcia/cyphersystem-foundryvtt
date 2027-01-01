/**
 * New UI: a window with the steps for a new character. The choices are explained in utilities/character-builder.js.
 * The character only changes at the end. Until then, the choices stay in this browser tab, also if the window is closed.
 */

import {
  abilityName, applyBuild, buildSteps, calculatePools, canBuild, canUseItem, canUseWeapon, changesOf, choosesItems, chosenEquipment, chosenSkill, chosenWeapons,
  clickSkill, cypherLimit, drawnCyphers, ITEM_AMOUNTS, itemsLeft, MAX_SHIFTS, missing, newBuild, openChoices, pointsLeft,
  POOLS, powerShifts, reminders, sentence, shiftsLeft, skillAmount, skillLevels, skillRating, takesBundle, weaponAmount, weaponsLeft, wounds
} from "../utilities/character-builder.js";
import {withArticle} from "../utilities/article.js";
import {CYPHER_KINDS, CYPHER_POWERS, cypherKind, cypherPower} from "../utilities/cypher-types.js";
import {drawCyphers, isRequested, redrawCypher, requestCypher, savedCyphers} from "../utilities/cypher-requests.js";
import {readBundle} from "../utilities/equipment-bundle.js";
import {fittingEntries} from "../utilities/genres.js";
import {isPortrait, photoThumbnail, portraits, PORTRAIT_TAGS, savePhoto} from "../utilities/portraits.js";
import {abilityTooltip, activateContentPage, itemTooltip, prepareContentPage, showArrows, showLocked} from "./content-page-sheet.js";
import {getDialogBackground} from "./sheet-customization.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

// Combat skills need tier 2
const LATER_SKILLS = ["Attacking", "Defending", "Gunnery"];
// Equipment of the same price
const ITEM_GROUPS = {attack: "CYPHERSYSTEM.Weapons", armor: "CYPHERSYSTEM.Armor", equipment: "CYPHERSYSTEM.Builder.OtherItems"};
// Pictures of the equipment bundle and of choosing everything, for each interface style
const EQUIPMENT_PICTURES = {
  standard: {bundle: "icons/containers/bags/pack-leather-strapped-tan.webp", own: "icons/commodities/currency/coins-plain-stack-gold.webp"},
  fantasy: {bundle: "icons/containers/bags/pack-leather-black-brown.webp", own: "icons/commodities/currency/coins-plain-pouch-gold.webp"},
  scienceFiction: {bundle: "icons/containers/chest/chest-tech-yellow.webp", own: "icons/commodities/currency/coins-assorted-mix-copper-silver-gold.webp"},
  horror: {bundle: "icons/containers/bags/sack-twisted-skull-purple.webp", own: "icons/commodities/currency/coins-assorted-mix-silver.webp"}
};
const WEIGHTS = {light: "light weapon", medium: "medium weapon", heavy: "heavy weapon"};

function localize(key, data) {
  return game.i18n.format("CYPHERSYSTEM.Builder." + key, data);
}

function getPack(name) {
  return game.packs.get("cyphersystem.new-cypher-" + name);
}

function byName(a, b) {
  return a.name.localeCompare(b.name, game.i18n.lang);
}

// Add or remove an entry. If there are too many, the oldest one is replaced.
function toggle(list, value, amount) {
  if (list.includes(value)) return list.filter(entry => entry != value);
  return [...list, value].slice(-amount);
}

// Names from the compendium, with their description as a tooltip
async function describeItems(uuids) {
  const items = await Promise.all(uuids.filter(Boolean).map(uuid => fromUuid(uuid)));
  return items.filter(Boolean).map(item => ({uuid: item.uuid, img: item.img, name: abilityName(item.name), tooltip: itemTooltip(item)}));
}

const isTooExpensive = item => ["very expensive", "exorbitant"].includes(item.system.price?.category);

// Some bundles have a very expensive weapon: "a heavy blaster" can be a heavy blaster rifle, but "a sword" isn't a greatsword
function isNamed(item, text) {
  if (!text) return false;
  const words = item.name.toLowerCase().split(" ");
  return text.toLowerCase().replace(/^an? /, "").split(" ").every(word => words.includes(word));
}

export class CharacterBuilderSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static LISTS_GENRES = true;  // changes with the genres of the world

  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "builder-window", "themed", "theme-light"],
    position: {width: 1080, height: 860},
    window: {title: "CYPHERSYSTEM.Builder.Title", resizable: true},
    form: {submitOnChange: false, closeOnSubmit: false},
    actions: {
      showStep: this.#onShowStep,
      showSection: this.#onShowSection,
      chooseEntry: this.#onChooseEntry,
      chooseAnother: this.#onChooseAnother,
      chooseRealWorld: this.#onChooseRealWorld,
      chooseAbility: this.#onChooseAbility,
      chooseBackground: this.#onRandomBackground,
      chooseOrigin: this.#onChooseOrigin,
      changeShift: this.#onChangeShift,
      changePoints: this.#onChangePoints,
      chooseEdge: this.#onChooseEdge,
      choosePool: this.#onChoosePool,
      chooseSkill: this.#onChooseSkill,
      chooseInability: this.#onChooseInability,
      toggleExtraSkill: this.#onToggleExtraSkill,
      chooseSkillOption: this.#onChooseSkillOption,
      chooseBundle: this.#onChooseBundle,
      chooseItem: this.#onChooseItem,
      changeItem: this.#onChangeItem,
      togglePrice: this.#onTogglePrice,
      chooseWeapon: this.#onChooseWeapon,
      drawCyphers: this.#onDrawCyphers,
      redrawCypher: this.#onRedrawCypher,
      requestCypher: this.#onRequestCypher,
      showPortraits: this.#onShowPortraits,
      choosePortrait: this.#onChoosePortrait,
      uploadPortrait: this.#onUploadPortrait,
      browsePortrait: this.#onBrowsePortrait,
      startOver: this.#onStartOver,
      applyBuild: this.#onApply
    }
  };

  static PARTS = {
    form: {template: "systems/cyphersystem/templates/forms/character-builder-sheet.html", scrollable: [".builder-content"]}
  };

  constructor({actor, ...options}) {
    super({...options, id: `character-builder-${actor.id}`});
    this.actor = actor;
    const saved = sessionStorage.getItem(this.#storageKey);
    this.#build = saved ? {...newBuild(), ...JSON.parse(saved)} : newBuild();
  }

  #build;
  #entries = {};  // documents of the chosen entries
  #equipment;     // documents of all equipment
  #step = "type";
  #isApplying = false;
  #isDrawing = false;
  #hooks = [];
  #openPrices = new Set();  // price categories that show their items

  get title() {
    return `${super.title}: ${this.actor.name}`;
  }

  get #storageKey() {
    return `cyphersystem.build.${this.actor.uuid}`;
  }

  #change() {
    sessionStorage.setItem(this.#storageKey, JSON.stringify(this.#build));
    return this.render();
  }

  /* Context */

  async #loadEntries() {
    this.#entries = {};
    for (const [step, uuid] of Object.entries(this.#build.entries)) {
      const entry = await fromUuid(uuid);
      if (entry) this.#entries[step] = entry;
    }
  }

  get #steps() {
    return buildSteps(this.#build, this.#entries, {
      useSpecies: game.settings.get("cyphersystem", "useSpecies"),
      drawCyphers: game.settings.get("cyphersystem", "drawCyphers")
    });
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    await this.#loadEntries();
    // Not only in this browser tab, so that nobody can draw again by starting over
    this.#build.cyphers = savedCyphers(this.actor);
    const [build, entries, steps] = [this.#build, this.#entries, this.#steps];
    const step = steps.find(({id}) => id == this.#step) ?? steps[0];
    this.#step = step.id;
    const index = steps.indexOf(step);

    context.sheetSettings = getDialogBackground();
    context.sentence = this.#prepareSentence();
    context.steps = steps.map(other => {
      const list = missing(other, build, entries, steps);
      return {
        id: other.id,
        label: localize("Step." + other.id),
        isActive: other == step,
        isDone: !list.length && other.id != "summary",
        note: list.length && other.id != "summary" ? this.#describe(list[0]) : this.#noteOf(other)
      };
    });
    // The summary shows what is missing in all steps, except for what depends on another one of them
    const tasksOf = other => missing(other, build, entries, steps).map(entry => ({...entry, text: this.#describeTask(other, entry), step: entry.key == "Type" ? "type" : other.id}));
    const tasks = (step.id == "summary") ? steps.flatMap(tasksOf).filter(({key}) => key != "Type") : tasksOf(step);
    context.step = {id: step.id, tasks};
    context.canStartOver = !foundry.utils.objectsEqual({...build, cyphers: []}, newBuild());
    context.next = steps[index + 1]?.id;
    context.previous = steps[index - 1]?.id;
    context.nextLabel = context.next && localize("Step." + context.next);
    context[step.pack ? "choice" : step.id] = step.pack ? await this.#prepareEntry(step) : await this.#prepareStep(step.id);
    return context;
  }

  #describe({key, number, name}) {
    return localize("Missing" + key + (number > 1 ? "Many" : ""), {number, name});
  }

  // Within the step, there is space to say more
  #describeTask(step, entry) {
    if (entry.key == "Type") return localize("Choose.type");
    if (entry.key == "Entry") return localize("Choose." + step.id);
    if (entry.key == "Abilities") return localize("ChooseInFlowchart" + (entry.number > 1 ? "Many" : ""), {number: entry.number});
    return this.#describe(entry);
  }

  // What was chosen, next to the name of the step
  #noteOf({id, pack}) {
    if (id == "type" && this.#build.realWorld) return localize("RealWorld");
    if (pack) return this.#entries[id]?.name ?? "";
    if (id == "identity") return this.#name;
    return "";
  }

  get #name() {
    return this.#build.name ?? this.actor.name;
  }

  #prepareSentence() {
    const parts = sentence(this.#build, this.#entries, this.#steps);
    const part = (key, label) => ({text: parts[key] || game.i18n.localize("CYPHERSYSTEM." + label), isEmpty: !parts[key], step: key});
    // "I am a" until the character has a name
    const name = this.#build.name?.trim();
    const descriptor = part("descriptor", "Descriptor");
    const start = {word: withArticle(name ? game.i18n.localize("CYPHERSYSTEM.IsA") : localize("IAm"), descriptor.text)};
    const list = [...(name ? [{text: name, step: "identity"}] : []), start, descriptor];
    if (this.#steps.some(({id}) => id == "species")) list.push(part("species", "Species"));
    list.push(part("type", "Type"));
    if (!this.#build.realWorld) list.push({word: game.i18n.localize("CYPHERSYSTEM.Who")}, part("focus", "Focus"));
    return list;
  }

  // The list of all types, for example, or the page of the chosen one
  async #prepareEntry({id, pack}) {
    const entry = this.#entries[id];
    if (id == "type" && this.#build.realWorld) return {isRealWorld: true, profession: this.#build.profession};
    if (entry) {
      const page = entry.pages.contents[0];
      const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(page.text.content, {relativeTo: page});
      const content = prepareContentPage(entry, enriched);
      // What can be chosen at later tiers isn't a choice for a new character
      for (const section of content.sections.slice(1)) delete section.choose;
      return {page: content};
    }
    const others = new Set(Object.entries(this.#build.entries).filter(([step]) => step != id).map(([, uuid]) => uuid));
    const cards = fittingEntries(getPack(pack))
      .filter(({uuid}) => !others.has(uuid))
      .map(({uuid, name, flags}) => ({uuid, name, img: flags?.cyphersystem?.icon}));
    return {cards: cards.sort(byName), canBeRealWorld: id == "type"};
  }

  #prepareStep(id) {
    switch (id) {
      case "powers": return this.#preparePowers();
      case "pools": return this.#preparePools();
      case "skills": return this.#prepareSkills();
      case "equipment": return this.#prepareEquipment();
      case "cyphers": return this.#prepareCyphers();
      case "identity": return this.#prepareIdentity();
      case "summary": return this.#prepareSummary();
    }
  }

  // By default, players can't upload files, and only trusted players can see those on the server
  async #prepareCyphers() {
    const [build, entries, steps] = [this.#build, this.#entries, this.#steps];
    const cyphers = (await Promise.all(drawnCyphers(build, entries, steps).map(uuid => fromUuid(uuid)))).filter(Boolean);
    const limit = cypherLimit(build, entries, steps);
    const number = Math.max(limit - build.cyphers.length, 0);
    return {
      hint: localize("CyphersHint", {limit}),
      button: number && this.#describe({key: "Cyphers", number}),
      canRedraw: game.user.isGM,
      list: await Promise.all(cyphers.map(async cypher => ({
        uuid: cypher.uuid,
        name: cypher.name,
        img: cypher.img,
        isRequested: isRequested(this.actor, cypher.uuid),
        kind: [CYPHER_KINDS[cypherKind(cypher)], CYPHER_POWERS[cypherPower(cypher)]].filter(label => label && label != CYPHER_POWERS[""])
          .map(label => game.i18n.localize(label)).join(" · "),
        description: await foundry.applications.ux.TextEditor.implementation.enrichHTML(cypher.system.description, {relativeTo: cypher})
      })))
    };
  }

  #prepareIdentity() {
    const [canUpload, canBrowse] = ["FILES_UPLOAD", "FILES_BROWSE"].map(permission => game.user.can(permission));
    // At first, the portraits fit the interface style
    const style = game.settings.get("cyphersystem", "interfaceStyle");
    this.#portraitTag ??= style in PORTRAIT_TAGS ? style : "";
    const tags = Object.entries({"": "CYPHERSYSTEM.Builder.PortraitsAll", ...PORTRAIT_TAGS}).map(([value, label]) => ({value, label, isChosen: value == this.#portraitTag}));
    return {name: this.#name, img: this.#build.img ?? this.actor.img, canUpload, canBrowse, canChange: canUpload || canBrowse, tags, portraits};
  }

  async #preparePowers() {
    const {originAbilities} = changesOf(this.#entries.type);
    const origins = [];
    for (const uuid of originAbilities?.from ?? []) {
      const ids = (changesOf(await fromUuid(uuid)).abilities ?? []).map(ability => foundry.utils.parseUuid(ability.uuid).id);
      origins.push(...await getPack("abilities").getDocuments({_id__in: ids}));
    }
    const left = shiftsLeft(this.#build, this.#entries.type);
    return {
      left,
      originLeft: this.#build.origin ? 0 : 1,
      origins: origins.sort(byName).map(item => ({
        uuid: item.uuid, name: abilityName(item.name), img: item.img, tooltip: abilityTooltip(item.system.description), isChosen: this.#build.origin == item.uuid
      })),
      shifts: (await powerShifts()).map(({name, description}) => {
        const shifts = this.#build.shifts[name] ?? 0;
        return {name, description, shifts, canAdd: left > 0 && shifts < MAX_SHIFTS};
      })
    };
  }

  #preparePools() {
    const {pools: choices, hasEdge} = openChoices(this.#entries, this.#steps);
    const left = pointsLeft(this.#build);
    const label = pool => game.i18n.localize("CYPHERSYSTEM." + pool.capitalize());
    return {
      left,
      list: calculatePools(this.#build, this.#entries, this.#steps).map(pool => ({...pool, label: label(pool.pool), canAdd: left > 0})),
      choices: choices.map(choice => ({
        ...choice,
        left: choice.from.includes(this.#build.poolChoices[choice.id]) ? 0 : 1,
        // In the column of their Pool
        options: POOLS.map(pool => ({pool, label: label(pool), isOffered: choice.from.includes(pool), isChosen: this.#build.poolChoices[choice.id] == pool}))
      })),
      edgeLeft: this.#build.edge ? 0 : 1,
      edges: hasEdge && POOLS.map(pool => ({pool, label: label(pool), isChosen: this.#build.edge == pool}))
    };
  }

  async #prepareSkills() {
    const build = this.#build;
    const descriptions = new Map((await getPack("skills").getDocuments()).map(({uuid, system}) => [uuid, system.description]));
    // The description, and what another click does
    const tooltip = (uuid, hint) => {
      const text = (descriptions.get(uuid) ?? "") + (hint ? `<p class="builder-hint">${hint.replaceAll("\n", "<br>")}</p>` : "");
      return text && abilityTooltip(text);
    };
    const choices = openChoices(this.#entries, this.#steps).skills;
    const levels = skillLevels(build, this.#entries, this.#steps);
    const left = skillAmount(build) - build.skills.length;
    // The badge of a skill that was chosen, here or in another part of this step
    const badge = uuid => {
      const level = levels.get(uuid) ?? 0;
      if (!level) return "";
      const rating = game.i18n.localize("CYPHERSYSTEM." + skillRating(level));
      return level > 1 ? localize("ChosenTwice", {rating}) : rating;
    };
    // What another click does
    const ownHint = uuid => {
      const level = levels.get(uuid) ?? 0;
      if (!level) return "";
      if (!build.skills.includes(uuid)) return localize("SpecializeHint");
      if (level > 1) return localize("RemoveSkillHint");
      return localize(left > 0 ? "SpecializeHint" : "RemoveSkillFullHint");
    };
    const optionHint = (uuid, isChosen) => {
      if (levels.get(uuid) != 1) return "";
      return localize(isChosen ? "SpecializeBelowHint" : "SpecializeHint");
    };
    const skills = fittingEntries(getPack("skills")).filter(({name}) => !LATER_SKILLS.includes(name)).sort(byName);
    return {
      amount: skillAmount(build),
      left,
      inabilityLeft: build.inability ? 0 : 1,
      realWorld: build.realWorld,
      extraSkill: build.extraSkill,
      choices: choices.map(choice => ({
        ...choice,
        left: chosenSkill(build, choice) ? 0 : 1,
        options: choice.from.map(uuid => {
          const isChosen = chosenSkill(build, choice) == uuid;
          return {uuid, name: fromUuidSync(uuid)?.name, badge: badge(uuid), tooltip: tooltip(uuid, optionHint(uuid, isChosen)), isChosen, isTaken: !isChosen && (levels.get(uuid) >= 2 || build.inability == uuid)};
        }),
        isFixed: choice.from.length == 1
      })),
      list: skills.map(({uuid, name}) => ({
        uuid, name, badge: badge(uuid), tooltip: tooltip(uuid, ownHint(uuid)), isChosen: build.skills.includes(uuid), isTaken: build.inability == uuid || (levels.get(uuid) >= 2 && !build.skills.includes(uuid))
      })),
      inabilities: build.extraSkill && skills.map(({uuid, name}) => ({uuid, name, tooltip: tooltip(uuid), isChosen: build.inability == uuid, isTaken: levels.has(uuid)}))
    };
  }

  // Equipment for the genres of the world and of the type
  async #loadEquipment(type) {
    const pack = getPack("equipment");
    this.#equipment ??= await pack.getDocuments();
    const genres = type?.flags.cyphersystem?.genres ?? (this.#build.realWorld ? ["real-world"] : []);
    const uuids = new Set(fittingEntries(pack).map(({uuid}) => uuid));
    return this.#equipment.filter(item => {
      const own = item.flags.cyphersystem?.genres ?? [];
      return uuids.has(item.uuid) && (!own.length || !genres.length || own.some(genre => genres.includes(genre)));
    }).sort(byName);
  }

  // The first price category that isn't complete
  #nextPrice() {
    return Object.keys(ITEM_AMOUNTS).find(category => itemsLeft(this.#build, category) > 0);
  }

  async #prepareEquipment() {
    const build = this.#build;
    const type = build.realWorld ? null : this.#entries.type;
    const hasBundle = !!changesOf(type).equipmentBundle?.length;
    const bundle = hasBundle && readBundle(type);
    const usesBundle = takesBundle(build, type);
    const amount = weaponAmount(build, type);
    const chosen = chosenWeapons(build, type);
    const documents = await this.#loadEquipment(type);
    const ownWeapons = changesOf(type).chooseWeapon ?? 0;
    const describe = item => ({uuid: item.uuid, name: item.name, img: item.img, tooltip: itemTooltip(item)});
    if (this.#shownStep != "equipment") this.#openPrices = new Set(Object.keys(ITEM_AMOUNTS));
    return {
      hasBundle,
      pictures: EQUIPMENT_PICTURES[game.settings.get("cyphersystem", "interfaceStyle")] ?? EQUIPMENT_PICTURES.standard,
      takesBundle: usesBundle,
      ownHint: localize("OwnHint" + (ownWeapons > 1 ? "Weapons" : ownWeapons ? "Weapon" : ""), {number: ownWeapons}),
      bundle: usesBundle && await this.#describeItems(bundle.items),
      restOfBundle: usesBundle && bundle.rest.join(", "),
      bundleWeapon: usesBundle && bundle.weapon,
      left: weaponsLeft(build, type),
      hint: type ? "CYPHERSYSTEM.Builder.OtherEquipment" : "",
      // Only those that the character can use without being hindered, and that a new character could own
      weapons: amount > 0 && Object.entries(WEIGHTS).map(([weight, weaponType]) => ({
        label: localize("Weapons." + weight),
        list: documents.filter(item => item.system.basic.type == weaponType && canUseWeapon(item, type) && (!isTooExpensive(item) || isNamed(item, usesBundle && bundle.weapon) || chosen.includes(item.uuid)))
          .map(item => ({...describe(item), isChosen: chosen.includes(item.uuid)}))
      })),
      categories: choosesItems(build, type) && Object.keys(ITEM_AMOUNTS).map(category => {
        const left = itemsLeft(build, category);
        const items = documents.filter(item => item.system.price?.category == category && canUseItem(item, build, type)).map(item => {
          const number = build.items[category]?.[item.uuid] ?? 0;
          return {...describe(item), type: item.type, number, canAdd: left > 0, isFull: !number && left <= 0};
        });
        return {
          category, left,
          isOpen: this.#openPrices.has(category),
          chosen: items.filter(({number}) => number).map(({name, number}) => number > 1 ? `${number} × ${name}` : name).join(", "),
          label: localize("Items." + category),
          groups: Object.entries(ITEM_GROUPS).map(([type, label]) => ({label, list: items.filter(item => item.type == type)})).filter(({list}) => list.length)
        };
      })
    };
  }

  async #describeItems(items) {
    const list = await describeItems(items.map(({uuid}) => uuid));
    return list.map((item, index) => ({...item, name: items[index].amount > 1 ? `${items[index].amount} × ${item.name}` : item.name}));
  }

  async #prepareSummary() {
    const [build, entries, steps] = [this.#build, this.#entries, this.#steps];
    const type = build.realWorld ? {} : changesOf(entries.type);
    const hasPowers = steps.some(({id}) => id == "powers");
    const abilities = [
      ...(type.abilities ?? []).map(({uuid}) => uuid),
      ...steps.filter(({pack}) => pack == "foci").flatMap(({id}) => build.abilities[id] ?? []),
      ...(hasPowers ? [build.origin] : [])
    ];
    const levels = skillLevels(build, entries, steps);
    const skills = (await describeItems([...levels.keys()])).sort(byName).map(skill => ({
      ...skill, amount: levels.get(skill.uuid) > 1 ? game.i18n.localize("CYPHERSYSTEM." + skillRating(levels.get(skill.uuid))) : ""
    }));
    const shifts = hasPowers ? (await powerShifts()).filter(({name}) => build.shifts[name]) : [];
    const equipment = chosenEquipment(build, entries.type);
    const extra = wounds(entries, steps);
    const label = severity => game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize());
    const enrich = html => foundry.applications.ux.TextEditor.implementation.enrichHTML(html);
    return {
      identity: this.#prepareIdentity(),
      pools: this.#preparePools().list,
      rows: [
        {label: "CYPHERSYSTEM.Abilities", items: await describeItems(abilities)},
        {label: "CYPHERSYSTEM.Skills", items: skills},
        {label: "CYPHERSYSTEM.Inability", items: await describeItems(build.extraSkill ? [build.inability] : [])},
        {label: "CYPHERSYSTEM.PowerShifts", items: shifts.map(({name, description}) => ({name, amount: build.shifts[name], tooltip: abilityTooltip(description)}))},
        {label: "CYPHERSYSTEM.ContentPage.MoreWounds", items: Object.entries(extra).filter(([, number]) => number)
          .map(([severity, number]) => ({name: label(severity), amount: `+${number}`}))},
        {label: "CYPHERSYSTEM.Equipment", items: [...await this.#describeItems(equipment.items), ...await describeItems(chosenWeapons(build, entries.type))]},
        {label: "CYPHERSYSTEM.Builder.RestOfBundle", text: equipment.rest.join(", ")},
        {label: "CYPHERSYSTEM.Cyphers", items: await describeItems(drawnCyphers(build, entries, steps))}
      ].filter(({items, text}) => items?.length || text),
      reminders: await Promise.all(reminders(build, entries, steps).map(async ({name, html}) => ({name, html: await enrich(html)})))
    };
  }

  /* Rendering */

  // The GM answers requests for other cyphers on another computer
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    const refresh = () => {
      if (!this.#isDrawing && !this.#isApplying && this.rendered) this.render();
    };
    const ofActor = message => message.flags.cyphersystem?.cypherRequest?.actorUuid == this.actor.uuid;
    const listen = (name, isRelevant) => this.#hooks.push([name, Hooks.on(name, (...args) => { if (isRelevant(...args)) refresh(); })]);
    listen("updateActor", (actor, changes) => actor == this.actor && foundry.utils.hasProperty(changes, "flags.cyphersystem.startingCyphers"));
    listen("updateChatMessage", ofActor);
    listen("deleteChatMessage", ofActor);
  }

  _onClose(options) {
    super._onClose(options);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
    this.#hooks = [];
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const content = this.element.querySelector(".builder-content");
    if (content.dataset.step != this.#shownStep) content.scrollTop = 0;
    this.#shownStep = content.dataset.step;

    activateContentPage(content, {followsCursor: false, isActive: chart => this.#activeCharts.has(chart)});
    for (const chart of content.querySelectorAll(".content-page-chart")) this.#activeCharts.add(chart);
    this.#activateFlowchart(content);
    this.#activateBackgrounds(content);
    this.#activatePortraits(content);
    if (this.#showsPortrait) content.scrollTo({top: 0, behavior: "smooth"});
    this.#showsPortrait = false;
    content.querySelector("[name=characterName]")?.addEventListener("change", (event) => {
      this.#build.name = event.target.value;
      this.#change();
    });
    content.querySelector("[name=portraitFile]")?.addEventListener("change", (event) => this.#uploadPortrait(event.target.files[0]));
    content.querySelector("[name=profession]")?.addEventListener("change", (event) => {
      this.#build.profession = event.target.value;
      this.#change();
    });
  }

  #shownStep = "";

  #portraitTag;
  #isSavingPortrait = false;
  #showsPortrait = false;  // after choosing one in the gallery, the large version comes into view

  // Photos have a spinner until they are painted. Without internet, only the paintings are there.
  #activatePortraits(content) {
    const img = this.#build.img;
    for (const button of content.querySelectorAll(".portrait-gallery button")) {
      const {path, photo, tags} = button.dataset;
      button.hidden = !!this.#portraitTag && !tags.split(",").includes(this.#portraitTag);
      button.ariaPressed = isPortrait({path, photo}, img);
      if (button.hidden || !button.classList.contains("loading")) continue;
      photoThumbnail(Number(photo)).then(address => {
        button.querySelector("img").src = address;
        button.classList.remove("loading");
      }, () => button.remove());
    }
  }

  // The flowchart and the portraits stay the same elements, because new ones would flash with every choice
  _syncPartState(partId, newElement, priorElement, state) {
    const [chart, before] = [newElement, priorElement].map(element => element.querySelector(".content-page-chart"));
    const first = element => element?.querySelector("button")?.dataset.uuid;
    if (chart && first(chart) == first(before)) chart.replaceWith(before);
    const [gallery, galleryBefore] = [newElement, priorElement].map(element => element.querySelector(".portrait-gallery"));
    if (gallery && galleryBefore) gallery.replaceWith(galleryBefore);
    super._syncPartState(partId, newElement, priorElement, state);
  }

  #activeCharts = new WeakSet();  // flowcharts that already have their tooltips

  // Abilities of the first tier can be chosen in the flowchart. It looks the same as in the window for advancing.
  #activateFlowchart(content) {
    const chart = content.querySelector(".content-page-chart");
    const focus = this.#entries[this.#step];
    if (!chart || !focus) return;
    const chosen = this.#build.abilities[this.#step] ?? [];
    const nodes = focus.flags.cyphersystem.flowchart ?? [];
    const first = new Set((changesOf(focus).abilities ?? []).filter(({tier}) => tier == 1).map(({uuid}) => uuid));
    const ofType = this.#build.realWorld ? [] : changesOf(this.#entries.type).abilities ?? [];
    const names = new Set(ofType.map(({uuid}) => abilityName(fromUuidSync(uuid)?.name ?? "")));

    for (const button of chart.querySelectorAll("button[data-uuid]")) {
      const {uuid} = button.dataset;
      const isOpen = first.has(uuid);
      button.classList.toggle("builder-option", isOpen);
      button.classList.toggle("locked", !isOpen);
      button.querySelector(".of-type")?.remove();
      if (!isOpen) {
        delete button.dataset.action;
        showLocked(button, [game.i18n.format("CYPHERSYSTEM.Advance.LockedTier", {tier: nodes.find(node => node.uuid == uuid)?.tier})]);
        continue;
      }
      button.dataset.action = "chooseAbility";
      button.classList.toggle("chosen", chosen.includes(uuid));
      button.setAttribute("aria-pressed", chosen.includes(uuid));
      if (names.has(abilityName(fromUuidSync(uuid)?.name ?? ""))) {
        const note = document.createElement("small");
        note.className = "of-type";
        note.textContent = localize("FromType");
        button.querySelector("span").append(note);
      }
    }
    const isTaken = uuid => chosen.includes(uuid);
    showArrows(chart.parentElement, isTaken, (from, to) => isTaken(from) && nodes.find(({uuid}) => uuid == from)?.to.includes(to));
  }

  // The chosen background becomes part of the description
  #activateBackgrounds(content) {
    for (const item of content.querySelectorAll(".content-page-backgrounds li")) {
      item.classList.toggle("chosen", item.innerHTML == this.#build.background);
      item.addEventListener("click", () => this.#chooseBackground(item.innerHTML));
    }
  }

  #chooseBackground(background) {
    this.#build.background = (this.#build.background == background) ? "" : background;
    this.#change();
  }

  /* Actions */

  // The step that is visible, because the next one can take a moment to load
  get #visibleStep() {
    return this.element.querySelector(".builder-content").dataset.step;
  }

  static #onShowStep(_event, target) {
    this.#step = target.dataset.step;
    this.render();
  }

  // Show where something that is still missing can be chosen. Only the first tier of the flowchart can be chosen now.
  static async #onShowSection(_event, target) {
    const {section, step} = target.dataset;
    if (step != this.#visibleStep) {
      this.#step = step;
      await this.render();
    }
    const price = section.match(/^items-(.+)$/)?.[1];
    if (price) this.#showPrice(price, true);
    const area = this.element.querySelector(".builder-content")
      .querySelector(section == "flowchart" ? ".content-page-chart-row" : `[data-section="${section}"]`);
    if (!area) return;
    area.scrollIntoView({behavior: "smooth", block: "start"});
    const color = "color-mix(in srgb, var(--cypher-open) 65%, transparent)";
    const glow = {backgroundColor: color, boxShadow: `0 0 0 7px ${color}`};
    // It stays for a moment, because scrolling takes time
    area.animate([{...glow, offset: 0}, {...glow, offset: 0.6}, {boxShadow: "0 0 0 7px transparent", offset: 1}], {duration: 2400, easing: "ease-out"});
  }

  static #onChooseEntry(_event, target) {
    this.#build.entries[this.#visibleStep] = target.dataset.uuid;
    this.#shownStep = "";
    this.#change();
  }

  // Choices that belong to the previous entry are gone
  static #onChooseAnother() {
    const build = this.#build;
    const step = this.#visibleStep;
    delete build.entries[step];
    delete build.abilities[step];
    delete build.poolChoices[step];
    for (const id of Object.keys(build.skillChoices)) if (id.startsWith(step + "-")) delete build.skillChoices[id];
    if (step == "type") Object.assign(build, {realWorld: false, background: "", origin: "", shifts: {}, weapons: [], items: {}});
    this.#shownStep = "";
    this.#change();
  }

  static #onChooseRealWorld() {
    this.#build.realWorld = true;
    this.#change();
  }

  static #onChooseAbility(_event, target) {
    const step = this.#visibleStep;
    const amount = changesOf(this.#entries[step]).choose.first;
    game.tooltip.deactivate();
    this.#build.abilities[step] = toggle(this.#build.abilities[step] ?? [], target.dataset.uuid, amount);
    this.#change();
  }

  static #onRandomBackground() {
    const others = [...this.element.querySelectorAll(".content-page-backgrounds li:not(.chosen)")];
    this.#chooseBackground(others[Math.floor(Math.random() * others.length)].innerHTML);
  }

  static #onChooseOrigin(_event, target) {
    this.#build.origin = target.dataset.uuid;
    this.#change();
  }

  static #onChangeShift(_event, target) {
    const {name, change} = target.dataset;
    if (Number(change) > 0 && shiftsLeft(this.#build, this.#entries.type) <= 0) return;
    this.#build.shifts[name] = Math.clamp((this.#build.shifts[name] ?? 0) + Number(change), 0, MAX_SHIFTS);
    this.#change();
  }

  static #onChangePoints(_event, target) {
    const {pool, change} = target.dataset;
    if (Number(change) > 0 && pointsLeft(this.#build) <= 0) return;
    this.#build.points[pool] = Math.max(this.#build.points[pool] + Number(change), 0);
    this.#change();
  }

  static #onChooseEdge(_event, target) {
    this.#build.edge = target.dataset.pool;
    this.#change();
  }

  static #onChoosePool(_event, target) {
    this.#build.poolChoices[target.dataset.choice] = target.dataset.pool;
    this.#change();
  }

  static #onChooseSkill(_event, target) {
    const {uuid} = target.dataset;
    const level = skillLevels(this.#build, this.#entries, this.#steps).get(uuid) ?? 0;
    game.tooltip.deactivate();
    this.#build.skills = clickSkill(this.#build, uuid, level);
    this.#change();
  }

  static #onChooseInability(_event, target) {
    this.#build.inability = target.dataset.uuid;
    this.#change();
  }

  static #onToggleExtraSkill() {
    this.#build.extraSkill = !this.#build.extraSkill;
    this.#build.inability = "";
    this.#build.skills = this.#build.skills.slice(0, skillAmount(this.#build));
    this.#change();
  }

  static #onChooseSkillOption(_event, target) {
    const {choice, uuid} = target.dataset;
    game.tooltip.deactivate();
    this.#build.skillChoices[choice] = uuid;
    this.#change();
  }

  static #onChooseBundle(_event, target) {
    this.#build.bundle = target.dataset.bundle == "true";
    this.#change();
  }

  static #onTogglePrice(_event, target) {
    const {category} = target.dataset;
    this.#showPrice(category, !this.#openPrices.has(category));
  }

  // Open or close a price category, without drawing the window again
  async #showPrice(category, isOpen) {
    if (this.#openPrices.has(category) == isOpen) return;
    if (isOpen) this.#openPrices.add(category);
    else this.#openPrices.delete(category);
    const button = this.element.querySelector(`.builder-price [data-category="${category}"]`);
    if (!button) return;
    button.ariaExpanded = isOpen;
    const items = button.closest(".builder-price").nextElementSibling;
    for (const animation of items.getAnimations()) animation.cancel();
    items.hidden = false;
    const steps = [{height: 0, opacity: 0, overflow: "hidden"}, {height: `${items.offsetHeight}px`, opacity: 1, overflow: "hidden"}];
    const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 250;
    const animation = items.animate(isOpen ? steps : steps.reverse(), {duration, easing: "ease-in-out"});
    // It's canceled if the category is opened again in the meantime
    const isFinished = await animation.finished.then(() => true, () => false);
    if (isFinished) items.hidden = !isOpen;
  }

  async #setItem(category, uuid, amount) {
    const items = this.#build.items[category] ??= {};
    const left = itemsLeft(this.#build, category);
    const most = (items[uuid] ?? 0) + left;
    items[uuid] = Math.clamp(amount, 0, most);
    if (!items[uuid]) delete items[uuid];
    game.tooltip.deactivate();
    const isComplete = left > 0 && !itemsLeft(this.#build, category);
    const next = this.#nextPrice();
    await this.#change();
    // A complete category makes room for the next one. Its title stays in view.
    if (isComplete) {
      this.#showPrice(category, false);
      if (next) this.#showPrice(next, true);
      this.element.querySelector(`.builder-price [data-category="${category}"]`)?.closest(".builder-price")
        .scrollIntoView({behavior: "smooth", block: "start"});
    }
  }

  // One of it, or none if it's already chosen
  static #onChooseItem(_event, target) {
    const {category, uuid} = target.dataset;
    this.#setItem(category, uuid, this.#build.items[category]?.[uuid] ? 0 : 1);
  }

  static #onChangeItem(_event, target) {
    const {category, uuid} = target.closest("[data-category]").dataset;
    this.#setItem(category, uuid, (this.#build.items[category]?.[uuid] ?? 0) + Number(target.dataset.change));
  }

  static #onChooseWeapon(_event, target) {
    this.#build.weapons = toggle(this.#build.weapons, target.dataset.uuid, weaponAmount(this.#build, this.#entries.type));
    this.#change();
  }

  static #onShowPortraits(_event, target) {
    this.#portraitTag = target.dataset.tag;
    this.render();
  }

  // Photos are saved in the world first
  static async #onChoosePortrait(_event, target) {
    if (this.#isSavingPortrait) return;
    let {path} = target.dataset;
    if (target.dataset.photo) {
      this.#isSavingPortrait = true;
      target.classList.add("saving");
      path = await savePhoto(Number(target.dataset.photo));
      target.classList.remove("saving");
      this.#isSavingPortrait = false;
      if (!path) return ui.notifications.warn(localize("PhotoNotSaved"));
    }
    this.#build.img = path;
    this.#showsPortrait = true;
    this.#change();
  }

  static #onUploadPortrait() {
    this.element.querySelector("[name=portraitFile]").click();
  }

  // Into the folder of the world, because only GMs can create others. The name is unique, so that nothing is replaced.
  async #uploadPortrait(file) {
    if (!file) return;
    const extension = file.name.split(".").pop().toLowerCase();
    if (!(extension in CONST.IMAGE_FILE_EXTENSIONS)) return ui.notifications.warn(localize("NoPicture"));
    const name = `${this.#name.slugify({strict: true}) || "portrait"}-${foundry.utils.randomID(8)}.${extension}`;
    const renamed = new File([file], name, {type: file.type});
    const result = await foundry.applications.apps.FilePicker.implementation.upload("data", `worlds/${game.world.id}`, renamed, {}, {notify: false});
    if (!result?.path) return;
    this.#build.img = result.path;
    this.#change();
  }

  static #onBrowsePortrait() {
    new foundry.applications.apps.FilePicker.implementation({
      type: "image",
      current: this.#build.img ?? this.actor.img,
      callback: path => {
        this.#build.img = path;
        this.#change();
      }
    }).render({force: true});
  }

  // Cyphers are saved at once, see _prepareContext
  async #draw(change) {
    if (this.#isDrawing) return;
    this.#isDrawing = true;
    game.tooltip.deactivate();
    try {
      const cyphers = await change();
      if (!cyphers.length) ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoMoreLoot"));
      await this.render();
    } finally {
      this.#isDrawing = false;
    }
  }

  static #onDrawCyphers() {
    const amount = cypherLimit(this.#build, this.#entries, this.#steps) - savedCyphers(this.actor).length;
    if (amount > 0) return this.#draw(() => drawCyphers(this.actor, amount));
  }

  static #onRedrawCypher(_event, target) {
    if (game.user.isGM) return this.#draw(() => redrawCypher(this.actor, target.dataset.uuid));
  }

  static async #onRequestCypher(_event, target) {
    target.disabled = true;
    game.tooltip.deactivate();
    await requestCypher(this.actor, await fromUuid(target.dataset.uuid));
    await this.render();
  }

  static async #onStartOver() {
    const isConfirmed = await foundry.applications.api.DialogV2.confirm({
      classes: ["cypher-dialog"],
      window: {title: "CYPHERSYSTEM.Builder.StartOver"},
      content: `<p>${localize("StartOverHint")}</p>`,
      rejectClose: false
    });
    if (!isConfirmed) return;
    this.#build = newBuild();
    this.#step = "type";
    this.#shownStep = "";
    this.#change();
  }

  static async #onApply() {
    if (this.#isApplying) return;
    if (!canBuild(this.actor)) return ui.notifications.warn(localize("NotEmpty"));
    this.#isApplying = true;
    try {
      await applyBuild(this.actor, this.#build, this.#entries, this.#steps);
      sessionStorage.removeItem(this.#storageKey);
      await this.actor.unsetFlag("cyphersystem", "startingCyphers");
      await this.close();
      this.actor.sheet.render({force: true});
    } finally {
      this.#isApplying = false;
    }
  }
}

export function openCharacterBuilder(actor) {
  const window = foundry.applications.instances.get(`character-builder-${actor.id}`) ?? new CharacterBuilderSheet({actor});
  window.render({force: true});
}
