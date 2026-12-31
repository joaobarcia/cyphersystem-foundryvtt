/**
 * New UI: descriptions in the chat can have tables with a range of numbers in each row, such as "01–15 | Cold".
 * They have a button that rolls and shows the result. This also works for lists, such as "01–07 Astronomy".
 */

import {messageCard} from "./chat-cards.js";

const DICE = /\bd(\d+)\b/;
const RANGE = /^(\d+)(?:\s*[–-]\s*(\d+))?(?:\s+(.*))?$/s;

// 00 is the highest number, and d00 is the same as d100
function toNumber(text) {
  return Number(text) || 100;
}

function readRow(cells) {
  const [first, ...others] = cells.map(cell => cell.textContent.trim());
  const match = first?.match(RANGE);
  if (!match) return null;
  const [, start, end = start, text] = match;
  return {start: toNumber(start), end: toNumber(end), text: [text, ...others].filter(Boolean).join(", ")};
}

// Null if it isn't a table for rolls
function readTable(element) {
  const lines = (element.tagName == "TABLE")
    ? [...element.rows].map(row => [...row.cells])
    : [...element.children].map(item => [item]);
  const [header, ...others] = lines;
  const heading = header?.map(cell => cell.textContent.trim()).join(" ") ?? "";
  const dice = heading.match(DICE);
  const rows = others.map(readRow);
  if (!dice || !rows.length || rows.includes(null)) return null;
  element.classList.add("table-for-rolls");
  return {die: toNumber(dice[1]), rows, name: header.at(1)?.textContent.trim() || heading.replace(DICE, "").trim()};
}

async function rollTable({die, rows, name}, title, speaker) {
  const roll = await new Roll("1d" + die).evaluate();
  const row = rows.find(({start, end}) => roll.total >= start && roll.total <= end);
  await roll.toMessage({
    speaker,
    flavor: await messageCard({
      title,
      note: name,
      numbers: [{label: "CYPHERSYSTEM.Rolled", value: roll.total, class: "main"}],
      results: [{text: row?.text ?? "–"}]
    })
  });
}

export function activateChatTables() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    for (const description of html.querySelectorAll(".chat-card-item-description")) addButtons(message, html, description);
  });
}

function addButtons(message, html, description) {
  const offeredItem = description.closest(".offered-item")?.querySelector(".offered-item-name");
  const title = (offeredItem ?? html.querySelector(".roll-card-title span"))?.textContent.trim();
  const tables = [...description.querySelectorAll("table, ul")].map(readTable).filter(Boolean);
  for (const table of tables.reverse()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "roll-table";
    button.innerHTML = '<i class="cypher-die"></i>';
    button.append(game.i18n.format("CYPHERSYSTEM.RollTable", {name: table.name}));
    button.addEventListener("click", () => rollTable(table, title, message.speaker));
    description.after(button);
  }
}
