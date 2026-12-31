/**
 * The new Cypher has standard, nonstandard, manifest, and power boost cyphers. The classic rules have subtle and manifest cyphers,
 * and those without a type. What the classic rules don't have is saved in a flag, so that their own type never gets lost:
 * - "cypherKind" is "nonstandard" or "powerBoost". All other cyphers that aren't manifest are standard.
 * - "regularType" is the classic type a cypher had before it became manifest.
 */

const SUBTLE = 1;
const MANIFEST = 2;

export const CYPHER_KINDS = {
  standard: "CYPHERSYSTEM.CypherStandard",
  nonstandard: "CYPHERSYSTEM.CypherNonstandard",
  manifest: "CYPHERSYSTEM.CypherManifest",
  powerBoost: "CYPHERSYSTEM.CypherPowerBoost"
};

// Power levels of manifest cyphers. The new Cypher uses them instead of a level.
export const CYPHER_POWERS = {
  "": "–",
  low: "CYPHERSYSTEM.CypherPowerLow",
  medium: "CYPHERSYSTEM.CypherPowerMedium",
  advanced: "CYPHERSYSTEM.CypherPowerAdvanced",
  high: "CYPHERSYSTEM.CypherPowerHigh",
  ultra: "CYPHERSYSTEM.CypherPowerUltra"
};

export function cypherPower(cypher) {
  const power = cypher.flags.cyphersystem?.power;
  return (cypherKind(cypher) == "manifest" && power in CYPHER_POWERS) ? power : "";
}

export function cypherKind(cypher) {
  if (cypher.system.basic.type[0] == MANIFEST) return "manifest";
  const kind = cypher.flags.cyphersystem?.cypherKind;
  return (kind in CYPHER_KINDS) ? kind : "standard";
}

export async function setCypherKind(cypher, kind) {
  const [type, fantastic] = cypher.system.basic.type;
  const flags = {cypherKind: kind};
  let newType = type;
  if (kind == "manifest" && type != MANIFEST) {
    newType = MANIFEST;
    flags.regularType = type;
  } else if (kind != "manifest" && type == MANIFEST) {
    newType = cypher.getFlag("cyphersystem", "regularType") ?? SUBTLE;
  }
  await cypher.update({"system.basic.type": [newType, fantastic], "flags.cyphersystem": flags});
}

// In the order of the list above
export function byCypherKind(cypherA, cypherB) {
  const kinds = Object.keys(CYPHER_KINDS);
  return kinds.indexOf(cypherKind(cypherA)) - kinds.indexOf(cypherKind(cypherB));
}
