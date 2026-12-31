/**
 * The equipment bundles of types only exist as text, such as "Two daggers, appropriate clothing, a backpack, three torches".
 * Everything from the compendium becomes an item, and the rest stays as text.
 */

// Names in the text that are different from the ones in the compendium
const OTHER_NAMES = {
  "daggers": "Dagger",
  "light handgun": "Light handgun",
  "medium handgun": "Medium handgun",
  "heavy handgun": "Heavy handgun",
  "medium rifle": "Rifle",
  "medium blaster": "Medium blaster pistol",
  "molecular blade": "Monomolecular blade",
  "leather armor": "Leather jerkin",
  "candles": "Candle",
  "bolt cutter": "Bolt cutter",
  "restraint": "Restraints",
  "roll of duct tape": "Duct tape roll (Postapocalypse)",
  "environmental tent": "Environment tent",
  "flasks of oil": "Oil flask",
  "three torches": "Torch (3)",
  "flashlight": "Crank flashlight"
};
const NUMBERS = {two: 2, three: 3, four: 4, five: 5};
const ARROWS = 12;  // in one quiver of the compendium
// "Three days of rations and water" or "rations and water for three days"
const RATIONS = /^(?:(\w+) days of rations and water|rations and water for (\w+) days)$/i;
const LINK = /@UUID\[([^\]]+)\]\{([^}]*)\}/g;

function readText(type) {
  const content = type?.pages.contents[0]?.text.content;
  if (!content) return "";
  const body = new DOMParser().parseFromString(content, "text/html").body;
  let node = [...body.querySelectorAll("h2")].find(heading => heading.textContent.endsWith("Equipment Bundle"))?.nextElementSibling;
  while (node?.textContent.startsWith("Choose the following equipment bundle")) node = node.nextElementSibling;
  // The paragraphs after the list only explain the items
  return node && node.tagName != "H2" ? node.textContent.trim() : "";
}

function linkOtherNames(text) {
  const index = game.packs.get("cyphersystem.new-cypher-equipment").index;
  for (const [words, name] of Object.entries(OTHER_NAMES)) {
    const uuid = index.getName(name)?.uuid;
    if (uuid) text = text.replace(new RegExp(`\\b${words}\\b(?![^{]*\\})`, "i"), match => `@UUID[${uuid}]{${match}}`);
  }
  // A box in the compendium has more than the few bullets of the bundle
  return text.replace(/(\d+) @UUID\[[^\]]+\]\{(bullets)\}/g, "$1 $2");
}

// Commas within parentheses don't separate items
function splitText(text) {
  return text
    .replace(/\. Your character also starts with /, ", ")
    .replace(/\.$/, "")
    .split(/,\s*(?![^(]*\))|\s+and (?=an? )(?![^(]*\))/)
    .map(part => part.replace(/^and /, "").trim())
    .filter(Boolean);
}

function readAmount(part, position, name) {
  const before = part.slice(0, position).trim().split(" ").pop().toLowerCase();
  if (name.startsWith("Arrows")) return Math.max(Math.round(Number(before) / ARROWS) || 1, 1);
  return NUMBERS[before] ?? 1;
}

// Every genre has its own rations for one day, such as "Iron rations (1 day)" or "Preserved food (1 day)"
function findRations(type) {
  const genres = type.flags.cyphersystem?.genres ?? [];
  return game.packs.get("cyphersystem.new-cypher-equipment").index.find(({name, flags}) => {
    return name.endsWith("(1 day)") && flags?.cyphersystem?.genres?.some(genre => genres.includes(genre));
  });
}

/**
 * @returns {{items: {uuid: string, amount: number}[], rest: string[], weapon: string}} `weapon` is the text of a weapon
 * that has to be chosen, because it isn't a specific one, such as "a sword" or "a mace or hammer".
 */
export function readBundle(type) {
  const bundle = {items: [], rest: [], weapon: ""};
  const givesWeapon = type?.flags.cyphersystem?.changes?.chooseWeapon > 0;
  const parts = splitText(linkOtherNames(readText(type)));
  for (const [index, part] of parts.entries()) {
    const [, before, after] = part.match(RATIONS) ?? [];
    const days = before ?? after;
    const rations = NUMBERS[days?.toLowerCase()] && findRations(type);
    if (rations) {
      bundle.items.push({uuid: rations.uuid, amount: NUMBERS[days.toLowerCase()]});
      bundle.rest.push(`water for ${days} days`);
      continue;
    }
    const items = [...part.matchAll(LINK)].map(match => {
      const {type, name} = fromUuidSync(match[1]) ?? {};
      return {uuid: match[1], isWeapon: type == "attack", amount: name ? readAmount(part, match.index, name) : 0};
    }).filter(({amount}) => amount);
    const text = part.replace(LINK, "$2");
    // The weapon of the type is always the first part
    const isOpen = givesWeapon && index == 0 && (/ or /.test(text) || !items.some(({isWeapon}) => isWeapon));
    if (isOpen) bundle.weapon = text.charAt(0).toLowerCase() + text.slice(1);
    else if (!items.length) bundle.rest.push(text);
    else bundle.rest.push(...(text.match(/\d+ bullets/g) ?? []));
    for (const {uuid, amount, isWeapon} of items) if (!isOpen || !isWeapon) bundle.items.push({uuid, amount});
  }
  return bundle;
}
