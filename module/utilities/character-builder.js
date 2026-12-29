/**
 * The choices for a new character of the new Cypher, and what they mean. The window is in forms/character-builder-sheet.js.
 *
 * What a type, focus, descriptor, or species changes is saved in the flags of its entry, see content/README.md.
 * Nothing on the character changes until everything is applied. What can't be applied is added to the notes.
 */

import {htmlEscape} from "./html-escape.js";

export const POOLS = ["might", "speed", "intellect"];
export const FREE_POINTS = 6;
export const MAX_SHIFTS = 3;  // of the same kind
const START_POOL = 8;
const WOUNDS = ["minor", "moderate", "major"];

export function newBuild() {
  return {
    entries: {},              // uuid of the type, descriptor, species, and focus
    realWorld: false,         // characters without a type and focus
    profession: "",
    background: "",           // one of the backgrounds of the type
    abilities: {},            // uuids of the chosen abilities for each focus
    origin: "",               // ability of a superhero
    shifts: {},               // power shifts by name
    points: {might: 0, speed: 0, intellect: 0},
    edge: "",
    poolChoices: {},          // Pool for the points of a type or descriptor
    skills: [],
    extraSkill: false,        // a third skill in exchange for an inability
    inability: "",
    skillChoices: {},         // skill for each choice of a descriptor or species
    bundle: true,
    weapons: []
  };
}

export function changesOf(entry) {
  return entry?.flags.cyphersystem?.changes ?? {};
}

function hasAbility(entry, name) {
  return !!changesOf(entry).abilities?.some(({uuid}) => fromUuidSync(uuid)?.name == name);
}

/**
 * The steps for this character. Some depend on earlier choices: humans have a second descriptor, some superheroes have a
 * second focus, and characters of the real world have no type or focus.
 */
export function buildSteps(build, entries, useSpecies) {
  const {type, species} = entries;
  const hasSecondDescriptor = !!changesOf(species).other?.some(text => text.startsWith("Choose a second descriptor"));
  const steps = [
    {id: "type", pack: "types"},
    {id: "descriptor", pack: "descriptors"},
    useSpecies && {id: "species", pack: "species"},
    useSpecies && hasSecondDescriptor && {id: "descriptor2", pack: "descriptors"},
    !build.realWorld && {id: "focus", pack: "foci"},
    !build.realWorld && hasAbility(type, "Second Focus") && {id: "focus2", pack: "foci"},
    !build.realWorld && changesOf(type).powerShifts && {id: "powers"},
    {id: "pools"},
    {id: "skills"},
    {id: "equipment"},
    {id: "summary"}
  ];
  return steps.filter(Boolean);
}

// The entries that count, in the order of the steps. A focus stays chosen in case the player goes back to a type.
function activeEntries(entries, steps) {
  return steps.filter(({id}) => entries[id]).map(({id}) => ({id, entry: entries[id], changes: changesOf(entries[id])}));
}

export function skillAmount(build) {
  return 2 + (build.realWorld ? 1 : 0) + (build.extraSkill ? 1 : 0);
}

// Everything that a player chooses in the steps for Pools and skills
export function openChoices(entries, steps) {
  const active = activeEntries(entries, steps);
  return {
    pools: active.filter(({changes}) => changes.choosePool)
      .map(({id, entry, changes}) => ({id, name: entry.name, ...changes.choosePool})),
    skills: active.flatMap(({id, entry, changes}) => (changes.skills ?? [])
      .map((skill, index) => ({id: `${id}-${index}`, name: entry.name, ...skill}))),
    hasEdge: active.some(({changes}) => changes.edge)
  };
}

// Skills with only one option don't need a choice
export function chosenSkill(build, choice) {
  if (choice.from.length == 1) return choice.from[0];
  return choice.from.includes(build.skillChoices[choice.id]) ? build.skillChoices[choice.id] : "";
}

function chosenPool(build, choice) {
  return choice.from.includes(build.poolChoices[choice.id]) ? build.poolChoices[choice.id] : "";
}

/** Each Pool with the sources of its points, for example 8, "+3 Barbarian", and "+2" by the player. */
export function calculatePools(build, entries, steps) {
  const choices = openChoices(entries, steps);
  const active = activeEntries(entries, steps);
  return POOLS.map(pool => {
    const sources = active.map(({entry, changes}) => ({name: entry.name, points: changes.pools?.[pool] ?? 0}));
    for (const choice of choices.pools) {
      if (chosenPool(build, choice) == pool) sources.push({name: choice.name, points: choice.points});
    }
    const given = sources.filter(source => source.points);
    const total = START_POOL + given.reduce((sum, source) => sum + source.points, 0) + build.points[pool];
    const edge = active.reduce((sum, {changes}) => sum + ((build.edge == pool && changes.edge) || 0), 0);
    return {pool, start: START_POOL, sources: given, points: build.points[pool], total, edge};
  });
}

export function pointsLeft(build) {
  return FREE_POINTS - POOLS.reduce((sum, pool) => sum + build.points[pool], 0);
}

