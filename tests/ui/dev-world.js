// Part of the world of dev.sh: opens the character builder, and reloads the page after changes to the code.

import {canBuild} from "/systems/cyphersystem/module/utilities/character-builder.js";
import {openCharacterBuilder} from "/systems/cyphersystem/module/forms/character-builder-sheet.js";

const NAME = "New Character";

Hooks.on("hotReload", function (data) {
  if (data.extension == "js") foundry.utils.debouncedReload();
});

Hooks.once("ready", async function () {
  // The world is empty until dev_world.py has created the example characters
  if (!game.actors.getName("Tess") || !game.user.isGM) return;
  const actor = game.actors.find((actor) => actor.name == NAME && canBuild(actor)) ?? await Actor.create({name: NAME, type: "pc"});
  openCharacterBuilder(actor);
});

// Go back to the same step after the page was loaded again
Hooks.on("renderCharacterBuilderSheet", function (app, element) {
  const step = sessionStorage.getItem("dev-step");
  if (!app.devStepShown && step) element.querySelector(`.builder-steps [data-step="${step}"]`)?.click();
  else sessionStorage.setItem("dev-step", element.querySelector(".builder-content").dataset.step);
  app.devStepShown = true;
});
