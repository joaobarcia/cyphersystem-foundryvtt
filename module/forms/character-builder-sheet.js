/**
 * New UI: a window with the steps for a new character. The choices are explained in utilities/character-builder.js.
 * The character only changes at the end. Until then, the choices stay in this browser tab, also if the window is closed.
 */

import {
  abilityName, applyBuild, buildSteps, calculatePools, canBuild, canUseWeapon, changesOf, chosenSkill, chosenWeapons, clickSkill, MAX_SHIFTS, missing, newBuild, openChoices, pointsLeft,
  powerShifts, reminders, sentence, shiftsLeft, skillAmount, skillLevels, skillRating, takesBundle, weaponAmount, weaponsLeft, wounds
} from "../utilities/character-builder.js";
import {readBundle} from "../utilities/equipment-bundle.js";
import {fittingEntries} from "../utilities/genres.js";
import {abilityTooltip, activateContentPage, prepareContentPage, showAbility} from "./content-page-sheet.js";
import {getDialogBackground} from "./sheet-customization.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

// Combat skills need tier 2
const LATER_SKILLS = ["Attacking", "Defending", "Gunnery"];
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

// Some equipment has no description, but all of it has a price category
function itemTooltip({system}) {
  const category = system.price?.category;
  const hasPrice = category && category != "none";
  const price = hasPrice ? `<p>${game.i18n.localize("CYPHERSYSTEM.PriceCategory")}: ${game.i18n.localize("CYPHERSYSTEM.Price" + category.titleCase().replaceAll(" ", ""))}</p>` : "";
  const text = (system.description ?? "") + price;
  return text && abilityTooltip(text);
}

// Names from the compendium, with their description as a tooltip
async function describeItems(uuids) {
  const items = await Promise.all(uuids.filter(Boolean).map(uuid => fromUuid(uuid)));
  return items.filter(Boolean).map(item => ({uuid: item.uuid, img: item.img, name: abilityName(item.name), tooltip: itemTooltip(item)}));
}

