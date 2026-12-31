// Tests of the rules. Run with run.sh.
import assert from "node:assert/strict";
const R = process.argv[2];
const settings = {
  damageRules: "c2",
  FirstLOECosts2Points: false,
  ruleBreakingRolls: false,
  effectiveDifficulty: 2,
  rollDifficulty: -1,
  ultimateDamage: false,
  itemMacrosUseAllInOne: true,
  useGlobalGMIRange: false,
  showRollDetails: false,
};
const msgs = [],
  warns = [];
let actor,
  d20 = 10,
  rolled = [],
  promptAnswer,
  lastDialog;
const get = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const set = (o, p, v) => {
  const k = p.split("."),
    l = k.pop();
  get(o, k.join("."))[l] = v;
};
class App {
  constructor(o = {}) {
    this.options = Object.freeze(o);
  }
  async _prepareContext() {
    return {};
  }
  render() {
    this.renders = (this.renders || 0) + 1;
  }
  close() {}
  static DEFAULT_OPTIONS = {};
}
String.prototype.capitalize = function () {
  return this[0].toUpperCase() + this.slice(1);
};
const strs = JSON.parse((await import("node:fs")).readFileSync(R + "/lang/en.json", "utf8"));
const loc = k => strs[k] ?? k;
globalThis.foundry = {
  applications: {
    instances: new Map(),
    api: {
      ApplicationV2: App,
      HandlebarsApplicationMixin: C => C,
      DialogV2: {
        prompt: async () => promptAnswer,
        wait: async o => {
          lastDialog = o;
          return promptAnswer;
        },
      },
    },
    ux: {
      FormDataExtended: class {
        constructor(f) {
          this.object = f;
        }
      },
      TextEditor: {implementation: {enrichHTML: async x => x}},
    },
    sheets: {ActorSheetV2: App, ItemSheetV2: App},
    apps: {},
    hud: {},
  },
  documents: {},
  canvas: {},
  data: {fields: {}},
  utils: {escapeHTML: x => x, mergeObject: Object.assign, getProperty: get},
};
globalThis.game = {
  socket: {emit() {}},
  settings: {get: (_, k) => settings[k] ?? 0},
  i18n: {localize: loc, format: (k, d = {}) => loc(k).replace(/\{(\w+)\}/g, (_, x) => d[x])},
  user: {id: "u", isGM: false},
  keyboard: {isModifierActive: () => false},
  messages: new Map(),
  actors: [],
};
globalThis.ui = {notifications: {warn: m => warns.push(m), info: m => warns.push(m)}};
globalThis.ChatMessage = {
  getSpeaker: () => ({}),
  create: m => {
    msgs.push(m);
    return m;
  },
};
globalThis.Hooks = {on() {}, once() {}, call() {}, callAll() {}};
globalThis.Roll = class {
  constructor(f) {
    this.f = f;
    rolled.push(f);
  }
  async evaluate() {
    this.total = d20;
    this.dice = [{results: [{result: d20}]}];
    return this;
  }
  toMessage(m) {
    msgs.push(m);
    return m;
  }
  async render() {
    return "";
  }
  toJSON() {
    return {};
  }
};
globalThis.fromUuidSync = () => actor;
globalThis.CONFIG = {sounds: {}};
globalThis.CONST = {DOCUMENT_OWNERSHIP_LEVELS: {}};
globalThis.Actor = globalThis.Item = globalThis.TokenDocument = class {};
globalThis.canvas = {};
const w = () => ({
  minor: {value: 0, max: 3, extra: 0},
  moderate: {value: 0, max: 3, extra: 0},
  major: {value: 0, max: 3, extra: 0},
});
const mk = () => {
  const p = () => ({
    might: {value: 12, max: 12, edge: 1},
    speed: {value: 12, max: 12, edge: 0},
    intellect: {value: 12, max: 12, edge: 0},
  });
  const a = {
    uuid: "A",
    id: "A",
    name: "Ana",
    type: "pc",
    isOwner: true,
    flags: {cyphersystem: {multiRoll: {modifiers: {might: {}, speed: {}, intellect: {}}}}},
    items: [],
    getFlag: () => undefined,
    system: {
      basic: {unmaskedForm: "Mask", tier: 2, effort: 2, xp: 1, gmiRange: 1},
      pools: p(),
      settings: {
        general: {rollTwoD20: false},
        combat: {
          stress: {active: false},
          numberOneActionRecoveries: 1,
          numberTenMinuteRecoveries: 1,
          freelyUse: {heavyArmor: true},
        },
      },
      combat: {
        wounds: w(),
        stress: {levels: 0},
        damageTrack: {state: "Hale", applyImpaired: true, applyDebilitated: true},
        armor: {costTotal: 2},
        recoveries: {
          roll: "1d6+9",
          bonus: 0,
          oneAction: false,
          tenMinutes: false,
          oneHour: false,
          tenHours: false,
        },
      },
      teen: {
        pools: p(),
        settings: {general: {rollTwoD20: false}},
        combat: {
          wounds: w(),
          damageTrack: {state: "Hale", applyImpaired: true, applyDebilitated: true},
          armor: {speedCostTotal: 1},
        },
      },
    },
  };
  a.items.get = () => undefined;
  a.update = async u => {
    for (const k in u) set(a, k, u[k]);
  };
  return a;
};
const armor = type => ({
  type: "armor",
  system: {active: true, archived: false, basic: {type}, settings: {general: {unmaskedForm: "Mask"}}},
});
const skill = (rating, defense) => ({
  type: "skill",
  system: {archived: false, basic: {rating}, settings: {general: {unmaskedForm: "Mask", defense}}},
});
let ok = 0,
  fail = 0;
