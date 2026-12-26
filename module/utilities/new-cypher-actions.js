import {rollEngineMain} from "./roll-engine/roll-engine-main.js";
import {armorSteps, defenseSkillLevel, RALLY_COSTS, recoveryFormula, woundsAfterRest} from "./rules-edition.js";
import {applyPoolDamage, applyWound, getWounds} from "./wound-utilities.js";

const RECOVERY_LABELS = {
  oneAction: "CYPHERSYSTEM.RecoveryOneAction",
  tenMinutes: "CYPHERSYSTEM.RecoveryTenMinutes",
  oneHour: "CYPHERSYSTEM.RecoveryOneHour",
  tenHours: "CYPHERSYSTEM.RecoveryTenHours"
};

function isTeen(actor) {
  return actor.system.basic.unmaskedForm == "Teen";
}

// Roll to block (Might) or dodge (Speed)
export function defenseRoll(actor, defense) {
  const teen = isTeen(actor);
  return rollEngineMain({
    actorUuid: actor.uuid,
    teen: teen,
    defense: defense,
    title: game.i18n.localize((defense == "block") ? "CYPHERSYSTEM.Block" : "CYPHERSYSTEM.Dodge"),
    pool: (defense == "block") ? "Might" : "Speed",
    skillLevel: defenseSkillLevel(actor, defense, teen),
    easedOrHindered: "eased",
    difficultyModifier: (defense == "block") ? armorSteps(actor, teen).steps : 0
  });
}

// Spend Might points to remove a wound. Might Edge doesn't apply.
export async function rally(actor, severity) {
  const teen = isTeen(actor);
  const wounds = getWounds(actor, teen);
  const pools = (teen) ? actor.system.teen.pools : actor.system.pools;
  const path = (teen) ? "system.teen" : "system";
  const cost = RALLY_COSTS[severity];

  if (wounds[severity].value < 1) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoWoundToRemove"));
  if (pools.might.value < cost) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NotEnoughMight"));

  await actor.update({
    [`${path}.pools.might.value`]: pools.might.value - cost,
    [`${path}.combat.wounds.${severity}.value`]: wounds[severity].value - 1
  });
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({actor: actor}),
    content: game.i18n.format("CYPHERSYSTEM.RalliedFromWound", {
      name: foundry.utils.escapeHTML(actor.name),
      wound: game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize()),
      cost: cost
    })
  });
}

// Take a wound. If there are no boxes of this severity left, it becomes a more severe wound.
export async function takeWound(actor, severity) {
  const wound = await applyWound(actor, severity, isTeen(actor));
  if (wound.dead) return ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.WoundDead", {name: actor.name}));
  if (wound.escalated) {
    return ui.notifications.info(game.i18n.format("CYPHERSYSTEM.WoundOverflow", {
      wound: game.i18n.localize("CYPHERSYSTEM.Wound" + wound.target.capitalize())
    }));
  }
}

// Ask for damage to a Pool. Damage in excess of the Pool turns into a wound.
export async function poolDamageDialog(actor) {
  const localize = (key) => game.i18n.localize(key);
  const options = ["Might", "Speed", "Intellect"]
    .map(pool => `<option value="${pool}">${localize("CYPHERSYSTEM." + pool)}</option>`)
    .join("");
  const content = `
    <div class="form-group"><label>${localize("CYPHERSYSTEM.Pool")}</label><select name="pool">${options}</select></div>
    <div class="form-group"><label>${localize("CYPHERSYSTEM.Damage")}</label><input type="number" name="damage" min="1" step="1" autofocus></div>
    <p class="hint">${localize("CYPHERSYSTEM.PoolDamageHint")}</p>`;

  const choice = await foundry.applications.api.DialogV2.prompt({
    window: {title: localize("CYPHERSYSTEM.PoolDamage")},
    content: content,
    rejectClose: false,
    ok: {
      label: localize("CYPHERSYSTEM.Apply"),
      callback: (event, button) => ({
        pool: button.form.elements.pool.value,
        damage: parseInt(button.form.elements.damage.value) || 0
      })
    }
  });
  if (!choice || choice.damage <= 0) return;

  const wound = await applyPoolDamage(actor, choice.pool, choice.damage, isTeen(actor));
  if (!wound) return;
  if (wound.dead) return ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.WoundDead", {name: actor.name}));
  return ui.notifications.info(game.i18n.format("CYPHERSYSTEM.PoolDamageWound", {
    wound: localize("CYPHERSYSTEM.Wound" + wound.target.capitalize())
  }));
}

