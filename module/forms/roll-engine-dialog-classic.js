/**
 * Additional data for the All-in-One Roll window of the Classic UI
 */

export function classicRollContext(context) {
  const cost = context.summaryTotalCost;
  const poolPoints = {Might: context.mightValue, Speed: context.speedValue, Intellect: context.intellectValue}[context.pool] ?? 0;

  context.summaryTotalDamage = "";
  if (context.totalDamage > 0) {
    const key = (context.totalDamage == 1) ? "CYPHERSYSTEM.AttackDealsPointDamage" : "CYPHERSYSTEM.AttackDealsPointsDamage";
    context.summaryTotalDamage = game.i18n.format(key, {amount: context.totalDamage});
  }
  context.summaryTotalCostString = game.i18n.format((cost == 1) ? "CYPHERSYSTEM.TaskCostsPoint" : "CYPHERSYSTEM.TaskCostsPoints", {
    amount: cost,
    pool: game.i18n.localize("CYPHERSYSTEM." + context.pool)
  });
  context.summaryNotEnoughPointsString = "";
  if (context.notEnoughPoints) {
    context.summaryNotEnoughPointsString = game.i18n.format("CYPHERSYSTEM.NotEnoughPoint", {amount: poolPoints, pool: context.pool});
  }

  // Preview of the character after the roll
  context.disabledButton = (context.disabledButton) ? "disabled" : "";
  context.exceedEffort = (context.summaryTooMuchEffort) ? "exceeded" : "";
  for (const pool of ["Might", "Speed", "Intellect"]) {
    const isUsed = (context.pool == pool);
    context["exceed" + pool] = (isUsed && context.notEnoughPoints) ? "exceeded" : "";
    if (isUsed) context[pool.toLowerCase() + "Value"] -= cost;
  }

  context.numberAssetChoices = {"0": 0, "1": 1, "2": 2};
  if (context.assets == 3) context.numberAssetChoices["3"] = 3;
}
