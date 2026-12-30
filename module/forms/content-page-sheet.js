/**
 * New UI: the pages of types, foci, descriptors, species, and lists of abilities in the compendiums.
 *
 * They are normal text pages with this sheet in flags.core.sheetClass. The panel with numbers comes from the saved data
 * (flags.cyphersystem.changes of the entry, see content/README.md), and everything else from the text. What the panel
 * shows is left out of the text. Whatever isn't recognized is shown as it is, so nothing gets lost.
 */

import {genreNames} from "../utilities/genres.js";
import {isNewUI, uiTheme} from "../utilities/ui-style.js";

const {JournalEntryPageProseMirrorSheet, JournalEntrySheet} = foundry.applications.sheets.journal;

const POOLS = ["might", "speed", "intellect"];
const WOUNDS = ["minor", "moderate", "major"];
const WEIGHTS = ["light", "medium", "heavy"];

// Benefits that the panel shows. The content is only in English.
const IN_PANEL = {
  wounds: /^(Able to|You can) take \S+ more minor wound/,
  pools: /^(Add )?\+\d+ to (your )?(Might|Speed|Intellect) Pool$/,
  edge: /^Add \+\d+ Edge in Pool of your choice$/,
  freelyUse: /^(Freely|Cannot freely) use (any |all )?((light|medium|heavy)( and (light|medium|heavy))? )?(weapons|armor)$/,
  chooseWeapon: /^Gain one weapon of your choice/,
  abilities: /^At tier 1, you gain the following abilities:$/
};
const CHOOSE_LATER = /^At tier (\d) and tier (\d), choose/;
const CHOOSE_FIRST = /^One ability from the /;
const TRAINED = /^Trained in /;
const CHOOSE_POOL = /^(\+\d+) to your (\w+ or \w+) Pool$/;

// How an ability is used, as a sentence at the end of its description. Not other sentences that end with "action".
const USE = /(?<=^|[.!?)”]\s*)(First action|Last action|Action|Enabler)\.$/;

function text(node) {
  return node.textContent.trim();
}

function toHTML(nodes) {
  return nodes.map(node => node.outerHTML).join("");
}

// Remove the beginning of a text, also if there are links after it
function withoutStart(node, pattern) {
  const first = node.firstChild;
  if (first?.nodeType == Node.TEXT_NODE) first.data = first.data.replace(pattern, "");
  return node.innerHTML;
}

// Elements until each heading of this level. The first part has no heading.
function splitAt(tag, nodes) {
  const parts = [{heading: null, nodes: []}];
  for (const node of nodes) {
    if (node.tagName == tag) parts.push({heading: node, nodes: []});
    else parts.at(-1).nodes.push(node);
  }
  return parts;
}

// "Effort:" and "At tier 3:" have their own style
function markNotes(nodes) {
  for (const node of nodes) {
    const lead = node.firstChild;
    if (node.tagName == "P" && lead?.nodeName == "EM" && text(lead).endsWith(":")) node.classList.add("content-page-note");
  }
}

// The use of an ability is shown next to its name, unless parts of it are used in different ways
function takeUse(nodes) {
  const isMarked = node => node.tagName == "P" && USE.test(text(node));
  const paragraphs = nodes.filter(node => node.tagName == "P" && !node.classList.contains("content-page-note"));
  const marked = nodes.filter(isMarked);
  const [node] = marked;
  const isAlone = node && text(node).match(USE)[0] == text(node);
  if (marked.length != 1 || !(isAlone || node == paragraphs.at(-1)) || node.lastChild.nodeType != Node.TEXT_NODE) return "";

  const use = text(node).match(USE)[1];
  node.lastChild.data = node.lastChild.data.trimEnd().replace(USE, "");
  if (!text(node)) nodes.splice(nodes.indexOf(node), 1);
  return use;
}

// An ability with its picture, for example "Frenzy (1+ Intellect)"
function prepareAbility({heading, nodes}) {
  markNotes(nodes);
  const use = takeUse(nodes);
  const link = heading.querySelector("a.content-link");
  const cost = link ? text(heading).slice(text(link).length).trim().replace(/^\((.*)\)$/, "$1") : "";
  return {
    use, cost,
    name: link ? link.outerHTML : heading.innerHTML,
    img: link && fromUuidSync(link.dataset.uuid)?.img,
    description: toHTML(nodes)
  };
}

function prepareSection({heading, nodes}) {
  const [lead, ...abilities] = splitAt("H3", nodes);
  markNotes(lead.nodes);
  return {title: heading && text(heading), lead: toHTML(lead.nodes), groups: [{abilities: abilities.map(prepareAbility)}]};
}

