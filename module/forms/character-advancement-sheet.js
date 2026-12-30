/**
 * New UI: a window for the next advancement of a character. The last one of a tier has a second page, for the
 * abilities of the new tier. The rules are in utilities/character-advancement.js. It shares its style with the character builder.
 */

import {
  abilityOptions, advancementsLeft, advanceSteps, applyAdvance, canAdvance, canTake, canTakeOther, collectChanges, COST,
  isReady, KINDS, loadCharacter, missing, newAdvance, OTHERS, pointsLeft, reachesTier,
  resourcePoints, skillOptions
} from "../utilities/character-advancement.js";
import {abilityName, POOLS} from "../utilities/character-builder.js";
import {fittingEntries} from "../utilities/genres.js";
import {abilityTooltip, activateContentPage, prepareContentPage} from "./content-page-sheet.js";
import {getDialogBackground} from "./sheet-customization.js";

const {ApplicationV2, HandlebarsApplicationMixin} = foundry.applications.api;

const SWIPE = 225;  // milliseconds
const SKILL_GROUPS = ["own", "new", "combat", "ability"];

function localize(key, data) {
  return game.i18n.format("CYPHERSYSTEM.Advance." + key, data);
}

function label(key) {
  return game.i18n.localize("CYPHERSYSTEM." + key);
}

function getPack(name) {
  return game.packs.get("cyphersystem.new-cypher-" + name);
}

function byName(a, b) {
  return a.name.localeCompare(b.name, game.i18n.lang);
}