export class CharacterBuilderSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "builder-window", "themed", "theme-light"],
    position: {width: 1080, height: 860},
    window: {title: "CYPHERSYSTEM.Builder.Title", resizable: true},
    form: {submitOnChange: false, closeOnSubmit: false},
    actions: {
      showStep: this.#onShowStep,
      chooseEntry: this.#onChooseEntry,
      chooseAnother: this.#onChooseAnother,
      chooseRealWorld: this.#onChooseRealWorld,
      showAbility: this.#onShowAbility,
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
      toggleBundle: this.#onToggleBundle,
      chooseWeapon: this.#onChooseWeapon,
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
  #step = "type";
  #isApplying = false;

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
    return buildSteps(this.#build, this.#entries, game.settings.get("cyphersystem", "useSpecies"));
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    await this.#loadEntries();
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
    context.step = {id: step.id, missing: missing(step, build, entries, steps).map(entry => this.#describe(entry))};
    context.next = steps[index + 1]?.id;
    context.previous = steps[index - 1]?.id;
    context.nextLabel = context.next && localize("Step." + context.next);
    context[step.pack ? "choice" : step.id] = step.pack ? await this.#prepareEntry(step) : await this.#prepareStep(step.id);
    return context;
  }

  #describe({key, number}) {
    return localize("Missing" + key + (number > 1 ? "Many" : ""), {number});
  }

  // What was chosen, next to the name of the step
  #noteOf({id, pack}) {
    if (id == "type" && this.#build.realWorld) return localize("RealWorld");
    if (pack) return this.#entries[id]?.name ?? "";
    return "";
  }

  #prepareSentence() {
    const parts = sentence(this.#build, this.#entries, this.#steps);
    const part = (key, label) => ({text: parts[key] || game.i18n.localize("CYPHERSYSTEM." + label), isEmpty: !parts[key], step: key});
    const list = [part("descriptor", "Descriptor")];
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
      return {page: prepareContentPage(entry, enriched), isFocus: pack == "foci", amount: changesOf(entry).choose?.first};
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
      case "summary": return this.#prepareSummary();
    }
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
        options: choice.from.map(pool => ({pool, label: label(pool), isChosen: this.#build.poolChoices[choice.id] == pool}))
      })),
      edges: hasEdge && ["might", "speed", "intellect"].map(pool => ({pool, label: label(pool), isChosen: this.#build.edge == pool}))
    };
  }

  #prepareSkills() {
    const build = this.#build;
    const choices = openChoices(this.#entries, this.#steps).skills;
    const levels = skillLevels(build, this.#entries, this.#steps);
    const rating = uuid => levels.has(uuid) ? game.i18n.localize("CYPHERSYSTEM." + skillRating(levels.get(uuid))) : "";
    const skills = fittingEntries(getPack("skills")).filter(({name}) => !LATER_SKILLS.includes(name)).sort(byName);
    return {
      amount: skillAmount(build),
      left: skillAmount(build) - build.skills.length,
      realWorld: build.realWorld,
      extraSkill: build.extraSkill,
      choices: choices.map(choice => ({
        ...choice,
        options: choice.from.map(uuid => {
          const isChosen = chosenSkill(build, choice) == uuid;
          return {uuid, name: fromUuidSync(uuid)?.name, rating: rating(uuid), isChosen, isTaken: !isChosen && (levels.get(uuid) >= 2 || build.inability == uuid)};
        }),
        isFixed: choice.from.length == 1
      })),
      list: skills.map(({uuid, name}) => ({
        uuid, name, rating: rating(uuid), isChosen: build.skills.includes(uuid), isTaken: build.inability == uuid || (levels.get(uuid) >= 2 && !build.skills.includes(uuid))
      })),
      inabilities: build.extraSkill && skills.map(({uuid, name}) => ({uuid, name, isChosen: build.inability == uuid, isTaken: levels.has(uuid)}))
    };
  }

  async #prepareEquipment() {
    const build = this.#build;
    const type = this.#entries.type;
    const {equipmentBundle = []} = build.realWorld ? {} : changesOf(type);
    const weapons = fittingEntries(getPack("equipment")).filter(({type}) => type == "attack");
    const amount = weaponAmount(build, type);
    const chosen = chosenWeapons(build, type);
    const documents = await Promise.all(weapons.map(({uuid}) => fromUuid(uuid)));
    const hasBundle = equipmentBundle.length > 0;
    const bundle = hasBundle && readBundle(type);
    return {
      hasBundle,
      takesBundle: takesBundle(build, type),
      bundle: hasBundle && await this.#describeBundle(bundle),
      restOfBundle: hasBundle && bundle.rest.join(", "),
      bundleWeapon: takesBundle(build, type) && bundle.weapon,
      left: weaponsLeft(build, type),
      hint: (type || build.realWorld) ? "CYPHERSYSTEM.Builder.OtherEquipment" : "CYPHERSYSTEM.Builder.MissingType",
      // Only those that the character can use without being hindered
      weapons: amount > 0 && Object.entries(WEIGHTS).map(([weight, weaponType]) => ({
        label: localize("Weapons." + weight),
        list: documents.filter(item => item.system.basic.type == weaponType && canUseWeapon(item, type)).sort(byName)
          .map(item => ({uuid: item.uuid, name: item.name, img: item.img, tooltip: itemTooltip(item), isChosen: chosen.includes(item.uuid)}))
      }))
    };
  }

  async #describeBundle({items}) {
    const list = await describeItems(items.map(({uuid}) => uuid));
    return list.map((item, index) => ({...item, amount: items[index].amount > 1 ? items[index].amount : ""}));
  }

  async #prepareSummary() {
    const [build, entries, steps] = [this.#build, this.#entries, this.#steps];
    const open = steps.map(step => ({id: step.id, label: localize("Step." + step.id), texts: missing(step, build, entries, steps).map(entry => this.#describe(entry))}))
      .filter(({texts}) => texts.length);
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
    const bundle = takesBundle(build, entries.type) ? readBundle(entries.type) : {items: [], rest: []};
    const extra = wounds(entries, steps);
    const label = severity => game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize());
    const enrich = html => foundry.applications.ux.TextEditor.implementation.enrichHTML(html);
    return {
      open,
      pools: this.#preparePools().list,
      rows: [
        {label: "CYPHERSYSTEM.Abilities", items: await describeItems(abilities)},
        {label: "CYPHERSYSTEM.Skills", items: skills},
        {label: "CYPHERSYSTEM.Inability", items: await describeItems(build.extraSkill ? [build.inability] : [])},
        {label: "CYPHERSYSTEM.PowerShifts", items: shifts.map(({name, description}) => ({name, amount: build.shifts[name], tooltip: abilityTooltip(description)}))},
        {label: "CYPHERSYSTEM.ContentPage.MoreWounds", items: Object.entries(extra).filter(([, number]) => number)
          .map(([severity, number]) => ({name: label(severity), amount: `+${number}`}))},
        {label: "CYPHERSYSTEM.Equipment", items: [...await this.#describeBundle(bundle), ...await describeItems(chosenWeapons(build, entries.type))]},
        {label: "CYPHERSYSTEM.Builder.RestOfBundle", text: bundle.rest.join(", ")}
      ].filter(({items, text}) => items?.length || text),
      reminders: await Promise.all(reminders(build, entries, steps).map(async ({name, html}) => ({name, html: await enrich(html)})))
    };
  }

  /* Rendering */

  async _onRender(context, options) {
    await super._onRender(context, options);
    const content = this.element.querySelector(".builder-content");
    if (content.dataset.step != this.#shownStep) content.scrollTop = 0;
    this.#shownStep = content.dataset.step;

    activateContentPage(content);
    this.#activateFlowchart(content);
    this.#activateBackgrounds(content);
    content.querySelector("[name=profession]")?.addEventListener("change", (event) => {
      this.#build.profession = event.target.value;
      this.#change();
    });
  }

  #shownStep = "";

  // Abilities of the first tier can be chosen in the flowchart. The others only go to their description.
  #activateFlowchart(content) {
    const chosen = this.#build.abilities[this.#step] ?? [];
    const ofType = this.#build.realWorld ? [] : changesOf(this.#entries.type).abilities ?? [];
    const names = new Set(ofType.map(({uuid}) => abilityName(fromUuidSync(uuid)?.name ?? "")));
    for (const {uuid} of (changesOf(this.#entries[this.#step]).abilities ?? []).filter(({tier}) => tier == 1)) {
      const button = content.querySelector(`.content-page-chart button[data-uuid="${uuid}"]`);
      if (!button) continue;
      button.dataset.action = "chooseAbility";
      button.classList.add("builder-option");
      button.classList.toggle("chosen", chosen.includes(uuid));
      button.setAttribute("aria-pressed", chosen.includes(uuid));
      if (names.has(abilityName(fromUuidSync(uuid)?.name ?? ""))) {
        const note = document.createElement("small");
        note.textContent = localize("FromType");
        button.querySelector("span").append(note);
      }
    }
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
    if (step == "type") Object.assign(build, {realWorld: false, background: "", origin: "", shifts: {}, weapons: []});
    this.#shownStep = "";
    this.#change();
  }

  static #onChooseRealWorld() {
    this.#build.realWorld = true;
    this.#change();
  }

  static #onShowAbility(_event, target) {
    showAbility(this.element, target.dataset.uuid);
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
    this.#build.skillChoices[choice] = uuid;
    this.#change();
  }

  static #onToggleBundle() {
    this.#build.bundle = !this.#build.bundle;
    this.#change();
  }

  static #onChooseWeapon(_event, target) {
    this.#build.weapons = toggle(this.#build.weapons, target.dataset.uuid, weaponAmount(this.#build, this.#entries.type));
    this.#change();
  }

  static async #onApply() {
    if (this.#isApplying) return;
    if (!canBuild(this.actor)) return ui.notifications.warn(localize("NotEmpty"));
    this.#isApplying = true;
    try {
      await applyBuild(this.actor, this.#build, this.#entries, this.#steps);
      sessionStorage.removeItem(this.#storageKey);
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