function preparePanel(changes, benefits) {
  const localize = (key) => game.i18n.localize("CYPHERSYSTEM." + key);
  const rows = [];
  if (changes.wounds) {
    const wounds = WOUNDS.filter(severity => changes.wounds[severity])
      .map(severity => ({label: localize("Wound" + severity.capitalize()), boxes: Array(changes.wounds[severity]).fill(true)}));
    rows.push({label: localize("ContentPage.MoreWounds"), wounds});
  }
  // Only types say what a character can freely use. Everybody can use light weapons.
  if (changes.genreAbilities) {
    for (const kind of ["Weapon", "Armor"]) {
      const weights = WEIGHTS.map(weight => ({
        label: localize("AttackType" + weight.capitalize()).capitalize(),
        canUse: (kind == "Weapon" && weight == "light") || !!changes.freelyUse?.includes(weight + kind)
      }));
      rows.push({label: localize(kind == "Weapon" ? "Weapons" : "Armor"), weights});
    }
  }
  if (changes.chooseWeapon) rows.push({label: localize("ContentPage.StartsWith"), html: localize("ContentPage.ChooseWeapon")});

  const others = [];
  for (const benefit of benefits) {
    const label = benefit.querySelector(":scope > em:first-child");
    if (label && text(label).endsWith(":")) {
      label.remove();
      rows.push({label: text(label).slice(0, -1), html: benefit.innerHTML});
    } else if (TRAINED.test(text(benefit))) {
      rows.push({label: localize("ContentPage.TrainedIn"), html: withoutStart(benefit, TRAINED)});
    } else if (changes.choosePool && CHOOSE_POOL.test(text(benefit))) {
      const [, points, pools] = text(benefit).match(CHOOSE_POOL);
      rows.unshift({label: localize("ContentPage.Pools"), html: `${points} ${pools}`});
    } else {
      others.push(benefit.innerHTML);
    }
  }
  if (rows.length && others.length) rows.push({label: localize("ContentPage.Also"), list: others});

  const hasNumbers = changes.pools || changes.edge;
  return {
    pools: hasNumbers && POOLS.map(pool => ({label: localize(pool.capitalize()), points: changes.pools?.[pool] ?? 0})),
    edge: changes.edge,
    rows,
    list: rows.length ? [] : others,
    isEmpty: !hasNumbers && !rows.length && !others.length
  };
}

// The list of benefits, without those that the numbers of the panel show
function takeBenefits(nodes, changes) {
  const list = nodes.find(node => node.tagName == "UL");
  if (!list) return [];
  const intro = nodes[nodes.indexOf(list) - 1];
  if (/^You gain (all of )?the following (benefits|characteristics):$/.test(intro && text(intro))) nodes.splice(nodes.indexOf(intro), 1);
  nodes.splice(nodes.indexOf(list), 1);
  return [...list.children].filter(item => !Object.entries(IN_PANEL).some(([key, pattern]) => changes[key] && pattern.test(text(item)))
    && !(changes.genreAbilities && IN_PANEL.freelyUse.test(text(item))));
}

// Abilities of the first tier, and what can be chosen there and later
function prepareTiers(section, benefits) {
  const [group] = section.groups;
  const tiers = [{tier: "1", abilities: group.abilities, choose: []}];
  const others = [];
  for (const benefit of benefits) {
    const later = text(benefit).match(CHOOSE_LATER);
    if (later) tiers.push({tier: `${later[1]} & ${later[2]}`, choose: ["Choose" + withoutStart(benefit, /^At tier \d and tier \d, choose/)]});
    else if (CHOOSE_FIRST.test(text(benefit))) tiers[0].choose.push("Choose one" + withoutStart(benefit, /^One/));
    else others.push(benefit);
  }
  section.groups = tiers;
  return others;
}

// Lists with a label for each entry, like the genre themes of foci, are in the panel. Others stay in the text.
function hasLabels(list) {
  return [...list.children].every(item => item.firstElementChild?.nodeName == "EM" && text(item.firstElementChild).endsWith(":"));
}

// The size of the flowchart: rows and the space between them in pixels, columns in halves of a box
const CHART_ROW = 78;
const CHART_GAP = 42;

// The largest width of a description in a tooltip, with some space around it
const TOOLTIP_WIDTH = 450;

