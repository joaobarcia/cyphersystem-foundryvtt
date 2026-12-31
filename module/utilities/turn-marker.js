import {followUpStop, hasFollowUp} from "./round-actions.js";
import {isNewUI} from "./ui-style.js";

/**
 * The markers of tokens during encounters: Foundry's marker for the current turn has a picture for each interface style,
 * and moves to everyone who can act at the Follow-up actions. The combatant below the mouse, in the combat tracker or on the map,
 * has a plain light ring instead, and is a bit brighter. Only this user sees it.
 */

const BRIGHTNESS = 1.35;
const GLOW_WIDTH = 0.36;  // relative to the radius of the token
const GLOW_STEPS = 12;
const GLOW_ALPHA = 0.045;

const trackers = new WeakSet();
let hovered = null;
let followUpToken = null;

export function activateTurnMarkers() {
  // The settings are registered later. Pictures that are chosen in the settings of the tracker or of a token are still used.
  Hooks.once("setup", () => {
    if (isNewUI()) CONFIG.Combat.fallbackTurnMarker = `systems/cyphersystem/icons/markers/turn-${game.settings.get("cyphersystem", "interfaceStyle")}.webp`;
  });

  // Foundry only updates the markers when the turn changes, but not for the Follow-up actions
  Hooks.on("updateCombatant", ({combat}) => refreshMarkers(combat));
  Hooks.on("updateCombat", refreshMarkers);

  Hooks.on("renderCombatTracker", (tracker, element) => {
    if (trackers.has(element)) return;
    trackers.add(element);
    const tokenOf = id => tracker.viewed?.combatants.get(id)?.token?.object ?? null;
    element.addEventListener("pointerover", event => {
      const row = event.target.closest(".combatant[data-combatant-id]");
      const person = event.target.closest(".cypher-follow-up [data-combatant-id]");
      const token = tokenOf((row ?? person)?.dataset.combatantId);
      hoverFollowUp(event, person ? token : null, token);
    });
    element.addEventListener("pointerleave", event => hoverFollowUp(event, null));
  });

  // Foundry marks the row of the token below the mouse, but doesn't know the Follow-up actions
  Hooks.on("hoverToken", (token, hover) => {
    const id = token.combatant?.id;
    if (!id) return;
    for (const person of document.querySelectorAll(`.cypher-follow-up [data-combatant-id="${id}"]`)) person.classList.toggle("hover", hover);
  });
}

// Names at the Follow-up actions mark their token like the rows of Foundry, which marks the token of a row by itself
function hoverFollowUp(event, token, current = token) {
  if (followUpToken && followUpToken != current && !followUpToken.destroyed) followUpToken._onHoverOut(event);
  followUpToken = null;
  if (!token?.visible || !token._canHover(game.user, event)) return;
  token._onHoverIn(event, {hoverOutOthers: true});
  followUpToken = token;
}

function refreshMarkers(combat) {
  if (!canvas.ready || !combat?.isView) return;
  const tokens = new Set([...canvas.tokens.turnMarkers, combat.combatant?.token?.object, ...combat.turns.filter(hasFollowUp).map(({token}) => token?.object)]);
  for (const token of tokens) token?.renderFlags.set({refreshTurnMarker: true});
}

/** Whether a token is marked during the Follow-up actions, or null at any other time */
export function isMarkedForFollowUp(token) {
  const {combat} = game;
  if (!combat || !followUpStop(combat)) return null;
  return combat.turns.some(combatant => combatant.tokenId == token.id && hasFollowUp(combatant));
}

/** Foundry decides whether a token is highlighted, on the map or from the tracker. It's not lit while tokens are dragged. */
export function updateHoverLight(token) {
  if (token.isPreview) return;
  if (token.hover && token.combatant && !token.layer._draggedToken && isNewUI()) showHoverRing(token);
  else if (hovered?.token == token) showHoverRing(null);
}

function showHoverRing(token) {
  const isCurrent = !!token?.turnMarker;
  if (token && hovered?.token == token && hovered.isCurrent == isCurrent && !hovered.ring.destroyed) return;
  for (const part of [hovered?.ring, hovered?.light]) if (part && !part.destroyed) part.destroy();
  hovered = null;
  if (!token) return;

  // Around the marker of the current turn, which has 1.5 times the size of the token
  const ring = token.addChildAt(createRing(token.externalRadius, isCurrent ? 1.55 : 1.17), 0);
  let light = null;
  if (token.mesh?.texture?.valid) {
    // Foundry cuts the shape of the token out of everything below voidMesh
    light = token.addChildAt(createLight(token.mesh), token.voidMesh?.parent == token ? token.getChildIndex(token.voidMesh) + 1 : 1);
  }
  for (const part of [ring, light]) part?.position.set(token.center.x - token.x, token.center.y - token.y);
  hovered = {token, isCurrent, ring, light};
}

// A brighter copy of the picture covers the token
function createLight(mesh) {
  const light = new PIXI.Sprite(mesh.texture);
  light.anchor.copyFrom(mesh.anchor);
  light.scale.copyFrom(mesh.scale);
  light.rotation = mesh.rotation;
  light.alpha = mesh.alpha;
  const filter = new PIXI.ColorMatrixFilter();
  filter.brightness(BRIGHTNESS, false);
  filter.resolution = canvas.app.renderer.resolution;
  light.filters = [filter];
  light.name = "cypher-hover-light";
  light.eventMode = "none";
  return light;
}

// A soft line with a glow, which is made of many faint rings on top of each other
function createRing(tokenRadius, size) {
  const ring = new PIXI.Graphics();
  for (let i = GLOW_STEPS; i > 0; i--) {
    const width = tokenRadius * GLOW_WIDTH * i / GLOW_STEPS;
    ring.lineStyle(width, 0xffffff, GLOW_ALPHA).drawCircle(0, 0, tokenRadius * size);
  }
  for (const [width, alpha] of [[0.09, 0.18], [0.05, 0.25]]) {
    ring.lineStyle(tokenRadius * width, 0xffffff, alpha).drawCircle(0, 0, tokenRadius * size);
  }
  ring.name = "cypher-hover-ring";
  ring.eventMode = "none";
  return ring;
}
