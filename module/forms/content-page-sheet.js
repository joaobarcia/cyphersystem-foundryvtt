/**
 * New UI: the pages of types, foci, descriptors, species, and lists of abilities in the compendiums.
 *
 * They are normal text pages with this sheet in flags.core.sheetClass. The panel with numbers comes from the saved data
 * (flags.cyphersystem.changes of the entry, see content/README.md), and everything else from the text. What the panel
 * shows is left out of the text. Whatever isn't recognized is shown as it is, so nothing gets lost.
 */

import {genreNames} from "../utilities/genres.js";
import {addRollButtons, rollTable} from "../utilities/rules-book.js";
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

// The tooltip of a link says what a click does: go to another page of the same journal, or open another window.
// The one of Foundry is only the type of document, such as "Text Page".
function nameLinks(element, page) {
  for (const link of element.querySelectorAll("a.content-link[data-uuid]")) {
    const {id, uuid} = link.dataset;
    const isSameJournal = page.parent.pages.has(id);
    const name = isSameJournal ? null : fromUuidSync(uuid, {strict: false})?.name;
    if (!isSameJournal && !name) continue;
    delete link.dataset.tooltip;
    link.dataset.tooltipText = isSameJournal ? game.i18n.localize("CYPHERSYSTEM.GoToPage") : game.i18n.format("CYPHERSYSTEM.OpenLink", {name});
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
    nameLinks(this.element, this.page);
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

// The cover is in a category without a name, because Foundry shows pages without a category at the end,
// and only displays a text instead of an empty name
const hasNoName = category => category?._source.name === "";
const isCover = page => hasNoName(page?.parent.categories.get(page.category));

// The rules. The pages are normal text, and the window has the list of chapters.
export class BookPageSheet extends JournalEntryPageProseMirrorSheet {

  static DEFAULT_OPTIONS = {
    actions: {
      rollTable: (_event, target) => rollTable(target.closest(".cypher-book-roll"))
    }
  };

  static VIEW_PARTS = {
    content: {template: "systems/cyphersystem/templates/journal/book-page.html", root: true}
  };

  async _prepareContentContext(context, options) {
    await super._prepareContentContext(context, options);
    context.uiTheme = uiTheme();
    context.name = this.page.name;
    if (isCover(this.page)) {
      const color = {standard: "color", fantasy: "black"}[game.settings.get("cyphersystem", "interfaceStyle")] ?? "white";
      context.logo = `systems/cyphersystem/icons/background/compatible-cypher-${color}.png`;
    }
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    nameLinks(this.element, this.page);
    if (this.isView) addRollButtons(this.element);
  }
}

export class BookSheet extends JournalEntrySheet {

  static DEFAULT_OPTIONS = {
    classes: ["cypher-book"],
    position: {width: 1080, height: 860},
    actions: {
      toggleSection: this.#onToggleSection,
      goToHeading: this.#onGoToHeading,
      toggleSearch: this.#onToggleSearch
    }
  };

  // IDs of the open chapters and of the open pages with pages or headings below them. At first, only those of the
  // current page.
  #open = new Set();
  #shownPage = null;

  // Search the whole text, unless the button for the names of pages is clicked
  #searchMode = CONST.DIRECTORY_SEARCH_MODES.FULL;

  get searchMode() {
    return this.#searchMode;
  }

  // The heading that was clicked in the sidebar
  #chosenHeading = null;

  // Foundry would draw the whole sidebar again for each page, which flashes
  _configureRenderOptions(options) {
    super._configureRenderOptions(options);
    if (!this.rendered || !options.pageChanged || options.modeChanged || options.renderContext) return;
    const listed = [...this.element.querySelectorAll(".toc [data-page-id]")].map(entry => entry.dataset.pageId);
    if (listed.join() == Object.keys(this._pages).join()) options.parts = options.parts.filter(part => part != "sidebar");
  }

  _replaceHTML(result, content, options) {
    super._replaceHTML(result, content, options);
    if (result.sidebar) this.#prepareSidebar();
    this.#showPage();
  }

  goToPage(pageId, options = {}) {
    this.#chosenHeading = options.anchor;
    const result = super.goToPage(pageId, options);
    this.#markHeading();
    return result;
  }

  // The sidebar has the headings of all pages from the start, so only the text needs to be prepared
  async _renderHeadings(_pageNode, toc) {
    for (const {slug, element} of Object.values(toc ?? {})) {
      if (element) element.dataset.anchor = slug;
    }
  }

  // The sidebar has three levels: chapters, pages, and either the pages below a page or its main headings
  #prepareSidebar() {
    const list = this.element.querySelector(".toc");
    const {scrollTop} = list;
    for (const entry of list.querySelectorAll("[data-page-id]")) {
      const page = this.entry.pages.get(entry.dataset.pageId);
      entry.classList.toggle("cypher-book-cover-link", isCover(page));
      if (!entry.classList.contains("level2") && !entry.nextElementSibling?.classList.contains("level2")) this.#addHeadings(entry, page);
    }
    for (const {element} of this.#findSections()) this.#addToggle(element);
    this.#showSections();
    list.scrollTop = scrollTop;
  }

  #addHeadings(entry, page) {
    const headings = Object.values(page.toc ?? {}).filter(heading => heading.level == 2).sort((a, b) => a.order - b.order);
    if (!headings.length) return;
    const list = document.createElement("ol");
    list.className = "headings";
    for (const {slug, text} of headings) {
      const item = document.createElement("li");
      item.className = "heading h2";
      item.dataset.anchor = slug;
      const link = document.createElement("a");
      link.className = "heading-link";
      link.dataset.action = "goToHeading";
      link.textContent = text;
      item.append(link);
      list.append(item);
    }
    entry.append(list);
  }

  // Marks the current page in the sidebar, and opens what it's in
  #showPage() {
    for (const entry of this.element.querySelectorAll(".toc [data-page-id]")) entry.classList.toggle("active", entry.dataset.pageId == this.pageId);
    if (this.pageId == this.#shownPage) return;
    this.#shownPage = this.pageId;
    this.#open.add(this.pageId);
    for (const {id, pages} of this.#findSections()) {
      if (pages.some(page => page.dataset.pageId == this.pageId)) this.#open.add(id);
    }
    this.#showSections();
  }

  // Foundry calls this when headings appear or disappear while scrolling, and would scroll the sidebar too
  _synchronizeSidebar() {
    this.#markHeading();
  }

  // The heading that was clicked while it's visible, or else the last one that starts above the text, or at its top
  #markHeading() {
    const text = this.element?.querySelector(".journal-entry-pages");
    if (!text) return;
    const {top, bottom} = text.getBoundingClientRect();
    const allLinks = [...this.element.querySelectorAll(".toc .headings [data-anchor]")];
    const links = allLinks.filter(link => link.closest("[data-page-id]").dataset.pageId == this.pageId);
    const headings = [...text.querySelectorAll("[data-anchor]")].filter(heading => links.some(link => link.dataset.anchor == heading.dataset.anchor));
    const topOf = heading => heading.getBoundingClientRect().top;
    const chosen = headings.find(heading => heading.dataset.anchor == this.#chosenHeading && topOf(heading) >= top - 5 && topOf(heading) < bottom);
    if (!chosen) this.#chosenHeading = null;
    const current = chosen ?? headings.findLast(heading => topOf(heading) <= top + 40);
    for (const link of allLinks) link.classList.toggle("current", links.includes(link) && link.dataset.anchor == current?.dataset.anchor);
  }

  async _onRender(context, options) {
    await super._onRender(context, options);

    // The whole window has the interface style, also if the journals of Foundry have another theme
    this.element.classList.remove("theme-dark", "theme-light");
    this.element.classList.add("themed", uiTheme());

    if (options.pageChanged) {
      this.#chosenHeading = options.anchor;
      const entry = this.element.querySelector(`.toc [data-page-id="${this.pageId}"] > .page-heading`);
      if (entry) {
        // What was clicked doesn't move, also if it's partly hidden at the edge
        const {top, height} = entry.getBoundingClientRect();
        const list = entry.closest(".toc").getBoundingClientRect();
        const middle = top + height / 2;
        if (middle < list.top || middle > list.bottom) entry.scrollIntoView({behavior: "instant", block: "center"});
      }
    }
    this.#markHeading();
  }

  // Everything that can be closed: chapters with all of their pages, and pages of the first level with the pages of
  // the second level after them, or with headings
  #findSections() {
    const sections = [];
    let chapter, parent;
    for (const element of this.element.querySelectorAll(".toc > ol > li")) {
      if (isCover(this.entry.pages.get(element.dataset.pageId))) continue;
      if (element.dataset.categoryId) {
        if (hasNoName(this.entry.categories.get(element.dataset.categoryId))) element.hidden = true;
        else sections.push(chapter = {id: element.dataset.categoryId, element, pages: []});
        continue;
      }
      chapter?.pages.push(element);
      if (element.classList.contains("level1")) sections.push(parent = {id: element.dataset.pageId, element, pages: []});
      else parent?.pages.push(element);
    }
    return sections.filter(({element, pages}) => pages.length || element.querySelector(".headings"));
  }

  #addToggle(element) {
    if (element.querySelector(".cypher-book-toggle")) return;
    const icon = '<i class="fa-solid fa-chevron-right" inert></i>';
    if (element.dataset.categoryId) {
      const title = element.querySelector("strong");
      title.dataset.action = "toggleSection";
      title.classList.add("cypher-book-toggle");
      title.setAttribute("role", "button");
      title.insertAdjacentHTML("afterbegin", icon);
      delete element.dataset.tooltip;  // only repeats the title
    }
    // A click on the title of a page opens the page
    else element.querySelector(".page-heading").insertAdjacentHTML("afterbegin", `<a class="cypher-book-toggle" role="button" data-action="toggleSection">${icon}</a>`);
  }

  // A search finds pages in all chapters
  _onSearchFilter(event, query, rgx, html) {
    super._onSearchFilter(event, query, rgx, html);
    html.classList.toggle("searching", !!query);
    for (const {element, pages} of this.#findSections()) {
      if (element.dataset.categoryId) element.hidden = pages.every(page => page.hidden);
    }
  }

  #showSections() {
    const sections = this.#findSections();
    const closed = new Set();
    for (const {id, element, pages} of sections) {
      const isOpen = this.#open.has(id);
      element.classList.toggle("open", isOpen);
      element.querySelector(".cypher-book-toggle").ariaExpanded = isOpen;
      if (!isOpen) pages.forEach(page => closed.add(page));
    }
    for (const page of this.element.querySelectorAll(".toc [data-page-id]")) page.classList.toggle("in-closed-section", closed.has(page));
    for (const list of this.element.querySelectorAll(".toc .headings")) list.hidden = !this.#open.has(list.closest("li").dataset.pageId);
  }

  static #onToggleSearch() {
    const {FULL, NAME} = CONST.DIRECTORY_SEARCH_MODES;
    this.#searchMode = (this.#searchMode == FULL) ? NAME : FULL;
    return this.render({parts: ["sidebar"]});
  }

  // A click on the title of the open page closes or opens what is below it in the sidebar
  static #onGoToHeading(event, target) {
    const entry = target.closest("[data-page-id]");
    const {pageId} = entry.dataset;
    const anchor = target.closest("[data-anchor]")?.dataset.anchor;
    const canClose = entry.querySelector(".cypher-book-toggle") && !entry.closest(".searching");
    if (!anchor && pageId == this.pageId && !this.isMultiple && canClose) BookSheet.#onToggleSection.call(this, event, target);
    else this.goToPage(pageId, {anchor});
  }

  static #onToggleSection(_event, target) {
    const {categoryId, pageId} = target.closest("li").dataset;
    const id = categoryId ?? pageId;
    if (!this.#open.delete(id)) this.#open.add(id);
    this.#showSections();
  }
}

export function registerContentPages() {
  if (!isNewUI()) return;
  foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntry, "cyphersystem", BookSheet, {
    makeDefault: false,
    label: "CYPHERSYSTEM.SheetClassBook"
  });
  foundry.applications.apps.DocumentSheetConfig.registerSheet(JournalEntryPage, "cyphersystem", BookPageSheet, {
    types: ["text"],
    makeDefault: false,
    label: "CYPHERSYSTEM.SheetClassBook"
  });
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