// The flowchart of a focus shows which abilities unlock others. Lines run in the space between two tiers.
function prepareFlowchart(nodes) {
  if (!nodes?.length) return null;
  const columns = Math.max(...nodes.map(node => node.column)) + 2;
  const byUuid = new Map(nodes.map(node => [node.uuid, node]));
  const center = node => (node.column + 1) / columns * 100;
  const tiers = [];
  const lines = [];

  for (const node of nodes) {
    const tier = tiers.find(tier => tier.tier == node.tier) ?? tiers[tiers.push({tier: node.tier, nodes: []}) - 1];
    const next = nodes.find(other => other.tier == node.tier && other.column == node.column + 2);
    const toNext = !!next && node.to.includes(next.uuid);
    const fromNext = !!next && next.to.includes(node.uuid);
    tier.nodes.push({
      ...node,
      img: fromUuidSync(node.uuid)?.img,
      left: node.column / columns * 100,
      width: 200 / columns,
      isUnlocked: nodes.some(other => other.tier < node.tier && other.to.includes(node.uuid)),
      arrow: (toNext && fromNext) ? "fa-arrows-left-right" : toNext ? "fa-arrow-right" : fromNext ? "fa-arrow-left" : ""
    });
    for (const uuid of node.to) {
      const target = byUuid.get(uuid);
      if (target.tier == node.tier) continue;
      const top = (node.tier - 1) * (CHART_ROW + CHART_GAP) + CHART_ROW;
      const bottom = top + CHART_GAP - 5;
      lines.push({from: node.uuid, to: uuid, path: `M ${center(node)} ${top} L ${center(target)} ${bottom}`});
    }
  }
  return {tiers, lines, isWide: columns > 6, height: tiers.length * (CHART_ROW + CHART_GAP) - CHART_GAP};
}

export function preparePage(html, changes) {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  const [first, ...parts] = splitAt("H2", [...body.children]);
  const isType = !!changes.genreAbilities;
  const isFocus = !!changes.choose;
  const sections = [];
  let benefits = [];

  if (!isType && first.nodes.some(node => node.tagName == "UL" && (hasLabels(node) || changes.pools || changes.choosePool || changes.skills || changes.other))) {
    benefits = takeBenefits(first.nodes, changes);
  }
  // Text after the benefits, such as advice about a species, comes after the panel
  const [intro, ...abilities] = splitAt("H3", first.nodes);
  const isAdvice = node => node.tagName == "BLOCKQUOTE";

  for (const [index, part] of parts.entries()) {
    if (isType && index == 0) {
      sections.push({title: text(part.heading), backgrounds: part.nodes.flatMap(node => [...node.children]).map(item => item.innerHTML)});
      continue;
    }
    if (isType && index == 1) {
      const all = takeBenefits(part.nodes, changes);
      const section = prepareSection(part);
      benefits = prepareTiers(section, all);
      sections.push(section);
      continue;
    }
    const section = prepareSection(part);
    if (isFocus && /^Tier \d$/.test(section.title)) section.choose = (index == 0) ? changes.choose.first : changes.choose.later;
    sections.push(section);
  }
  return {
    intro: toHTML(intro.nodes.filter(node => !isAdvice(node))),
    advice: toHTML(intro.nodes.filter(isAdvice)),
    abilities: abilities.map(prepareAbility),
    panel: preparePanel(changes, benefits),
    sections
  };
}

// Everything that the template needs for the page of an entry. The text has to be enriched.
export function prepareContentPage(entry, enriched) {
  const {changes = {}, icon, genres = [], flowchart} = entry.flags.cyphersystem ?? {};
  return {
    icon,
    name: entry.name,
    genres: genreNames(genres).join(" · "),
    ...preparePage(enriched, changes),
    flowchart: prepareFlowchart(flowchart)
  };
}

// The card with the description of an ability in the flowchart
function findAbility(element, uuid) {
  return element.querySelector(`.content-page-ability h3 a[data-uuid="${uuid}"]`)?.closest(".content-page-ability");
}

// Lines from and to the ability under the cursor stand out
function highlightLines(element, uuid) {
  for (const line of element.querySelectorAll(".content-page-chart path")) {
    line.classList.toggle("active", !!uuid && [line.dataset.from, line.dataset.to].includes(uuid));
  }
}

// Pictures in links to equipment, and tooltips in the flowchart. Its lines can also stand for something else than the cursor.
// Flowcharts that stay the same after a change are only activated once.
export function activateContentPage(element, {followsCursor = true, isActive = () => false} = {}) {
  for (const link of element.querySelectorAll(".content-page a.content-link[data-uuid*='.new-cypher-equipment.']")) {
    const img = fromUuidSync(link.dataset.uuid)?.img;
    if (!img) continue;
    const picture = document.createElement("img");
    picture.src = img;
    picture.alt = "";
    link.querySelector("i")?.replaceWith(picture);
  }
  for (const node of element.querySelectorAll(".content-page-chart button")) {
    if (isActive(node.closest(".content-page-chart"))) continue;
    for (const event of ["pointerenter", "focus"]) node.addEventListener(event, () => {
      if (followsCursor) highlightLines(element, node.dataset.uuid);
      // The description is next to the ability, on the side with enough space
      const hasSpace = node.getBoundingClientRect().right + TOOLTIP_WIDTH < window.innerWidth;
      node.dataset.tooltipDirection = hasSpace ? "RIGHT" : "LEFT";
    });
    if (followsCursor) for (const event of ["pointerleave", "blur"]) node.addEventListener(event, () => highlightLines(element, null));
    const description = findAbility(element, node.dataset.uuid)?.querySelector(".content-page-text");
    if (description) node.dataset.tooltipHtml = abilityTooltip(description.innerHTML);
    node.dataset.description = node.dataset.tooltipHtml ?? "";
  }
}

