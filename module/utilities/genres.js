import {isNewCypher} from "./rules-edition.js";

/**
 * The GM can choose the genres of the world. Compendiums then only list entries that fit one of them. For players, this
 * includes the search, and the GM can also show all entries. Links to other entries still work, for example those in a type.
 *
 * The genres come from the entries in flags.cyphersystem.genres, so new content can have new genres. This includes
 * compendiums of worlds and modules that are made for this system. Only the order of the known genres is listed here.
 */

// In the order of the rules. Genres that aren't listed come last.
const GENRE_GROUPS = [
  {genres: ["real-world"]},
  {label: "CYPHERSYSTEM.GenreGroupFantasy", genres: ["dungeon-fantasy", "swords-and-sorcery", "epic-fantasy"]},
  {label: "CYPHERSYSTEM.GenreGroupScienceFiction", genres: ["hard-science-fiction", "space-opera", "postapocalypse"]},
  {genres: ["superheroes"]}
];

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
    .sort((a, b) => position(a.value) - position(b.value) || a.label.localeCompare(b.label, game.i18n.lang));
}

function position(genre) {
  const index = GENRE_GROUPS.flatMap(group => group.genres).indexOf(genre);
  return (index < 0) ? Infinity : index;
}

// Genres with a label belong together. The others stand on their own.
export function genreGroups() {
  const options = genreOptions();
  const known = GENRE_GROUPS.map(({label, genres}) => ({label, genres: options.filter(option => genres.includes(option.value))}));
  const others = options.filter(option => position(option.value) == Infinity).map(option => ({genres: [option]}));
  return [...known, ...others].filter(group => group.genres.length);
}

// Short names of these genres. A group is named as a whole if all of its genres are in the list.
export function genreNames(genres) {
  const names = [];
  const remaining = new Set(genres);
  for (const {label, genres: group} of GENRE_GROUPS) {
    const found = group.filter(genre => remaining.delete(genre));
    if (label && found.length == group.length) names.push(game.i18n.localize(label));
    else names.push(...found.map(genreName));
  }
  return [...names, ...[...remaining].map(genreName)];
}

// Short names of the chosen genres, for these compendiums. A group is named as a whole if all of its genres are chosen, or
// if the choice within the group makes no difference, because each entry fits all of its genres or none.
export function chosenGenreNames(packs) {
  const entries = packs.flatMap(pack => pack.index.contents).map(genresOf);
  const names = [];
  for (const {label, genres} of genreGroups()) {
    const chosen = genres.filter(genre => genre.chosen);
    if (!chosen.length) continue;
    const isSame = entries.every(entry => new Set(genres.map(genre => entry.includes(genre.value))).size == 1);
    if (label && (isSame || chosen.length == genres.length)) names.push(game.i18n.localize(label));
    else names.push(...chosen.map(genre => genre.label));
  }
  return names;
}

// The entries of a compendium that players can see. Entries without genres fit all of them. If nothing fits, all entries
// are shown, because there are no real-world types, for example.
export function fittingEntries(pack) {
  const entries = pack.index.contents;
  const chosen = chosenGenres();
  if (!chosen.size) return entries;
  const fitting = entries.filter(entry => {
    const genres = genresOf(entry);
    return !genres.length || genres.some(genre => chosen.has(genre));
  });
  return fitting.length ? fitting : entries;
}

// Compendiums where the GM wants to see all entries, until the page is loaded again
const showingAll = new Set();

export async function prepareGenres() {
  if (!isNewCypher()) return;
  const packs = genrePacks();
  await Promise.all(packs.map(pack => pack.getIndex({fields: ["flags.cyphersystem.genres"]})));

  const visible = new Map();
  for (const pack of packs) {
    pack._getVisibleTreeContents = () => {
      const entries = showingAll.has(pack.collection) ? pack.index.contents : fittingEntries(pack);
      visible.set(pack.collection, new Set(entries.map(entry => entry.uuid)));
      return entries;
    };
  }
  updateGenres();
  // The GM can always find everything
  if (game.user.isGM) return;

  // The search of all compendiums
  const lookup = game.documentIndex.lookup.bind(game.documentIndex);
  game.documentIndex.lookup = (query, options = {}) => lookup(query, {
    ...options,
    filterEntries: entry => {
      const uuids = visible.get(entry.pack);
      return (!uuids || uuids.has(entry.uuid)) && (options.filterEntries?.(entry) ?? true);
    }
  });
}

function updatePack(pack) {
  pack.initializeTree();
  for (const app of pack.apps) {
    if (app.rendered) app.render();
  }
}

// Show the chosen genres in the lists, also in those that are open
export function updateGenres() {
  if (!isNewCypher()) return;
  genrePacks().forEach(updatePack);
  for (const app of foundry.applications.instances.values()) {
    if (app.constructor.LISTS_GENRES && app.rendered) app.render();
  }
}

// GMs can switch between the entries that fit the genres, which players see, and all entries
export function addGenreButton(compendium, html) {
  const pack = compendium.collection;
  html.querySelector(".cypher-genre-filter")?.remove();
  if (!game.user.isGM || !isNewCypher() || !genrePacks().includes(pack)) return;
  if (fittingEntries(pack).length == pack.index.size) return;

  const showsAll = showingAll.has(pack.collection);
  if (!showsAll) hideEmptyFolders(pack, html);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cypher-genre-filter";
  const icon = document.createElement("i");
  icon.className = `fa-solid ${showsAll ? "fa-filter" : "fa-list"}`;
  const key = !showsAll ? "ShowAllGenres" : chosenGenres().size > 1 ? "FilterByGenres" : "FilterByGenre";
  button.append(icon, game.i18n.localize("CYPHERSYSTEM." + key));
  button.addEventListener("click", () => {
    if (!showingAll.delete(pack.collection)) showingAll.add(pack.collection);
    updatePack(pack);
  });
  html.querySelector(".header-actions")?.append(button);
}

// Foundry always shows GMs all folders. Those that are empty without the filter stay.
function hideEmptyFolders(pack, html) {
  const used = new Set();
  for (const entry of pack.index) {
    for (let folder = pack.folders.get(entry.folder?._id ?? entry.folder); folder; folder = folder.folder) used.add(folder.id);
  }
  for (const folder of html.querySelectorAll(".directory-item.folder")) {
    if (used.has(folder.dataset.folderId) && !folder.querySelector("[data-entry-id]")) folder.hidden = true;
  }
}