export function shiftsLeft(build, type) {
  return (changesOf(type).powerShifts ?? 0) - Object.values(build.shifts).reduce((sum, shifts) => sum + shifts, 0);
}

export function takesBundle(build, type) {
  return build.bundle && !build.realWorld && !!changesOf(type).equipmentBundle?.length;
}

// The weapon of the type is either in the bundle or chosen
export function weaponsLeft(build, type) {
  if (build.realWorld) return 0;
  const {chooseWeapon = 0, equipmentBundle = []} = changesOf(type);
  const inBundle = takesBundle(build, type) ? equipmentBundle.filter(uuid => fromUuidSync(uuid)?.type == "attack").length : 0;
  return Math.max(chooseWeapon - inBundle - build.weapons.length, 0);
}

export function wounds(entries, steps) {
  const active = activeEntries(entries, steps);
  return Object.fromEntries(WOUNDS.map(severity => {
    const extra = active.reduce((sum, {changes}) => sum + (changes.wounds?.[severity] ?? 0), 0);
    return [severity, Math.min(extra, 3)];
  }));
}

/** What is still missing in a step, as a list of {key, number} for the texts CYPHERSYSTEM.Builder.Missing… */
export function missing(step, build, entries, steps) {
  const choices = openChoices(entries, steps);
  const list = [];
  const need = (key, number) => {
    if (number > 0) list.push({key, number});
  };

  if (step.pack) {
    if (!entries[step.id] && !(step.id == "type" && build.realWorld)) need("Entry", 1);
    else if (step.pack == "foci") need("Abilities", (changesOf(entries[step.id]).choose?.first ?? 0) - (build.abilities[step.id]?.length ?? 0));
  } else if (step.id == "powers") {
    if (changesOf(entries.type).originAbilities && !build.origin) need("Origin", 1);
    need("Shifts", shiftsLeft(build, entries.type));
  } else if (step.id == "pools") {
    need("Points", pointsLeft(build));
    need("Pool", choices.pools.filter(choice => !chosenPool(build, choice)).length);
    if (choices.hasEdge && !build.edge) need("Edge", 1);
  } else if (step.id == "skills") {
    need("Skills", skillAmount(build) - build.skills.length + choices.skills.filter(choice => !chosenSkill(build, choice)).length);
    if (build.extraSkill && !build.inability) need("Inability", 1);
  } else if (step.id == "equipment") {
    if (!entries.type && !build.realWorld) need("Type", 1);
    need("Weapons", weaponsLeft(build, entries.type));
  }
  return list;
}

// Skills from everywhere. The same skill can't be chosen twice at tier 1.
export function takenSkills(build, entries, steps) {
  return new Set([...openChoices(entries, steps).skills.map(choice => chosenSkill(build, choice)), ...build.skills].filter(Boolean));
}

// The paragraphs of the page that list the equipment, with links that work in notes
export function bundleText(type) {
  const content = type?.pages.contents[0]?.text.content;
  if (!content) return "";
  const body = new DOMParser().parseFromString(content, "text/html").body;
  let node = [...body.querySelectorAll("h2")].find(heading => heading.textContent.endsWith("Equipment Bundle"))?.nextElementSibling;
  const texts = [];
  for (; node && node.tagName != "H2"; node = node.nextElementSibling) {
    if (!node.textContent.startsWith("Choose the following equipment bundle")) texts.push(node.innerHTML);
  }
  return texts.join(" ");
}

// These are done by the steps, so they aren't left to the player
const HANDLED = [/^Choose a second descriptor/, /^Cannot freely use/];

/** Benefits that only exist as text, with the entry that they come from. */
export function reminders(build, entries, steps) {
  const list = activeEntries(entries, steps).flatMap(({entry, changes}) => (changes.other ?? [])
    .filter(text => !HANDLED.some(pattern => pattern.test(text)))
    .map(text => ({name: entry.name, html: htmlEscape(text)})));
  const bundle = takesBundle(build, entries.type) && bundleText(entries.type);
  if (bundle) list.push({name: game.i18n.localize("CYPHERSYSTEM.Builder.Bundle"), html: bundle});
  return list;
}

/** The parts of "Gloomy Dwarf Barbarian who Hunts". */
export function sentence(build, entries, steps) {
  const active = new Map(activeEntries(entries, steps).map(({id, entry}) => [id, entry.name]));
  // The rank of superheroes isn't part of the sentence
  const names = (...ids) => ids.map(id => active.get(id)?.replace(/ \(Rank \d\)$/, "")).filter(Boolean).join(` ${game.i18n.localize("CYPHERSYSTEM.Builder.And")} `);
  return {
    descriptor: names("descriptor", "descriptor2"),
    species: names("species"),
    type: build.realWorld ? build.profession.trim() : names("type"),
    focus: names("focus", "focus2")
  };
}