// Where abilities are chosen, arrows are active if they come from one that the character has or that is chosen
export function showArrows(element, isTaken, leads) {
  for (const node of element.querySelectorAll(".content-page-chart-node.reached")) node.classList.remove("reached");
  for (const line of element.querySelectorAll(".content-page-chart path")) {
    const isActive = isTaken(line.dataset.from);
    line.classList.toggle("active", isActive);
    if (!isActive) continue;
    line.parentElement.append(line);  // above the others
    element.querySelector(`.content-page-chart button[data-uuid="${line.dataset.to}"]`)?.parentElement.classList.add("reached");
  }
  // Between abilities of the same tier
  for (const arrow of element.querySelectorAll(".content-page-chart-node > i")) {
    const [left, right] = [arrow.parentElement, arrow.parentElement.nextElementSibling].map(node => node?.querySelector("button").dataset.uuid);
    arrow.classList.toggle("active", !!(leads(left, right) || leads(right, left)));
  }
}

// The tooltip says above the description why an ability can't be chosen
export function showLocked(button, reasons) {
  const list = reasons.map(reason => `<li>${reason}</li>`).join("");
  const hint = `<div class="advance-reasons"><b>${game.i18n.localize("CYPHERSYSTEM.Advance.Locked")}</b><ul>${list}</ul></div>`;
  button.dataset.tooltipHtml = button.dataset.description.replace(/^<div[^>]*>/, frame => frame + hint) || abilityTooltip(hint);
}

// For elements within data-tooltip-class="content-page-tooltip-frame"
export function abilityTooltip(html) {
  return `<div class="content-page content-page-text content-page-tooltip themed ${uiTheme()}">${html}</div>`;
}

// Some equipment has no description, but all of it has a price category
export function itemTooltip({system}) {
  const category = system.price?.category;
  const hasPrice = category && category != "none";
  const price = hasPrice ? `<p>${game.i18n.localize("CYPHERSYSTEM.PriceCategory")}: ${game.i18n.localize("CYPHERSYSTEM.Price" + category.titleCase().replaceAll(" ", ""))}</p>` : "";
  const text = (system.description ?? "") + price;
  return text && abilityTooltip(text);
}

// Go from the flowchart to the description
export function showAbility(element, uuid) {
  const ability = findAbility(element, uuid);
  if (!ability) return;
  game.tooltip.deactivate();
  ability.scrollIntoView({behavior: "smooth", block: "center"});
  ability.animate([{boxShadow: "0 0 0 2px var(--cypher-accent)"}, {boxShadow: "0 0 0 2px transparent"}], {duration: 1800, easing: "ease-in"});
}

export class ContentPageSheet extends JournalEntryPageProseMirrorSheet {

  static DEFAULT_OPTIONS = {
    actions: {
      chooseBackground: this.#onChooseBackground,
      showAbility: this.#onShowAbility
    }
  };

  static VIEW_PARTS = {
    content: {template: "systems/cyphersystem/templates/journal/content-page.html", root: true}
  };

  async _prepareContentContext(context, options) {
    await super._prepareContentContext(context, options);
    const entry = this.page.parent;
    if (this.isView && entry.flags.cyphersystem?.icon) context.content = prepareContentPage(entry, context.text.enriched);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    activateContentPage(this.element);
  }

  static #onShowAbility(_event, target) {
    showAbility(this.element, target.dataset.uuid);
  }

  static #onChooseBackground() {
    const items = [...this.element.querySelectorAll(".content-page-backgrounds li")];
    const others = items.filter(item => !item.classList.contains("chosen"));
    for (const item of items) item.classList.remove("chosen");
    others[Math.floor(Math.random() * others.length)]?.classList.add("chosen");
  }
}

// The journal around a page opens without the list of its contents. The button at the side still shows it.
export class ContentEntrySheet extends JournalEntrySheet {

  static DEFAULT_OPTIONS = {
    position: {width: 860}
  };

  #hasOpened = false;

  _configureRenderOptions(options) {
    if (!this.#hasOpened) options.expanded ??= false;
    this.#hasOpened = true;
    super._configureRenderOptions(options);
  }
}

export function registerContentPages() {
  if (!isNewUI()) return;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntry, "cyphersystem", ContentEntrySheet, {
    makeDefault: false,
    label: "CYPHERSYSTEM.SheetClassContentPage"
  });
  foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, "cyphersystem", ContentPageSheet, {
    types: ["text"],
    makeDefault: false,
    label: "CYPHERSYSTEM.SheetClassContentPage"
  });
}
