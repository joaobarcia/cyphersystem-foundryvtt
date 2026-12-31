/**
 * New Cypher: links to the book with the rules, and rolls on its random tables. The book is only in English.
 */

const PACK = "cyphersystem.new-cypher-book";

/** Open the book on a page. The anchor is the heading on that page, such as "treatment". */
export async function openRules(pageName, anchor) {
  const pack = game.packs.get(PACK);
  // Not getDocuments, which would load it again and open a second window
  const book = await pack.getDocument(pack.index.contents[0]._id);
  const pageId = book.pages.getName(pageName)?.id;
  const {sheet} = book;
  await sheet.render({force: true, pageId, anchor});
  if (sheet.minimized) await sheet.maximize();
  sheet.bringToFront();
}

/** The title of a section, as a link to its rules */
export function rulesLink(title, page, anchor) {
  const link = document.createElement("a");
  link.className = "rules-link";
  link.textContent = title;
  link.dataset.action = "openRules";
  link.dataset.page = page;
  if (anchor) link.dataset.anchor = anchor;
  link.dataset.tooltip = "CYPHERSYSTEM.GoToRules";
  return link.outerHTML;
}

/** Tables that start with a column for a die, such as d00, get a button that rolls on them */
export function addRollButtons(element) {
  for (const table of element.querySelectorAll("table")) {
    if (!dieOf(table)) continue;
    const bar = document.createElement("div");
    bar.className = "cypher-book-roll";
    bar.innerHTML = `<button type="button" data-action="rollTable"><i class="cypher-die"></i> ${game.i18n.localize("CYPHERSYSTEM.RollOnTable")}</button><span aria-live="polite"></span>`;
    table.before(bar);
  }
}

/** Shows the result next to the button, because the row can be far below */
export function rollTable(bar) {
  const table = bar.nextElementSibling;
  const number = Math.ceil(CONFIG.Dice.randomUniform() * dieOf(table)) || 1;
  const rows = [...table.rows].slice(1);
  const row = rows.find(({cells}) => {
    const [low, high = low] = cells[0].textContent.trim().split("–").map(text => Number(text) || 100);  // 00 is 100
    return number >= low && number <= high;
  });
  for (const other of rows) other.classList.toggle("chosen", other == row);
  const result = document.createElement("b");
  result.textContent = String(number % 100).padStart(2, "0");
  bar.querySelector("span").replaceChildren(result, ...[...row.cells[1].childNodes].map(node => node.cloneNode(true)));
}

// d00 is rolled with 100 sides
function dieOf(table) {
  const [, sides] = table.rows[0]?.cells[0]?.textContent.trim().match(/^d(\d+)$/) ?? [];
  return sides && (Number(sides) || 100);
}
