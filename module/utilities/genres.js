import {isNewCypher} from "./rules-edition.js";

/**
 * The GM can choose the genres of the world. Players then only see compendium entries that fit one of them, in the lists
 * and the search. Links to other entries still work, for example those in a type.
 *
 * The genres aren't listed here. They come from the entries in flags.cyphersystem.genres, so new content can have new
 * genres. This includes compendiums of worlds and modules that are made for this system.
 */

function genrePacks() {
  return game.packs.filter(pack => pack.metadata.system == "cyphersystem" && ["Item", "JournalEntry"].includes(pack.documentName));
}

function genresOf(entry) {
  const genres = entry.flags?.cyphersystem?.genres;
  return Array.isArray(genres) ? genres : [];
}

function chosenGenres() {
  return new Set(game.settings.get("cyphersystem", "genres"));
}

// "weird-west" is shown as "Weird West" if there is no text for it
function genreName(genre) {
  const key = "CYPHERSYSTEM.Genre." + genre;
  return game.i18n.has(key) ? game.i18n.localize(key) : genre.split("-").map(word => word.capitalize()).join(" ");
}

// All genres in the compendiums, and whether they are chosen
export function genreOptions() {
  const chosen = chosenGenres();
  const genres = new Set(chosen);
  for (const pack of genrePacks()) {
    for (const entry of pack.index) genresOf(entry).forEach(genre => genres.add(genre));
  }
  return [...genres]
    .map(genre => ({value: genre, label: genreName(genre), chosen: chosen.has(genre)}))
    .sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
}

// The entries of a compendium that players can see. Entries without genres fit all of them. If nothing fits, all entries
// are shown, because there are no real-world types, for example.
function fittingEntries(pack) {
  const entries = pack.index.contents;
  const chosen = chosenGenres();
  if (!chosen.size) return entries;
  const fitting = entries.filter(entry => {
    const genres = genresOf(entry);
    return !genres.length || genres.some(genre => chosen.has(genre));
  });
  return fitting.length ? fitting : entries;
}

export async function prepareGenres() {
  if (!isNewCypher()) return;
  const packs = genrePacks();
  await Promise.all(packs.map(pack => pack.getIndex({fields: ["flags.cyphersystem.genres"]})));
  if (game.user.isGM) return;

  const visible = new Map();
  for (const pack of packs) {
    pack._getVisibleTreeContents = () => {
      const entries = fittingEntries(pack);
      visible.set(pack.collection, new Set(entries.map(entry => entry.uuid)));
      return entries;
    };
  }

  // The search of all compendiums
  const lookup = game.documentIndex.lookup.bind(game.documentIndex);
  game.documentIndex.lookup = (query, options = {}) => lookup(query, {
    ...options,
    filterEntries: entry => {
      const uuids = visible.get(entry.pack);
      return (!uuids || uuids.has(entry.uuid)) && (options.filterEntries?.(entry) ?? true);
    }
  });
  updateGenres();
}

// Show the chosen genres in the lists, also in those that are open
export function updateGenres() {
  if (!isNewCypher() || game.user.isGM) return;
  for (const pack of genrePacks()) {
    pack.initializeTree();
    for (const app of pack.apps) {
      if (app.rendered) app.render();
    }
  }
}
