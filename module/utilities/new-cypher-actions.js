import {diceDetails, messageCard} from "./chat-cards.js";
import {rollEngineMain} from "./roll-engine/roll-engine-main.js";
import {armorSteps, isShieldBroken, markedSkillLevel, RALLY_COSTS, recoveryFormula, TREATMENT_DIFFICULTIES, usableShield, woundsAfterRest} from "./rules-edition.js";
import {applyPoolDamage, applyWound, determineWoundTarget, getWounds} from "./wound-utilities.js";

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
    ignoreAlt: true,
    title: game.i18n.localize((defense == "block") ? "CYPHERSYSTEM.Block" : "CYPHERSYSTEM.Dodge"),
    pool: (defense == "block") ? "Might" : "Speed",
    skillLevel: markedSkillLevel(actor, defense, teen),
    easedOrHindered: "eased",
    difficultyModifier: (defense == "block") ? armorSteps(actor, teen).steps : 0
  });
}

// Roll for initiative (Speed). The result is added to the combat tracker.
export function initiativeRoll(actor, options = {}) {
  const teen = isTeen(actor);
  return rollEngineMain({
    actorUuid: actor.uuid,
    teen: teen,
    initiativeRoll: true,
    title: game.i18n.localize("CYPHERSYSTEM.Initiative"),
    pool: "Speed",
    skillLevel: markedSkillLevel(actor, "initiative", teen),
    ...options
  });
}

// After a successful block, the character takes a less severe wound or their shield takes the whole wound
export async function blockedWoundDialog(actor) {
  const shield = usableShield(actor, isTeen(actor));
  const localize = (key) => game.i18n.localize(key);
  const callback = (event, button) => ({target: button.dataset.action, severity: button.form.elements.severity.value});
  const buttons = [{action: "self", label: localize("CYPHERSYSTEM.TakeReducedWound"), default: true, callback}];
  if (shield) buttons.push({action: "shield", label: localize("CYPHERSYSTEM.ShieldTakesWound"), callback});

  const choice = await foundry.applications.api.DialogV2.wait({
    window: {title: localize("CYPHERSYSTEM.BlockedAttack")},
    content: `<div class="form-group"><label>${localize("CYPHERSYSTEM.AttackSeverity")}</label><select name="severity">${severityOptions()}</select></div>`,
    rejectClose: false,
    buttons: buttons
  });
  if (!choice) return;
  if (choice.target == "shield") return shieldTakesWound(actor, shield, choice.severity);

  const reduced = {major: "moderate", moderate: "minor"}[choice.severity];
  if (!reduced) return ui.notifications.info(localize("CYPHERSYSTEM.WoundNegated"));
  return takeWound(actor, reduced);
}

function severityOptions(label = (severity, name) => name) {
  return ["minor", "moderate", "major"]
    .map(severity => `<option value="${severity}">${label(severity, game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize()))}</option>`)
    .join("");
}

export async function shieldTakesWound(actor, shield, severity) {
  const target = determineWoundTarget(shield.system.shield, severity);
  await shield.update({[`system.shield.${target}.value`]: shield.system.shield[target].value + 1});
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({actor: actor}),
    content: await messageCard({
      icon: "fas fa-shield",
      title: game.i18n.localize("CYPHERSYSTEM.BlockedAttack"),
      texts: [game.i18n.format((isShieldBroken(shield)) ? "CYPHERSYSTEM.ShieldBroke" : "CYPHERSYSTEM.ShieldTookWound", {
        shield: shield.name,
        wound: game.i18n.localize("CYPHERSYSTEM.Wound" + target.capitalize())
      })]
    })
  });
}

// Treat a wound of this character or another PC. The character treating the wound makes the roll.
export async function treatmentDialog(actor) {
  const localize = (key) => game.i18n.localize(key);
  const pace = game.settings.get("cyphersystem", "treatmentTime");
  const patients = [actor, ...game.actors.filter(other => other.type == "pc" && other.hasPlayerOwner && other.uuid != actor.uuid)];
  const patientOptions = patients
    .map(patient => `<option value="${patient.uuid}">${foundry.utils.escapeHTML(patient.name)}</option>`)
    .join("");
  const woundOptions = severityOptions((severity, name) => game.i18n.format("CYPHERSYSTEM.TreatmentOption", {
    wound: name,
    difficulty: TREATMENT_DIFFICULTIES[severity],
    time: localize(`CYPHERSYSTEM.TreatmentTime.${pace}.${severity}`)
  }));

  const allInOne = game.settings.get("cyphersystem", "itemMacrosUseAllInOne");
  const callback = (event, button) => ({
    patient: button.form.elements.patient.value,
    severity: button.form.elements.severity.value,
    skipDialog: button.dataset.action == "quick"
  });

  const choice = await foundry.applications.api.DialogV2.wait({
    window: {title: localize("CYPHERSYSTEM.Treatment")},
    position: {width: 480},
    content: `
      <div class="form-group"><label>${localize("CYPHERSYSTEM.Patient")}</label><select name="patient">${patientOptions}</select></div>
      <div class="form-group"><label>${localize("CYPHERSYSTEM.Wound")}</label><select name="severity">${woundOptions}</select></div>`,
    rejectClose: false,
    buttons: [
      {action: "quick", label: localize("CYPHERSYSTEM.Treat"), default: !allInOne, callback},
      {action: "allInOne", label: localize("CYPHERSYSTEM.AllInOneRoll"), default: allInOne, callback}
    ]
  });
  if (!choice) return;
  return treatWound(actor, patients.find(patient => patient.uuid == choice.patient), choice.severity, choice.skipDialog);
}