// List the unused recoveries as {type, field}, with only one entry per type
export function availableRecoveries(actor) {
  const used = actor.system.combat.recoveries;
  const settings = actor.system.settings.combat;
  const fields = {
    oneAction: ["oneAction", "oneAction2", "oneAction3", "oneAction4", "oneAction5", "oneAction6", "oneAction7"].slice(0, settings.numberOneActionRecoveries),
    tenMinutes: ["tenMinutes", "tenMinutes2"].slice(0, settings.numberTenMinuteRecoveries),
    oneHour: ["oneHour"],
    tenHours: ["tenHours"]
  };
  const available = [];
  for (const type of Object.keys(fields)) {
    const field = fields[type].find(name => !used[name]);
    if (field) available.push({type, field});
  }
  return available;
}

// Recoveries can be used in any order, so let the player choose
export async function recoveryDialog(actor) {
  const recoveries = availableRecoveries(actor);
  if (recoveries.length == 0) {
    return ui.notifications.warn(game.i18n.format("CYPHERSYSTEM.NoRecoveriesLeft", {name: actor.name}));
  }

  const localize = (key) => game.i18n.localize(key);
  let options = "";
  for (const recovery of recoveries) {
    options += `<option value="${recovery.type}">${localize(RECOVERY_LABELS[recovery.type])}</option>`;
    if (recovery.type == "oneAction") {
      options += `<option value="lastAction">${localize("CYPHERSYSTEM.RecoveryLastAction")}</option>`;
    }
  }
  const content = `
    <div class="form-group"><label>${localize("CYPHERSYSTEM.Recovery")}</label><select name="recovery">${options}</select></div>
    <div class="form-group"><label>${localize("CYPHERSYSTEM.PreferMinorWounds")}</label><input type="checkbox" name="preferMinor"></div>
    <p class="hint">${localize("CYPHERSYSTEM.PreferMinorWoundsHint")}</p>`;

  const choice = await foundry.applications.api.DialogV2.prompt({
    window: {title: localize("CYPHERSYSTEM.RecoveryRoll")},
    content: content,
    rejectClose: false,
    ok: {
      label: localize("CYPHERSYSTEM.Roll"),
      callback: (event, button) => ({
        recovery: button.form.elements.recovery.value,
        preferMinor: button.form.elements.preferMinor.checked
      })
    }
  });
  if (!choice) return;
  return takeRecovery(actor, choice.recovery, choice.preferMinor);
}

export async function takeRecovery(actor, choice, preferMinor) {
  const lastAction = (choice == "lastAction");
  const type = (lastAction) ? "oneAction" : choice;
  const recovery = availableRecoveries(actor).find(entry => entry.type == type);
  if (!recovery) return;

  // Mark recovery as used and remove wounds
  const teen = isTeen(actor);
  const path = (teen) ? "system.teen.combat.wounds" : "system.combat.wounds";
  const wounds = getWounds(actor, teen);
  const newWounds = woundsAfterRest(wounds, type, preferMinor);
  const updates = {[`system.combat.recoveries.${recovery.field}`]: true};
  for (const severity of Object.keys(newWounds)) {
    updates[`${path}.${severity}.value`] = newWounds[severity];
  }
  const removed = Object.keys(newWounds)
    .filter(severity => newWounds[severity] < wounds[severity].value)
    .map(severity => (wounds[severity].value - newWounds[severity]) + " " + game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize()));
  const majorWoundLeft = (type == "tenHours" && newWounds.major > 0);
  await actor.update(updates);

  // Roll
  const dice = recoveryFormula(actor, (lastAction) ? 2 : 0);
  const roll = await new Roll(dice).evaluate();
  let flavor = game.i18n.format("CYPHERSYSTEM.UseARecoveryRoll", {
    name: foundry.utils.escapeHTML(actor.name),
    recoveryUsed: game.i18n.localize((lastAction) ? "CYPHERSYSTEM.RecoveryLastAction" : RECOVERY_LABELS[type])
  });
  if (removed.length > 0) {
    flavor += "<br>" + game.i18n.format("CYPHERSYSTEM.WoundsRemoved", {wounds: removed.join(", ")});
  }
  if (majorWoundLeft) flavor += "<br>" + game.i18n.localize("CYPHERSYSTEM.MajorWoundRestHint");
  flavor += `<div style="text-align: right"><a class="reroll-recovery" data-dice="${dice}" data-user="${game.user.id}" data-actor-uuid="${actor.uuid}"><i class="fa-item fas fa-dice-d20"></i></a></div>`;

  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({actor: actor}),
    flavor: flavor,
    flags: {"itemID": "recovery-roll"}
  });
}
