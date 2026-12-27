// Part of the world of dev.sh: opens the sheet, the roll window, and the chat, and reloads the page after changes to the code.

Hooks.on("hotReload", function (data) {
  if (data.extension == "js") foundry.utils.debouncedReload();
});

Hooks.once("ready", async function () {
  const actor = game.actors.getName("Tess");
  if (!actor || !game.user.isGM) return;
  ui.sidebar.expand();
  ui.sidebar.changeTab("chat", "primary");
  await actor.sheet.render(true, {position: {left: 110, top: 20}});
  const tab = sessionStorage.getItem("dev-tab") || "combat";
  actor.sheet.element.querySelector(`nav [data-tab="${tab}"], .tabs [data-tab="${tab}"]`)?.click();
  await game.cyphersystem.rollEngineMain({actorUuid: actor.uuid, skipDialog: false, pool: "Might", title: "Climbing"});
  setTimeout(function () {
    const roll = foundry.applications.instances.values().find((app) => app.constructor.name == "RollEngineDialogSheet");
    roll?.setPosition({left: 790, top: 20});
  }, 300);
});

// Remember the open tab of the sheet
document.addEventListener("click", function (event) {
  const tab = event.target.closest?.(".application.actor nav [data-tab], .application.actor .tabs [data-tab]");
  if (tab) sessionStorage.setItem("dev-tab", tab.dataset.tab);
});
