/**
 * Tooltips of the New UI appear at once, instead of after the delay of Foundry or the browser.
 * Only the large descriptions in the character builder keep the delay of Foundry, because they would cover the options
 * while the mouse moves across them.
 */

// Everything that belongs to this system
const AREAS = ".cyphersystem, .cypher-dialog, .roll-card, .cypher-round-action, .cypher-follow-up, .cypher-book";
const TOOLTIPS = "[data-tooltip], [data-tooltip-text], [data-tooltip-html]";
const WITH_DELAY = ".builder [data-tooltip-html]";
const TEXT_EDITORS = "prose-mirror, .ProseMirror";

export function activateTooltips(body) {
  body.addEventListener("pointerenter", showTooltip, true);
  body.addEventListener("pointerleave", hideTooltip, true);
}

function showTooltip(event) {
  const element = event.target;
  if (!element.closest(AREAS) || element.closest(TEXT_EDITORS)) return;
  if (foundry.nue.Tour.tourInProgress) return;
  if (element.title) replaceTitle(element);
  if (element.matches(TOOLTIPS) && !element.matches(WITH_DELAY)) activate(element);
}

function hideTooltip(event) {
  const element = event.target;
  if (element !== game.tooltip.element || !element.closest(AREAS)) return;
  game.tooltip.deactivate();
  const parent = element.parentElement?.closest(TOOLTIPS);
  if (parent) activate(parent);
}

// The tooltips of the browser always have a delay
function replaceTitle(element) {
  element.dataset.tooltipText = element.title;
  if (!element.textContent.trim()) element.ariaLabel = element.title;
  element.removeAttribute("title");
}

function activate(element) {
  const {tooltip, tooltipText, tooltipHtml} = element.dataset;
  if (!tooltip && !tooltipText && !tooltipHtml && !element.ariaLabel) return;
  game.tooltip.clearPending();
  game.tooltip.activate(element);
}