export async function treatWound(actor, patient, severity, skipDialog = !game.settings.get("cyphersystem", "itemMacrosUseAllInOne")) {
  // Without ownership, the wounds of the other character might not be visible, so only check when removing the wound
  if (patient.isOwner && getWounds(patient, isTeen(patient))[severity].value < 1) {
    return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoWoundToRemove"));
  }

  const treatment = {patientUuid: patient.uuid, severity: severity};
  const difficulty = TREATMENT_DIFFICULTIES[severity];

  // Routine tasks don't need a roll
  if (difficulty == 0) {
    if (patient.isOwner) return removeTreatedWound(patient, severity);
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({actor: actor}),
      content: await messageCard({icon: "fas fa-kit-medical", title: game.i18n.localize("CYPHERSYSTEM.Treatment"), extraButtons: treatmentButton(treatment)})
    });
  }

  const teen = isTeen(actor);
  return rollEngineMain({
    actorUuid: actor.uuid,
    teen: teen,
    ignoreAlt: true,
    title: game.i18n.localize("CYPHERSYSTEM.Treatment"),
    pool: "Intellect",
    baseDifficulty: difficulty,
    skillLevel: markedSkillLevel(actor, "treatment", teen),
    treatment: treatment,
    skipDialog: skipDialog
  });
}

// Chat button to remove the wound after a successful treatment
export function treatmentButton(treatment) {
  const patient = fromUuidSync(treatment.patientUuid);
  const label = game.i18n.format("CYPHERSYSTEM.RemoveTreatedWound", {
    name: foundry.utils.escapeHTML(patient?.name ?? ""),
    wound: game.i18n.localize("CYPHERSYSTEM.Wound" + treatment.severity.capitalize())
  });
  return `<div class="chat-card-buttons"><a class="remove-treated-wound" data-actor-uuid="${treatment.patientUuid}" data-severity="${treatment.severity}"><i class="fa-item fas fa-kit-medical"></i> ${label}</a></div>`;
}

export async function removeTreatedWound(patient, severity) {
  const teen = isTeen(patient);
  const value = getWounds(patient, teen)[severity].value;
  if (value < 1) return ui.notifications.warn(game.i18n.localize("CYPHERSYSTEM.NoWoundToRemove"));
  await patient.update({[`${(teen) ? "system.teen" : "system"}.combat.wounds.${severity}.value`]: value - 1});
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({actor: patient}),
    content: await messageCard({
      icon: "fas fa-kit-medical",
      title: game.i18n.localize("CYPHERSYSTEM.Treatment"),
      texts: [game.i18n.format("CYPHERSYSTEM.WoundTreated", {
        name: patient.name,
        wound: game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize())
      })]
    })
  });
}

// Chat button to resolve a blocked attack
export function blockedWoundButton(actor) {
  return `<div class="chat-card-buttons"><a class="blocked-wound" data-actor-uuid="${actor.uuid}"><i class="fa-item fas fa-shield"></i> ${game.i18n.localize("CYPHERSYSTEM.ResolveBlock")}</a></div>`;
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
    content: await messageCard({
      icon: "fas fa-hand-fist",
      title: game.i18n.localize("CYPHERSYSTEM.RallyTitle"),
      texts: [game.i18n.format("CYPHERSYSTEM.RalliedFromWound", {
        name: actor.name,
        wound: game.i18n.localize("CYPHERSYSTEM.Wound" + severity.capitalize()),
        cost: cost
      })]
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
  if (type == "tenHours") {
    // A new day starts, and all recoveries are available again
    for (const [name, value] of Object.entries(actor.system.combat.recoveries)) {
      if (typeof value == "boolean") updates[`system.combat.recoveries.${name}`] = false;
    }
  }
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
  const texts = [];
  if (removed.length > 0) texts.push(game.i18n.format("CYPHERSYSTEM.WoundsRemoved", {wounds: removed.join(", ")}));
  if (type == "tenHours") texts.push(game.i18n.localize("CYPHERSYSTEM.RecoveriesAvailableAgain"));
  if (majorWoundLeft) texts.push(game.i18n.localize("CYPHERSYSTEM.MajorWoundRestHint"));
  const recoveryUsed = game.i18n.localize((lastAction) ? "CYPHERSYSTEM.RecoveryLastAction" : RECOVERY_LABELS[type]);

  return roll.toMessage({
    speaker: ChatMessage.getSpeaker({actor: actor}),
    flavor: await recoveryCard(actor, roll, dice, recoveryUsed, texts),
    flags: {"itemID": "recovery-roll"}
  });
}

export function recoveryCard(actor, roll, dice, recoveryUsed, texts = []) {
  return messageCard({
    icon: "fas fa-heart",
    title: game.i18n.localize("CYPHERSYSTEM.Recovery"),
    note: recoveryUsed.capitalize(),
    numbers: [{label: "CYPHERSYSTEM.RecoversPoints", value: roll.total, class: "main"}],
    texts: texts,
    details: diceDetails(roll, dice),
    reroll: "reroll-recovery",
    dice: dice,
    actorUuid: actor.uuid
  });
}