// Different versions of an ability have their source in the compendium, such as "Sneak Attack (Carries a Gun)"
export function abilityName(name) {
  const [, start, source] = name.match(/^(.+) \(([^()]+)\)$/) ?? [];
  const isSource = source && ["types", "foci", "genre-abilities"].some(pack => {
    return game.packs.get("cyphersystem.new-cypher-" + pack).index.some(entry => entry.name.replace(/ \(Rank \d\)$/, "") == source);
  });
  return isSource ? start : name;
}

/* Apply everything */

async function createData(uuid, changes = {}) {
  const item = await fromUuid(uuid);
  if (!item) return null;
  const data = foundry.utils.mergeObject(game.items.fromCompendium(item), changes);
  if (data.type == "ability") data.name = abilityName(data.name);
  return data;
}

async function collectItems(build, entries, steps) {
  const active = activeEntries(entries, steps);
  const items = [];

  // Types give all of their abilities, foci only those that are chosen
  for (const {id, changes} of active) {
    const uuids = changes.choose ? (build.abilities[id] ?? []) : (changes.abilities ?? []).filter(({tier}) => tier == 1).map(({uuid}) => uuid);
    for (const uuid of uuids) items.push(await createData(uuid));
  }
  if (steps.some(step => step.id == "powers")) {
    if (build.origin) items.push(await createData(build.origin));
    for (const {name, description} of await powerShifts()) {
      if (build.shifts[name]) items.push({name, type: "power-shift", system: {description, basic: {shifts: build.shifts[name]}}});
    }
  }

  // The text of a species can have exceptions, such as "except against other dragonfolk"
  const skills = new Map();
  for (const choice of openChoices(entries, steps).skills) {
    const uuid = chosenSkill(build, choice);
    if (uuid) skills.set(uuid, /\(/.test(choice.text) ? choice.text : "");
  }
  for (const uuid of build.skills) if (!skills.has(uuid)) skills.set(uuid, "");
  for (const [uuid, note] of skills) {
    const data = await createData(uuid);
    if (data && note) data.system.description = `<p>${htmlEscape(note)}</p>${data.system.description}`;
    items.push(data);
  }
  if (build.extraSkill && build.inability) items.push(await createData(build.inability, {"system.basic.rating": "Inability"}));

  const equipment = takesBundle(build, entries.type) ? changesOf(entries.type).equipmentBundle : [];
  for (const uuid of [...equipment, ...build.weapons]) items.push(await createData(uuid));
  return items.filter(Boolean);
}

export async function applyBuild(actor, build, entries, steps) {
  const items = await collectItems(build, entries, steps);
  const parts = sentence(build, entries, steps);
  const useSpecies = steps.some(step => step.id == "species");
  const update = {
    "system.basic.descriptor": parts.descriptor,
    "system.basic.type": parts.type,
    "system.basic.focus": parts.focus,
    // For later tiers, and to see where everything came from
    "flags.cyphersystem.build": build
  };
  if (useSpecies) update["system.basic.species"] = parts.species;
  for (const {pool, total, edge} of calculatePools(build, entries, steps)) {
    update[`system.pools.${pool}`] = {value: total, max: total, edge};
  }
  for (const [severity, extra] of Object.entries(wounds(entries, steps))) {
    update[`system.combat.wounds.${severity}.extra`] = extra;
    update[`system.combat.wounds.${severity}.max`] = 3 + extra;
  }
  for (const {changes} of activeEntries(entries, steps)) {
    for (const use of changes.freelyUse ?? []) update[`system.settings.combat.freelyUse.${use}`] = true;
  }
  if (items.some(item => item.type == "power-shift")) update["system.settings.skills.powerShifts.active"] = true;

  if (build.background && entries.type && !build.realWorld) update["system.description"] = `${actor.system.description}<p>${build.background}</p>`;
  const notes = reminders(build, entries, steps);
  if (notes.length) {
    const list = notes.map(({name, html}) => `<li><strong>${htmlEscape(name)}:</strong> ${html}</li>`).join("");
    update["system.notes"] = `${actor.system.notes}<h3>${game.i18n.localize("CYPHERSYSTEM.Builder.Reminders")}</h3><ul>${list}</ul>`;
  }

  await actor.update(update);
  await actor.createEmbeddedDocuments("Item", items);
}

/** The kinds of power shifts, from the page with their rules. */
export async function powerShifts() {
  const pack = game.packs.get("cyphersystem.new-cypher-genre-abilities");
  const entry = await pack.getDocument(pack.index.getName("Power Shifts")._id);
  const body = new DOMParser().parseFromString(entry.pages.contents[0].text.content, "text/html").body;
  return [...body.querySelector("ul").children].map(item => {
    const label = item.querySelector("strong");
    const name = label.textContent.replace(/\*?:$/, "");
    label.remove();
    return {name, description: `<p>${item.innerHTML.trim()}</p>`};
  });
}

/** Only for characters without anything that the builder would replace. */
export function canBuild(actor) {
  const {descriptor, species, type, focus, unmaskedForm} = actor.system.basic;
  return actor.type == "pc" && actor.isOwner && unmaskedForm != "Teen" && !descriptor && !species && !type && !focus
    && !actor.items.some(item => ["ability", "power-shift"].includes(item.type));
}