export class CharacterAdvancementSheet extends HandlebarsApplicationMixin(ApplicationV2) {

  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["cyphersystem", "sheet", "dialog", "builder-window", "themed", "theme-light"],
    // As high as its content. It starts near the top, because it grows with the choices.
    position: {width: 900, height: "auto", top: 60},
    window: {title: "CYPHERSYSTEM.Advance.Title"},
    form: {submitOnChange: false, closeOnSubmit: false},
    actions: {
      showPage: this.#onShowPage,
      chooseKind: this.#onChooseKind,
      changePoints: this.#onChangePoints,
      chooseEdge: this.#onChooseEdge,
      chooseSkill: this.#onChooseSkill,
      chooseOther: this.#onChooseOther,
      chooseFocus: this.#onChooseFocus,
      chooseAbility: this.#onChooseAbility,
      applyAdvance: this.#onApply
    }
  };

  static PARTS = {
    form: {template: "systems/cyphersystem/templates/forms/character-advancement-sheet.html", scrollable: [".builder-content"]}
  };

  constructor({actor, ...options}) {
    super({...options, id: `character-advancement-${actor.id}`});
    this.actor = actor;
  }

  #advance = newAdvance();
  #character;
  #steps;
  #skills;            // options for the skill of the advancement, and of the new tier
  #compendiumSkills;
  #isTierPage = false;
  #shownPage = false;  // for the position of the scroll bar
  #activePages = new WeakSet();  // flowcharts that already have their tooltips
  #isApplying = false;
  #hooks = [];

  get title() {
    return `${super.title}: ${this.actor.name}`;
  }

  /* Context */

  // The sheet can change while the window is open
  async #load() {
    const advance = this.#advance;
    const character = this.#character = await loadCharacter(this.actor, advance);
    if (advance.kind && !canTake(character, advance.kind)) advance.kind = "";
    if (advance.other && !canTakeOther(character, advance.other)) advance.other = "";
    this.#steps = advanceSteps(character, advance);
    // The sheet can also change what is on the second page
    const hasTierPage = this.#steps.some(({isNewTier}) => isNewTier);
    if (isReady(character)) this.#isTierPage = hasTierPage;
    else if (!hasTierPage) this.#isTierPage = false;

    // Only skills for the genres of the world
    if (!this.#compendiumSkills) {
      const pack = getPack("skills");
      const uuids = new Set(fittingEntries(pack).map(({uuid}) => uuid));
      this.#compendiumSkills = (await pack.getDocuments()).filter(({uuid}) => uuids.has(uuid)).sort(byName);
    }
    const chosen = advance.kind == "skill" ? advance.skill : "";
    this.#skills = {
      advancement: skillOptions(character, this.#compendiumSkills, character.tier),
      tierSkill: skillOptions(character, this.#compendiumSkills, character.tier + 1, {onlyGeneral: true}).filter(({key}) => key != chosen)
    };
  }

  #missing(step) {
    return missing(step, this.#character, this.#advance, this.#steps, this.#skills);
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    await this.#load();
    const character = this.#character;

    context.sheetSettings = getDialogBackground();
    context.status = this.#prepareStatus();
    context.steps = await Promise.all(this.#visibleSteps.map(step => this.#prepareStep(step)));
    context.buttons = this.#prepareButtons();
    return context;
  }

  get #visibleSteps() {
    return this.#steps.filter(step => !!step.isNewTier == this.#isTierPage);
  }

  // The tooltips say why a button is disabled
  #prepareButtons() {
    const character = this.#character;
    const tierSteps = this.#steps.filter(({isNewTier}) => isNewTier);
    const problem = [...new Set(this.#visibleSteps.flatMap(step => this.#missing(step).map(entry => this.#describe(entry, step))))].join(" · ");
    const tier = character.tier + 1;
    if (tierSteps.length && !this.#isTierPage) {
      const key = tierSteps[0].id == "tierSkill" ? "ChooseTierSkill" : tierSteps.length > 1 ? "ChooseTierAbilities" : "ChooseTierAbility";
      return [{action: "showPage", label: localize(key, {tier}), isMain: true, problem}];
    }
    // All four advancements can already be paid
    if (isReady(character)) return [{action: "applyAdvance", label: localize("ReachTier", {tier}), isMain: true, problem}];
    const notEnough = character.xp < COST ? localize("NotEnough", {cost: COST, xp: character.xp}) : "";
    return [
      this.#isTierPage && {action: "showPage", label: game.i18n.localize("CYPHERSYSTEM.Builder.Back")},
      {action: "applyAdvance", label: localize("WithoutPaying"), pays: false, problem},
      {action: "applyAdvance", label: localize("Pay", {cost: COST}), pays: true, isMain: true, problem: problem || notEnough}
    ].filter(Boolean);
  }

  async #prepareStep(step) {
    const context = {id: step.id, label: this.#focusName(step) ? localize("FocusAbilityOf", {focus: this.#focusName(step)}) : localize("Step." + step.id)};
    if (step.id == "advancement") context.advancement = this.#prepareAdvancement();
    else if (step.id == "tierSkill") context.skills = this.#prepareSkills("tierSkill");
    else if (step.foci?.length) context.pages = await Promise.all(step.foci.map(focus => this.#prepareFocus(focus)));
    else if (step.foci) context.foci = fittingEntries(getPack("foci")).map(({uuid, name, flags}) => ({uuid, name, img: flags?.cyphersystem?.icon})).sort(byName);
    else if (step.genreTiers) context.genre = this.#prepareGenre(step);
    if (step.id != "advancement") context.left = this.#missing(step).length;
    return context;
  }

  // Characters with two foci choose an ability of each
  #focusName(step) {
    return step.isNewTier && this.#character.foci.length > 1 ? step.foci?.[0]?.name : "";
  }

  #describe({key, number}, step) {
    const focus = this.#focusName(step);
    if (key == "Ability") return focus ? localize("MissingAbilityOf", {focus}) : localize(step.foci ? "MissingFocusAbility" : "MissingGenreAbility");
    return localize("Missing" + key + (number > 1 ? "Many" : ""), {number});
  }

  #nameOf(uuid) {
    return abilityName(this.#character.documents.get(uuid)?.name ?? "");
  }

  #prepareStatus() {
    const {tier, xp, taken} = this.#character;
    const isPaid = isReady(this.#character);
    return {
      tier: isPaid || this.#isTierPage ? localize("NewTier", {tier, next: tier + 1}) : `${label("Tier")} ${tier}`,
      taken: !isPaid && localize("Taken", {number: taken.length, amount: taken.length + advancementsLeft(this.#character)}),
      xp: !isPaid && `${xp} ${label("XP")}`
    };
  }

  #prepareAdvancement() {
    const advance = this.#advance;
    const character = this.#character;
    const {pools} = this.actor.system;
    const left = pointsLeft(advance);
    const pool = name => ({pool: name, label: label(name.capitalize())});
    return {
      hint: localize("Hint", {number: resourcePoints(character.tier)}),
      kinds: KINDS.map(kind => {
        const isTaken = character.taken.includes(kind);
        const isPossible = canTake(character, kind);
        const hint = isTaken ? "Taken" : isPossible ? kind : "Maximum";
        return {
          kind, isTaken, isPossible,
          isChosen: advance.kind == kind,
          label: localize("Kind." + kind),
          hint: localize("KindHint." + hint, {from: character.effort, to: character.effort + 1})
        };
      }),
      pools: advance.kind == "stats" && {
        left,
        list: POOLS.map(name => ({...pool(name), points: advance.points[name], before: pools[name].max, total: pools[name].max + advance.points[name], edge: pools[name].edge, canAdd: left > 0}))
      },
      edge: advance.kind == "edge" && {
        left: advance.edge ? 0 : 1,
        list: POOLS.map(name => ({...pool(name), before: pools[name].edge, after: pools[name].edge + 1, isChosen: advance.edge == name}))
      },
      skills: advance.kind == "skill" && this.#prepareSkills("advancement"),
      others: advance.kind == "other" && {
        left: advance.other ? 0 : 1,
        list: OTHERS.map(other => ({
          other, isChosen: advance.other == other, isPossible: canTakeOther(character, other),
          label: localize("Other." + other), hint: localize("OtherHint." + other)
        }))
      }
    };
  }

  #prepareSkills(id) {
    const chosen = id == "tierSkill" ? this.#advance.tierSkill : this.#advance.skill;
    const options = this.#skills[id].map(option => ({
      ...option,
      isChosen: option.key == chosen,
      // New skills are always trained
      badge: ["new", "combat"].includes(option.group) ? "" : localize("Change", {from: label(option.from), to: label(option.to)}),
      tooltip: this.#skillTooltip(option)
    }));
    return {
      left: options.some(({isChosen}) => isChosen) ? 0 : 1,
      groups: SKILL_GROUPS.map(group => ({
        label: localize("Skills." + group),
        hint: group == "combat" ? localize("CombatHint") : "",
        // Attacks and defenses are in the order of the rules
        list: options.filter(option => option.group == group).sort(group == "combat" ? () => 0 : byName)
      })).filter(({list}) => list.length)
    };
  }

  #skillTooltip({description, to}) {
    const hint = to == "Expert" ? `<p class="builder-hint">${localize("ExpertHint")}</p>` : "";
    return (description || hint) && abilityTooltip(description + hint);
  }

  async #prepareFocus(entry) {
    const page = entry.pages.contents[0];
    const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(page.text.content, {relativeTo: page});
    const content = prepareContentPage(entry, enriched);
    // Only the flowchart is visible. The descriptions are for its tooltips.
    return {...content, intro: "", advice: "", panel: {isEmpty: true}};
  }

  #prepareGenre(step) {
    const chosen = this.#advance.abilities[step.id];
    const options = [...abilityOptions(this.#character, this.#advance, this.#steps, step)].map(([uuid, option]) => {
      const {img, system} = this.#character.documents.get(uuid);
      return {...option, uuid, img, name: this.#nameOf(uuid), tooltip: abilityTooltip(system.description), isChosen: option.isOpen && uuid == chosen};
    }).sort(byName);
    return {
      hint: step.id == "genre" && this.#character.tier == 5 ? localize("ReplaceHint") : "",
      groups: step.genreTiers.map(tier => ({label: localize("GenreTier" + tier), list: options.filter(option => option.tier == tier)}))
    };
  }

  /* Rendering */

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    const refresh = actor => {
      if (actor == this.actor && !this.#isApplying && this.rendered) this.render();
    };
    const listen = (name, getActor) => this.#hooks.push([name, Hooks.on(name, document => refresh(getActor(document)))]);
    listen("updateActor", actor => actor);
    for (const name of ["createItem", "updateItem", "deleteItem"]) listen(name, item => item.parent);
  }

  _onClose(options) {
    super._onClose(options);
    for (const [name, id] of this.#hooks) Hooks.off(name, id);
    this.#hooks = [];
  }

  // Flowcharts and pictures stay the same elements, because new ones would flash with every choice
  _syncPartState(partId, newElement, priorElement, state) {
    const firstAbility = page => page.querySelector(".content-page-chart button")?.dataset.uuid;
    for (const step of newElement.querySelectorAll(".advance-step")) {
      const before = priorElement.querySelectorAll(`.advance-step[data-step="${step.dataset.step}"] .content-page`);
      for (const [index, page] of step.querySelectorAll(".content-page").entries()) {
        if (before[index] && firstAbility(before[index]) == firstAbility(page)) page.replaceWith(before[index]);
      }
    }
    for (const picture of newElement.querySelectorAll(".builder-cards img")) {
      const before = [...priorElement.querySelectorAll(".builder-cards img")].find(img => img.getAttribute("src") == picture.getAttribute("src"));
      if (before) picture.replaceWith(before);
    }
    super._syncPartState(partId, newElement, priorElement, state);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    const content = this.element.querySelector(".builder-content");
    if (this.#shownPage != this.#isTierPage) content.scrollTop = 0;
    this.#shownPage = this.#isTierPage;
    for (const step of this.#visibleSteps.filter(({foci}) => foci?.length)) {
      const section = this.#findStep(step.id);
      for (const page of section.querySelectorAll(".content-page")) {
        if (this.#activePages.has(page)) continue;
        this.#activePages.add(page);
        activateContentPage(page, {followsCursor: false});
        for (const button of page.querySelectorAll(".content-page-chart button")) button.dataset.description = button.dataset.tooltipHtml ?? "";
      }
      this.#activateFlowchart(section, step);
    }
  }

  #findStep(id) {
    return this.element.querySelector(`.advance-step[data-step="${id}"]`);
  }

  // Abilities that can be chosen now, and those that the character has
  #activateFlowchart(section, step) {
    const chosen = this.#advance.abilities[step.id];
    const options = abilityOptions(this.#character, this.#advance, this.#steps, step);
    // The character has it, or it is chosen now
    const isTaken = uuid => options.get(uuid)?.amount > 0 || (uuid == chosen && options.get(uuid)?.isOpen);
    const nodes = step.foci.flatMap(focus => focus.flags.cyphersystem.flowchart ?? []);
    const leads = (from, to) => isTaken(from) && nodes.find(({uuid}) => uuid == from)?.to.includes(to);

    for (const button of section.querySelectorAll(".content-page-chart button[data-uuid]")) {
      const {isOpen, amount, reasons: all = []} = options.get(button.dataset.uuid) ?? {};
      // The choice also counts for the abilities after it
      const reasons = all.filter(({key}) => !["From", "OneOf"].includes(key) || !leads(chosen, button.dataset.uuid));
      // The button can still have the state of the previous choice
      button.classList.remove("builder-option", "chosen", "owned", "locked");
      button.removeAttribute("aria-pressed");
      button.parentElement.classList.remove("reached");
      for (const element of button.querySelectorAll(".advance-check, .advance-again")) element.remove();
      button.dataset.tooltipHtml = button.dataset.description;
      if (isOpen) {
        const isChosen = button.dataset.uuid == chosen;
        button.dataset.action = "chooseAbility";
        button.classList.add("builder-option");
        button.classList.toggle("chosen", isChosen);
        button.setAttribute("aria-pressed", isChosen);
      } else delete button.dataset.action;
      button.classList.toggle("locked", !isOpen && !amount);
      if (amount) {
        button.classList.add("owned");
        if (isOpen) {
          const note = document.createElement("small");
          note.className = "advance-again";
          note.textContent = localize("OwnedAgain");
          button.querySelector("span").append(note);
        }
        const check = document.createElement("i");
        check.className = "advance-check fas fa-check";
        button.append(check);
      } else if (reasons.length) {
        const list = reasons.map(({key, tier, names}) => `<li>${localize("Locked" + key, {tier, names: names?.join(", ")})}</li>`).join("");
        const hint = `<div class="advance-reasons"><b>${localize("Locked")}</b><ul>${list}</ul></div>`;
        // Above the description
        button.dataset.tooltipHtml = button.dataset.description.replace(/^<div[^>]*>/, frame => frame + hint) || abilityTooltip(hint);
      }
    }

    // Arrows are active if they come from such an ability
    for (const line of section.querySelectorAll(".content-page-chart path")) {
      const isActive = isTaken(line.dataset.from);
      line.classList.toggle("active", isActive);
      if (isActive) {
        line.parentElement.append(line);  // above the others
        section.querySelector(`.content-page-chart button[data-uuid="${line.dataset.to}"]`)?.parentElement.classList.add("reached");
      }
    }
    // Between abilities of the same tier
    for (const arrow of section.querySelectorAll(".content-page-chart-node > i")) {
      const [left, right] = [arrow.parentElement, arrow.parentElement.nextElementSibling].map(node => node?.querySelector("button").dataset.uuid);
      arrow.classList.toggle("active", !!(leads(left, right) || leads(right, left)));
    }
  }

  /* Actions */

  static async #onShowPage() {
    const before = this.element.querySelector(".advance-page");
    const [leaving, height, scroll] = [before.cloneNode(true), before.offsetHeight, before.querySelector(".builder-content").scrollTop];
    this.#isTierPage = !this.#isTierPage;
    await this.render();
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) this.#swipe(leaving, height, scroll);
  }

  // The next page comes from the right, and the previous one from the left
  #swipe(leaving, height, scroll) {
    const page = this.element.querySelector(".advance-page");
    const side = this.#isTierPage ? 100 : -100;
    const options = {duration: SWIPE, easing: "ease-in-out"};
    leaving.classList.add("leaving");
    leaving.inert = true;
    leaving.style.height = `${height}px`;
    page.after(leaving);
    leaving.querySelector(".builder-content").scrollTop = scroll;
    page.parentElement.animate([{height: `${height}px`}, {height: `${page.offsetHeight}px`}], options);
    page.animate([{transform: `translateX(${side}%)`}, {transform: "none"}], options);
    leaving.animate([{transform: "none"}, {transform: `translateX(${-side}%)`}], options).onfinish = () => leaving.remove();
  }

  static #onChooseKind(_event, target) {
    this.#advance.kind = target.dataset.kind;
    this.render();
  }

  static #onChangePoints(_event, target) {
    const {pool, change} = target.dataset;
    if (Number(change) > 0 && pointsLeft(this.#advance) <= 0) return;
    this.#advance.points[pool] = Math.max(this.#advance.points[pool] + Number(change), 0);
    this.render();
  }

  static #onChooseEdge(_event, target) {
    this.#advance.edge = target.dataset.pool;
    this.render();
  }

  static #onChooseSkill(_event, target) {
    game.tooltip.deactivate();
    this.#advance[target.closest(".advance-step").dataset.step == "tierSkill" ? "tierSkill" : "skill"] = target.dataset.key;
    this.render();
  }

  static #onChooseOther(_event, target) {
    this.#advance.other = target.dataset.other;
    this.render();
  }

  static #onChooseFocus(_event, target) {
    this.#advance.focus = target.dataset.uuid;
    this.render();
  }

  static #onChooseAbility(_event, target) {
    game.tooltip.deactivate();
    const {abilities} = this.#advance;
    const {step} = target.closest(".advance-step").dataset;
    // Another click takes it back
    abilities[step] = target.classList.contains("chosen") ? "" : target.dataset.uuid;
    this.render();
  }

  static async #onApply(_event, target) {
    if (this.#isApplying) return;
    this.#isApplying = true;
    try {
      this.#advance.pays = target.dataset.pays == "true";
      await this.#load();
      if (!canAdvance(this.actor) || this.#steps.some(step => this.#missing(step).length)) return this.render();
      const changes = await collectChanges(this.#character, this.#advance, this.#steps, this.#skills, this.#compendiumSkills);
      await applyAdvance(this.#character, changes);
      await this.close();
      this.actor.sheet.render({force: true});
    } finally {
      this.#isApplying = false;
    }
  }
}

export function openCharacterAdvancement(actor) {
  const window = foundry.applications.instances.get(`character-advancement-${actor.id}`) ?? new CharacterAdvancementSheet({actor});
  window.render({force: true});
}
