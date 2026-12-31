import {RollEngineDialogSheet} from "../../forms/roll-engine-dialog-sheet.js";

export async function rollEngineForm(data) {
  // Create rollEngineForm
  let rollEngineForm = foundry.applications.instances.values().find((app) => app instanceof RollEngineDialogSheet);
  if (!rollEngineForm) {
    rollEngineForm = new RollEngineDialogSheet({data});
  } else if (rollEngineForm.options.data !== data) {
    // Replace the data of the roll that's still open
    const openData = rollEngineForm.options.data;
    for (const key of Object.keys(openData)) delete openData[key];
    Object.assign(openData, data);
  }

  // Render sheet
  rollEngineForm.render(true);
  try {
    rollEngineForm.bringToFront();
  } catch {
    // Do nothing.
  }
}