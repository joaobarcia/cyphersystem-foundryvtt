// Part of the world of dev.sh: opens what is being worked on, and reloads the page after changes to the code.

import {canBuild} from "/systems/cyphersystem/module/utilities/character-builder.js";
import {openCharacterAdvancement} from "/systems/cyphersystem/module/forms/character-advancement-sheet.js";
import {openCharacterBuilder} from "/systems/cyphersystem/module/forms/character-builder-sheet.js";

// Change this to what is being worked on
const SHOWN = "builder";

// The step of the character builder that opens first, here the one with the portraits
const STEP = "identity";

const NAME = "New Character";

const OPEN = {
  async book() {
    const [book] = await game.packs.get("cyphersystem.new-cypher-book").getDocuments();
    await book.sheet.render({force: true});
  },
  async builder() {
    const actor = game.actors.find((actor) => actor.name == NAME && canBuild(actor)) ?? await Actor.create({name: NAME, type: "pc"});
    openCharacterBuilder(actor);
  },

  async advancement() {
    const actor = game.actors.getName("Tess");
    await actor.sheet.render({force: true, position: {left: 110, top: 60}});
    // GMs and players have different groups of tabs
    actor.sheet.element.querySelector("nav [data-tab=advancement]")?.click();
    openCharacterAdvancement(actor);
  },

  async combat() {
    if (game.combat && !game.combat.started) await game.combat.startCombat();
    ui.sidebar.expand();
    ui.combat.activate();
  },

  async creatures() {
    const pack = game.packs.get("cyphersystem.older-creatures");
    await pack.render({force: true, position: {left: 110, top: 60}});
    const dragon = await pack.getDocument(pack.index.getName("Dragon")._id);
    dragon.sheet.render({force: true, position: {left: 500, top: 60}});
  }
};

Hooks.on("hotReload", function (data) {
  if (data.extension == "js") foundry.utils.debouncedReload();
});

Hooks.once("ready", function () {
  // The world is empty until dev_world.py has created the example characters
  if (game.actors.getName("Tess") && game.user.isGM) OPEN[SHOWN]();
});

// Go back to the same step after the page was loaded again
Hooks.on("renderCharacterBuilderSheet", function (app, element) {
  const step = sessionStorage.getItem("dev-step") ?? STEP;
  if (!app.devStepShown && step) element.querySelector(`.builder-steps [data-step="${step}"]`)?.click();
  else sessionStorage.setItem("dev-step", element.querySelector(".builder-content").dataset.step);
  app.devStepShown = true;
});
