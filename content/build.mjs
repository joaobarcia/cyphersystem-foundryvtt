/**
 * Build the compendiums in packs/ from the files in content/source.
 *
 * Usage: FOUNDRY_APP=path/to/foundry node content/build.mjs
 * Foundry includes the database library that is used here.
 */

import {createHash} from "node:crypto";
import {readdirSync, readFileSync, rmSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";

const content = dirname(fileURLToPath(import.meta.url));
const root = dirname(content);
if (!process.env.FOUNDRY_APP) throw new Error("Set FOUNDRY_APP to the folder that contains the foundryvtt program");
const require = createRequire(resolve(process.env.FOUNDRY_APP, "resources/app/package.json"));
const {ClassicLevel} = require("classic-level");

const system = JSON.parse(readFileSync(join(root, "system.json"), "utf8"));
const stats = {coreVersion: system.compatibility.verified, systemId: system.id, systemVersion: system.version};

function makeId(text) {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

function readSource(pack) {
  const folder = join(content, "source", pack);
  const files = readdirSync(folder).sort();
  return files.map(file => JSON.parse(readFileSync(join(folder, file), "utf8")));
}

// Items and actors refer to their folder by name
function addFolders(pack, documents, batch) {
  const type = (documents[0].type == "npc") ? "Actor" : "Item";
  const names = [...new Set(documents.map(document => document.folder).filter(name => name))].sort();
  for (const name of names) {
    const id = makeId(`${pack}/folder/${name}`);
    batch.put(`!folders!${id}`, {_id: id, name: name, type: type, folder: null, sorting: "a", sort: 0, color: null, flags: {}, _stats: stats});
  }
}

function addItem(pack, item, batch) {
  const folder = (item.folder) ? makeId(`${pack}/folder/${item.folder}`) : null;
  batch.put(`!items!${item._id}`, {...item, folder: folder, effects: [], sort: 0, ownership: {default: 0}, _stats: stats});
}

function addActor(pack, actor, batch) {
  const folder = makeId(`${pack}/folder/${actor.folder}`);
  batch.put(`!actors!${actor._id}`, {...actor, folder: folder, items: [], effects: [], sort: 0, ownership: {default: 0}, _stats: stats});
}

// Each journal entry has a single page. Its title is hidden, because it is the same as the title of the entry.
// The sheets only exist with the new Cypher (module/forms/content-page-sheet.js). Without them, Foundry shows a normal journal.
function addJournal(entry, batch) {
  const pageId = makeId(`${entry._id}/page`);
  batch.put(`!journal.pages!${entry._id}.${pageId}`, {
    _id: pageId,
    name: entry.name,
    type: "text",
    title: {show: false, level: 1},
    text: {format: 1, content: entry.content},
    sort: 0,
    ownership: {default: -1},
    flags: {core: {sheetClass: "cyphersystem.ContentPageSheet"}},
    _stats: stats
  });
  batch.put(`!journal!${entry._id}`, {
    _id: entry._id,
    name: entry.name,
    pages: [pageId],
    folder: null,
    sort: 0,
    ownership: {default: 0},
    flags: {...entry.flags, core: {sheetClass: "cyphersystem.ContentEntrySheet"}},
    _stats: stats
  });
}

// The book is a single journal. Its chapters are the categories of its pages.
function addBook(pages, batch) {
  const bookId = pages[0].bookId;
  const chapters = [...new Set(pages.map(page => page.chapter))];
  const categoryId = chapter => makeId(`book/chapter/${chapter}`);
  for (const [index, chapter] of chapters.entries()) {
    const id = categoryId(chapter);
    batch.put(`!journal.categories!${bookId}.${id}`, {_id: id, name: chapter, sort: (index + 1) * 1000, flags: {}, _stats: stats});
  }
  for (const [index, page] of pages.entries()) {
    batch.put(`!journal.pages!${bookId}.${page._id}`, {
      _id: page._id,
      name: page.name,
      type: "text",
      title: {show: true, level: page.level},
      text: {format: 1, content: page.content},
      category: categoryId(page.chapter),
      sort: (index + 1) * 1000,
      ownership: {default: -1},
      flags: {core: {sheetClass: "cyphersystem.BookPageSheet"}},
      _stats: stats
    });
  }
  batch.put(`!journal!${bookId}`, {
    _id: bookId,
    name: pages[0].book,
    pages: pages.map(page => page._id),
    categories: chapters.map(categoryId),
    folder: null,
    sort: 0,
    ownership: {default: 0},
    flags: {cyphersystem: {icon: "icons/sundries/books/book-embossed-jewel-silver-red.webp"}, core: {sheetClass: "cyphersystem.BookSheet"}},
    _stats: stats
  });
}

for (const pack of readdirSync(join(content, "source")).sort()) {
  // Creatures of the older edition also fit the classic rules
  const path = join(root, "packs", (pack.startsWith("older-")) ? pack : `new-cypher-${pack}`);
  const documents = readSource(pack);
  rmSync(path, {recursive: true, force: true});
  const database = new ClassicLevel(path, {keyEncoding: "utf8", valueEncoding: "json"});
  await database.open();
  const batch = database.batch();
  if (pack == "book") addBook(documents, batch);
  else addFolders(pack, documents, batch);
  for (const document of documents) {
    if (pack == "book") break;
    if (document.content) addJournal(document, batch);
    else if (document.type == "npc") addActor(pack, document, batch);
    else addItem(pack, document, batch);
  }
  await batch.write();
  await database.compactRange("\x00", "\xff");
  await database.close();
  console.log(`${pack}: ${documents.length}`);
}