const T = async (n, f) => {
  actor = mk();
  msgs.length = warns.length = rolled.length = 0;
  d20 = 10;
  settings.damageRules = "c2";
  foundry.applications.instances.clear();
  try {
    await f();
    ok++;
  } catch (e) {
    fail++;
    console.log("FAIL", n, "\n ", String(e.stack).split("\n").slice(0, 6).join("\n  "));
  }
};
const E = await import(R + "/module/utilities/rules-edition.js"),
  N = await import(R + "/module/utilities/new-cypher-actions.js"),
  W = await import(R + "/module/utilities/wound-utilities.js"),
  {rollEngineComputation: C} = await import(R + "/module/utilities/roll-engine/roll-engine-computation.js"),
  {RollEngineDialogSheet: D} = await import(R + "/module/forms/roll-engine-dialog-sheet.js");
// Everything that a message shows, instead of its layout
foundry.applications.handlebars = {
  renderTemplate: async (path, {data, dataString, ...context}) => JSON.stringify(context) + (context.extraButtons ?? ""),
};
const base = o => ({
  actorUuid: "A",
  teen: false,
  pool: "Speed",
  skillLevel: 0,
  assets: 0,
  effortToEase: 0,
  effortOtherUses: 0,
  effortDamage: 0,
  damage: 0,
  damagePerLOE: 3,
  freeEffort: 0,
  difficultyModifier: 0,
  easedOrHindered: "eased",
  bonus: 0,
  poolPointCost: 0,
  baseDifficulty: 4,
  advantage: 0,
  skipDialog: true,
  gmiRange: 1,
  title: "t",
  macroUuid: "",
  ...o,
});
await T("severity table", () => {
  assert.deepEqual([1, 4, 5, 8, 9].map(W.damageToSeverity), ["minor", "minor", "moderate", "moderate", "major"]);
});
await T("escalation, hindrance, death", async () => {
  for (let i = 0; i < 3; i++) await W.applyWound(actor, "moderate");
  assert.equal(E.woundHindrance(actor), 1);
  let r = await W.applyWound(actor, "moderate");
  assert.equal(r.target, "major");
  assert.equal(E.woundHindrance(actor), 2);
  await W.applyWound(actor, "major");
  r = await W.applyWound(actor, "major");
  assert.ok(r.dead);
});
await T("pool overflow", async () => {
  actor.system.pools.intellect.value = 3;
  await W.applyPoolDamage(actor, "Intellect", 6);
  assert.equal(actor.system.pools.intellect.value, 0);
  assert.equal(actor.system.combat.wounds.minor.value, 1);
});
await T("dodge: armor hinders, no effort surcharge", async () => {
  actor.items.push(armor("medium armor"));
  const d = base({defense: "dodge", effortToEase: 1});
  await C(d);
  assert.equal(d.armorHindered, 2);
  assert.equal(d.costTotal, 3);
  assert.equal(d.finalDifficulty, 5);
  assert.equal(msgs.length, 1);
});
await T("speed task free/not free", async () => {
  actor.items.push(armor("heavy armor"));
  let d = base({});
  await C(d);
  assert.equal(d.armorHindered, 0);
  actor.system.settings.combat.freelyUse.heavyArmor = false;
  d = base({});
  await C(d);
  assert.equal(d.armorHindered, 3);
});
await T("classic unchanged", async () => {
  settings.damageRules = "classic";
  actor.items.push(armor("heavy armor"));
  actor.system.settings.combat.freelyUse.heavyArmor = false;
  actor.system.combat.wounds.major.value = 2;
  let d = base({effortToEase: 1});
  await C(d);
  assert.equal(d.costTotal, 5);
  assert.equal(d.woundHindered + d.armorHindered, 0);
  actor.system.combat.damageTrack.state = "Impaired";
  d = base({effortToEase: 1});
  await C(d);
  assert.equal(d.costTotal, 6);
  assert.equal(E.recoveryFormula(actor), "1d6+9");
});
await T("stale Impaired ignored in new", async () => {
  actor.system.combat.damageTrack.state = "Impaired";
  const d = base({effortToEase: 1});
  await C(d);
  assert.equal(d.costTotal, 3);
});
await T("teen roll does not crash", async () => {
  actor.system.basic.unmaskedForm = "Teen";
  for (const m of ["c2", "classic"]) {
    settings.damageRules = m;
    const d = base({teen: true});
    await C(d);
  }
});
await T("block opens dialog with armor+skill", async () => {
  actor.items.push(armor("light armor"), skill("Expert", "block"), skill("Trained", "dodge"));
  let made;
  const r = D.prototype.render;
  D.prototype.render = function () {
    made = this;
  };
  await N.defenseRoll(actor, "block");
  D.prototype.render = r;
  const d = made.options.data;
  assert.equal(d.pool, "Might");
  assert.equal(d.skillLevel, 3);
  assert.equal(d.difficultyModifier, 0);
  assert.deepEqual(d.itemModifiers.map((m) => m.steps), [1]);
  const c = await made._prepareContext();
  assert.match(c.summaryTaskModified, /4/);
  assert.equal(c.armorHindered, 0);
});
await T("dialog submit: strings to numbers, preview matches roll", async () => {
  actor.items.push(armor("light armor"));
  actor.system.combat.wounds.major.value = 1;
  const app = new D({data: base({defense: "dodge", skipDialog: false})});
  const form = {
    baseDifficulty: "5",
    pool: "Speed",
    skillLevel: "1",
    assets: "2",
    effortToEase: "1",
    effortOtherUses: "0",
    damage: null,
    effortDamage: "0",
    damagePerLOE: 3,
    freeEffort: "0",
    easedOrHindered: "eased",
    difficultyModifier: null,
    bonus: null,
    poolPointCost: 0,
  };
  D.DEFAULT_OPTIONS.form.handler.call(app, {}, {}, {object: form});
  assert.equal(app.renders, 1);
  const c = await app._prepareContext();
  assert.match(c.summaryFinalDifficulty, /: 3 \(9\)/);
  assert.equal(c.summaryTotalCost, 3);
  app.form = form;
  await D.DEFAULT_OPTIONS.actions.roll.call(app, {altKey: false}, null).catch(e => {
    if (!/unset|modifiers/.test(e.message)) throw e;
  });
  assert.equal(app.options.data.finalDifficulty, 3);
});
await T("cancel does not crash", async () => {
  actor.system.basic.unmaskedForm = "Teen";
  const app = new D({data: base({})});
  await D.DEFAULT_OPTIONS.actions.cancel.call(app, {altKey: false}, null);
});
await T("rally ignores edge", async () => {
  actor.system.combat.wounds.moderate.value = 1;
  await N.rally(actor, "moderate");
  assert.equal(actor.system.pools.might.value, 7);
  assert.equal(actor.system.combat.wounds.moderate.value, 0);
  await N.rally(actor, "minor");
  assert.equal(warns.length, 1);
  actor.system.combat.wounds.minor.value = 1;
  actor.system.pools.might.value = 1;
  await N.rally(actor, "minor");
  assert.equal(actor.system.combat.wounds.minor.value, 1);
});
await T("recoveries", async () => {
  const x = actor.system.combat;
  x.wounds.minor.value = 2;
  x.wounds.moderate.value = 3;
  x.wounds.major.value = 1;
  x.recoveries.bonus = 2;
  await N.takeRecovery(actor, "lastAction", false);
  assert.equal(rolled[0], "1d6+6");
  assert.equal(x.wounds.minor.value, 2);
  assert.ok(x.recoveries.oneAction);
  assert.ok(!N.availableRecoveries(actor).some(r => r.type == "oneAction"));
  await N.takeRecovery(actor, "oneHour", false);
  assert.deepEqual([x.wounds.minor.value, x.wounds.moderate.value], [2, 2]);
  await N.takeRecovery(actor, "tenHours", true);
  assert.deepEqual([x.wounds.minor.value, x.wounds.moderate.value, x.wounds.major.value], [0, 1, 1]);
  assert.match(msgs.at(-1).flavor, /difficulty 6/);
  // A new day starts
  assert.equal(x.recoveries.tenHours, false);
  assert.equal(N.availableRecoveries(actor).length, 4);
});
// The Classic UI has a simple dialog. The window of the New UI is in ui/test_windows.py.
await T("pool damage dialog", async () => {
  settings.damageRules = "classic";
  promptAnswer = {pool: "Speed", damage: 5};
  await N.poolDamageDialog(actor);
  assert.equal(actor.system.pools.speed.value, 7);
  assert.equal(warns.length, 0);
  promptAnswer = {pool: "Speed", damage: 12};
  await N.poolDamageDialog(actor);
  assert.equal(actor.system.pools.speed.value, 0);
  assert.equal(actor.system.combat.wounds.moderate.value, 1);
  assert.match(warns[0], /Moderate/);
  promptAnswer = null;
  await N.poolDamageDialog(actor);
  settings.damageRules = "c2";
});
await T("take wound overflow chain", async () => {
  const x = actor.system.combat.wounds;
  const v = () => [x.minor.value, x.moderate.value, x.major.value];
  for (let i = 0; i < 3; i++) await N.takeWound(actor, "minor");
  assert.deepEqual(v(), [3, 0, 0]);
  assert.equal(warns.length, 0);
  await N.takeWound(actor, "minor");
  assert.deepEqual(v(), [3, 1, 0]);
  assert.match(warns[0], /Moderate/);
  for (let i = 0; i < 3; i++) await N.takeWound(actor, "minor");
  assert.deepEqual(v(), [3, 3, 1]);
  assert.match(warns.at(-1), /Major/);
  await N.takeWound(actor, "major");
  await N.takeWound(actor, "moderate");
  assert.deepEqual(v(), [3, 3, 3]);
  assert.match(warns.at(-1), /dead/);
  await N.takeWound(actor, "major");
  assert.deepEqual(v(), [3, 3, 3]);
});
const shield = () => {
  const i = {...armor("shield"), id: "S", name: "Buckler"};
  i.system.shield = {minor: {value: 0, max: 3}, moderate: {value: 0, max: 2}, major: {value: 0, max: 1}};
  i.update = async u => {
    for (const k in u) set(i, k, u[k]);
  };
  return i;
};
await T("shield absorbs, overflows, breaks; gives no armor steps", async () => {
  const s = shield();
  actor.items.push(s);
  assert.equal(E.armorSteps(actor).steps, 0);
  const v = () => [s.system.shield.minor.value, s.system.shield.moderate.value, s.system.shield.major.value];
  await N.resolveBlock(actor, "moderate", "shield");
  await N.resolveBlock(actor, "moderate", "shield");
  assert.deepEqual(v(), [0, 2, 0]);
  await N.resolveBlock(actor, "moderate", "shield");
  assert.deepEqual(v(), [0, 2, 1]);
  assert.match(msgs.at(-1).content, /breaks/);
  assert.equal(actor.system.combat.wounds.moderate.value, 0);
  assert.equal(E.usableShield(actor, false), undefined);
});
await T("block reduces wound", async () => {
  const x = actor.system.combat.wounds;
  await N.resolveBlock(actor, "major", "self");
  assert.deepEqual([x.moderate.value, x.major.value], [1, 0]);
  await N.resolveBlock(actor, "minor", "self");
  assert.equal(x.minor.value, 0);
});
await T("block button hidden only on known failure", async () => {
  for (const [bd, roll, want] of [
    [-1, 2, true],
    [4, 19, true],
    [4, 5, false],
  ]) {
    d20 = roll;
    msgs.length = 0;
    await C(base({pool: "Might", defense: "block", baseDifficulty: bd}));
    assert.equal(/blocked-wound/.test(msgs[0].flavor), want, bd + " " + roll);
  }
  msgs.length = 0;
  await C(base({defense: "dodge"}));
  assert.ok(!/blocked-wound/.test(msgs[0].flavor));
});
await T("treatment", async () => {
  actor.system.combat.wounds.minor.value = 1;
  await N.treatWound(actor, actor, "minor");
  assert.equal(actor.system.combat.wounds.minor.value, 0);
  await N.treatWound(actor, actor, "moderate");
  assert.equal(warns.length, 1);
  actor.system.combat.wounds.moderate.value = 1;
  actor.items.push(skill("Trained", "treatment"));
  settings.itemMacrosUseAllInOne = false;
  for (const [roll, want] of [
    [5, false],
    [6, true],
  ]) {
    d20 = roll;
    msgs.length = 0;
    await N.treatWound(actor, actor, "moderate");
    await new Promise(r => setTimeout(r, 20));
    assert.equal(msgs[0].flags.data.finalDifficulty, 2);
    assert.equal(/remove-treated-wound/.test(msgs[0].flavor), want);
  }
  settings.itemMacrosUseAllInOne = true;
  await N.removeTreatedWound(actor, "moderate");
  assert.equal(actor.system.combat.wounds.moderate.value, 0);
  actor.isOwner = false;
  msgs.length = 0;
  await N.treatWound(actor, actor, "minor");
  assert.match(msgs[0].content, /remove-treated-wound/);
});
await T("initiative skill", () => {
  assert.equal(E.markedSkillLevel(actor, "initiative", false), 0);
  const quick = skill("Trained", "dodge");
  quick.system.settings.general.initiative = true;
  actor.items.push(skill("Expert", "dodge"), quick);
  assert.equal(E.markedSkillLevel(actor, "initiative", false), 1);
  assert.equal(E.markedSkillLevel(actor, "dodge", false), 3);
});
const attack = (type, steps = 0, modifier = "eased", action = "") => ({
  type: "attack",
  actor,
  system: {basic: {type, steps, modifier}, settings: {general: {action}}},
});
await T("attacks with weapons that can't be freely used are hindered", () => {
  assert.equal(E.attackSteps(attack("light weapon", 1)), 1);
  assert.equal(E.attackSteps(attack("heavy weapon")), -1);
  assert.equal(E.attackSteps(attack("heavy weapon", 1)), 0);
  assert.equal(E.attackSteps(attack("special ability", 2, "hindered")), -2);
  actor.system.settings.combat.freelyUse.heavyWeapon = true;
  assert.equal(E.attackSteps(attack("heavy weapon")), 0);
  assert.equal(E.attackSteps(attack("medium weapon")), -1);
  settings.damageRules = "classic";
  assert.equal(E.attackSteps(attack("medium weapon")), 0);
});
await T("weapon defaults keep changed values", () => {
  const light = {type: "light weapon", damage: 2, steps: 1, modifier: "eased"};
  assert.deepEqual(E.weaponDefaults(light, "heavy weapon"), {damage: 6, steps: 0, modifier: "eased"});
  assert.deepEqual(E.weaponDefaults({...light, damage: 5}, "heavy weapon"), {steps: 0, modifier: "eased"});
  assert.deepEqual(E.weaponDefaults({...light, steps: 2}, "heavy weapon"), {damage: 6});
  assert.deepEqual(E.weaponDefaults(light, "special ability"), {});
});
await T("first and last actions", () => {
  assert.equal(E.actionTiming(attack("light weapon")), "first");
  assert.equal(E.actionTiming(attack("medium weapon")), "");
  assert.equal(E.actionTiming(attack("heavy weapon")), "last");
  assert.equal(E.actionTiming(attack("heavy weapon", 0, "eased", "action")), "");
  settings.damageRules = "classic";
  assert.equal(E.actionTiming(attack("heavy weapon")), "");
});
const Rounds = await import(`${process.argv[2]}/module/utilities/round-actions.js`);
const fight = (...names) => {
  // The names are in initiative order
  const combat = {round: 1, turn: 0, started: true, settings: {skipDefeated: true}, _sortByInitiative: (a, b) => b.initiative - a.initiative};
  combat.turns = names.map((name, i) => ({name, initiative: 20 - i, parent: combat, flags: {}, isDefeated: false}));
  combat.choose = (name, action) => {
    const combatant = combat.turns.find(c => c.name == name);
    const plan = Rounds.planRoundAction(combat, combatant, action);
    if (!plan) return false;
    combatant.flags = {cyphersystem: {roundAction: plan.choice}};
    combat.sort();
    combat.turn = plan.turn;
    return true;
  };
  combat.sort = () => combat.turns.sort((a, b) => Rounds.compareRoundActions(a, b) || b.initiative - a.initiative);
  combat.state = () => combat.turns.map((c, i) => (i == combat.turn) ? `[${c.name}]` : c.name).join(" ");
  return combat;
};
const newCypher = () => {
  settings.damageRules = "c2";
  settings.roundActions = true;
};
await T("first actions at the start of the round", () => {
  newCypher();
  const combat = fight("A", "B", "C", "D");
  assert.ok(combat.choose("D", "first"));
  assert.equal(combat.state(), "[D] A B C");
  assert.ok(combat.choose("B", "first"));
  assert.equal(combat.state(), "[B] D A C");
  combat.turn = 1;
  // Joining later doesn't repeat the turn of B
  assert.ok(combat.choose("A", "first"));
  assert.equal(combat.state(), "B [D] A C");
  combat.turn = 3;
  assert.equal(combat.choose("B", "last"), false);
  assert.equal(combat.choose("C", "first"), true);
});
await T("first actions are too late after a normal turn", () => {
  newCypher();
  const combat = fight("A", "B", "C");
  combat.turn = 1;
  assert.equal(combat.choose("B", "first"), false);
  assert.equal(combat.choose("C", "first"), false);
  combat.turns[0].isDefeated = true;
  assert.equal(combat.choose("C", "first"), true);
  assert.equal(combat.state(), "[C] A B");
});
await T("last actions at the end of the round", () => {
  newCypher();
  const combat = fight("A", "B", "C", "D");
  combat.turn = 1;
  assert.ok(combat.choose("B", "last"));
  assert.equal(combat.state(), "A [C] D B");
  assert.ok(combat.choose("B", ""));
  assert.equal(combat.state(), "A [B] C D");
  assert.ok(combat.choose("B", "last"));
  assert.ok(combat.choose("D", "last"));
  assert.equal(combat.state(), "A [C] B D");
  combat.turn = 2;
  // The regular turn of B is over
  assert.equal(combat.choose("B", ""), false);
  combat.round = 2;
  combat.sort();
  assert.deepEqual(combat.turns.map(c => c.name), ["A", "B", "C", "D"]);
});
await T("last action of the last combatant", () => {
  newCypher();
  const combat = fight("A", "B");
  combat.turn = 1;
  assert.ok(combat.choose("B", "last"));
  assert.equal(combat.state(), "A [B]");
  assert.equal(combat.choose("A", "last"), false);
});
const A = await import(`${process.argv[2]}/module/utilities/add-ons.js`);
await T("wounds as a fraction for other modules", () => {
  const fraction = (minor, moderate, major) => A.woundFraction({
    minor: {value: minor, max: 3}, moderate: {value: moderate, max: 3}, major: {value: major, max: 3}
  });
  assert.equal(fraction(0, 0, 0), 1);
  assert.equal(fraction(0, 0, 3), 0);
  assert.ok(fraction(3, 0, 0) > fraction(0, 3, 0) && fraction(0, 3, 0) > fraction(0, 0, 2));
  assert.ok(fraction(3, 3, 0) > 0.5);
});
const V = await import(R + "/module/utilities/character-advancement.js");
await T("skills improve with the tier", () => {
  assert.equal(V.nextRating("Inability", 1), "Practiced");
  assert.equal(V.nextRating("Practiced", 1), "Trained");
  assert.equal(V.nextRating("Trained", 1), "");
  assert.equal(V.nextRating("Trained", 2), "Specialized");
  assert.equal(V.nextRating("Specialized", 6), "");
  assert.equal(V.nextRating("Specialized", 5, {canBeExpert: true}), "");
  assert.equal(V.nextRating("Specialized", 6, {canBeExpert: true}), "Expert");
  // Attacks and defenses
  assert.equal(V.nextRating("Practiced", 1, {isCombat: true}), "");
  assert.equal(V.nextRating("Practiced", 2, {isCombat: true}), "Trained");
  assert.equal(V.nextRating("Trained", 3, {isCombat: true}), "");
  assert.equal(V.nextRating("Trained", 4, {isCombat: true}), "Specialized");
  assert.equal(V.nextRating("Trained", 2, {isCombat: true, canSpecialize: true}), "Specialized");
});
await T("abilities of a flowchart", () => {
  const chart = [
    {uuid: "a", name: "Quarry", tier: 1, to: ["c"]},
    {uuid: "b", name: "Tracker", tier: 1, to: ["c", "d"]},
    {uuid: "c", name: "Drive", tier: 2, to: ["e"], note: "Requires Quarry"},
    {uuid: "d", name: "Trap", tier: 2, to: ["e"]},
    {uuid: "e", name: "Kill", tier: 3, to: []}
  ];
  const open = (own, tier, limits = []) => [...V.flowchartOptions(chart, tier, new Map(own.map(id => [id, 1])), new Map(limits))]
    .filter(([, {isOpen}]) => isOpen).map(([id]) => id).join("");
  assert.equal(open(["b"], 2), "ad");  // c needs Quarry
  assert.equal(open(["a"], 2), "bc");
  assert.equal(open(["a", "c"], 2), "b");
  assert.equal(open(["a", "c"], 3), "be");
  assert.equal(open(["a"], 2, [["a", 3]]), "abc");
  const reasons = (own, tier, id) => V.flowchartOptions(chart, tier, new Map(own.map(id => [id, 1])), new Map()).get(id).reasons;
  assert.deepEqual(reasons(["a"], 2, "e"), [{key: "Tier", tier: 3}, {key: "OneOf", names: ["Drive", "Trap"]}]);
  assert.deepEqual(reasons(["b"], 2, "c"), [{key: "Note", names: ["Requires Quarry"]}]);
  assert.deepEqual(reasons(["a"], 2, "d"), [{key: "From", names: ["Tracker"]}]);
});
await T("abilities that can be taken again", () => {
  assert.equal(V.abilityLimit("You can select this ability up to three times."), 3);
  assert.equal(V.abilityLimit("You can take this ability multiple times, each time gaining another follower."), Infinity);
  assert.equal(V.abilityLimit("You can’t use this ability more than once per round."), 1);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(V.resourcePoints), [1, 1, 2, 2, 3, 3]);
});
console.log("logic ok", ok, "fail", fail);
process.exitCode = fail ? 1 : 0;
