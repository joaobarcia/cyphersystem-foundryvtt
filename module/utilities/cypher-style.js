import {isNewCypher} from "./rules-edition.js";

/**
 * Manifest cyphers have a standard, a fantasy, and a science fiction name and picture. A world setting chooses which
 * ones are shown. Items always keep the standard ones in their data, so the setting can be changed at any time.
 */

// The standard name and picture, or null if the item has no others
function genreVersions(flags) {
  const {names, icons} = flags?.cyphersystem ?? {};
  return (names && icons) ? {names, icons} : null;
}

// Name and picture to show. Those changed by hand are kept.
export function styledCypher({name, img, flags}) {
  const versions = genreVersions(flags);
  if (!versions || !isNewCypher()) return {name, img};
  const style = game.settings.get("cyphersystem", "cypherStyle");
  return {
    name: (name == versions.names.standard) ? versions.names[style] : name,
    img: (img == versions.icons.standard) ? versions.icons[style] : img
  };
}

// Sheets send the name and picture that they show. Save the standard ones instead.
export function restoreStandardCypher(flags, changes) {
  const versions = genreVersions(flags);
  if (!versions || !isNewCypher()) return;
  if (Object.values(versions.names).includes(changes.name)) changes.name = versions.names.standard;
  if (Object.values(versions.icons).includes(changes.img)) changes.img = versions.icons.standard;
}

// The standard name if another one is shown, because the rules use it
export function standardName(item) {
  const standard = genreVersions(item.flags)?.names.standard;
  return (standard && item.name != standard && item._source.name == standard) ? standard : "";
}
