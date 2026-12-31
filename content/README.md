# Content of the new Cypher (2026)

- `source/` has one readable JSON file for each entry. Folders are compendiums.
- `convert.py` creates `source/` from the Cypher Reference Document (.docx). It overwrites changes made by hand, so correct mistakes in the script.
- `convert-book.py` creates `source/book/`, the rules, from the same document. Run it after `convert.py`.
- `icons.json` has the icon for each entry, as a path in the `icons` folder of Foundry without `.webp`. Versions of an entry with their source in parentheses share its icon, unless they have their own. Journal entries have no picture in Foundry, so theirs is in `flags.cyphersystem.icon`, and the system adds it to the lists of the compendiums. Change icons here. The icons are part of Foundry and may not be redistributed, so never copy them to this repository.
- `flowcharts.json` has the flowchart of each focus, which the document only has as a picture. For each ability: its tier, its column (in halves of a box), the abilities that its arrows lead `to`, and the `note` next to it, if any. Arrows between abilities of the same tier can go both ways.
- `build.mjs` builds the compendiums in `packs/new-cypher-*` from `source/`. Run it after every change to `source/`.

```
python3 -I content/convert.py path/to/CypherReferenceDocument.docx
python3 -I content/convert-book.py path/to/CypherReferenceDocument.docx
FOUNDRY_APP=path/to/foundry node content/build.mjs
```

The rest of the system doesn't depend on this content. The compendiums aren't listed in worlds that use the classic rules. See `LICENSE.md` for the license.

`convert.py` deletes everything in `source/`, so run `convert-book.py` and `convert-older.py` again after it.

## The rules as a book

`packs/new-cypher-book` is a single journal. Each file in `source/book/` is a page, in the order of the numbers. A `chapter` is a category of the journal. The cover has none, and shows the day when the document was last changed. Types, foci, abilities, cyphers, and so on aren't repeated in the book, but linked. At the end, the script lists every paragraph of the document that is neither in the book nor in another compendium.

`convert-book.py` adds links to names of abilities, foci, types, and pages, and to the words in `RULES`. The words in `TERMS` show their entry in the glossary as a tooltip. Both appear once on each page.

The sheets `cyphersystem.BookSheet` and `cyphersystem.BookPageSheet` only exist with the new Cypher.

## Creatures of the older edition

The Cypher Reference Document has no creatures, so these come from the older Cypher System Reference Document. They have their own compendium, `packs/older-creatures`, which is also there with the classic rules.

- `convert-older.py` creates `source/older-creatures/` from the web page https://callmepartario.github.io/og-csrd/
- `older-creatures.json` lists the creatures to convert, with what the document doesn't have:

| Key | Meaning |
|---|---|
| `icon` | Same as in `icons.json` |
| `folder` | Only for creatures from the general rulebook. The others are in the folder for the genre of their book |
| `wounds` | Texts about damage, and what the new Cypher has instead. Damage to a Pool or to the creature itself stays as it is |
| `damageText` | The same for the line “Damage Inflicted”, if it has more than a number |
| `parent` | A general entry, whose text is added to this one. It isn't a creature itself |
| `abilitiesOf` | Creature with descriptions of the abilities, for a link |
| `standard` | The document has no health or damage. Uses its general rule: three times the level, and the level |
| `level`, `damage`, `page` | Numbers that are missing in the document, or only in its text |
| `genresOf` | Creature with the same genres |

In the descriptions, such a text is `@NewCypher[inflicts a major wound]{deals 8 points of damage}`. The system shows the part that fits the rules of the world. It also works in other descriptions and journal entries.

```
python3 -I content/convert-older.py path/to/og-csrd.html
```

The severity of wounds comes from the damage: up to 3 is minor, up to 7 is moderate, and more is major. In these notes, a step down the damage track becomes a major wound, because three of either kill a character.

In `flags.cyphersystem`, `olderEdition` marks them, so that they can be found or removed later. `sourceGenres` has the genres from the older document. They aren't the `genres` of the setting, so it never hides creatures. `source` is the book and page.

## Abilities with the same name

The document sometimes has different versions of an ability. They are separate items, named after their source, such as "Wounded Fury" and "Wounded Fury (Howls at the Moon)". Versions with the same text are one item.

## Data for each entry

Entries have more data in `flags.cyphersystem`. The system uses `icon`, `names` and `icons` (the setting “Item Style”), and `genres` (the setting “Genres”), but not yet the rest.

`genres` lists the genres an entry fits: `real-world`, `dungeon-fantasy`, `swords-and-sorcery`, `epic-fantasy`, `hard-science-fiction`, `space-opera`, `postapocalypse`, and `superheroes`. It is empty if the entry fits all of them. The genres come from the lists in the document. Abilities have the genres of all types and foci that offer them.

New content can have new genres, such as `weird-west`. The setting “Genres” offers every genre that is in a compendium, also from modules and worlds. The compendium has to contain items or journal entries, and a module has to set `"system": "cyphersystem"` for it. The setting shows the genre as “Weird West”, unless a language file has the key `CYPHERSYSTEM.Genre.weird-west`. If `convert.py` reads the new content, add the genre to its list `GENRES`.

`changes` is what a type, focus, descriptor, or species changes on a character:

| Key | Meaning |
|---|---|
| `pools` | Points to add to each Pool |
| `choosePool` | `points` to add to one of the Pools in `from` |
| `edge` | Edge to add to a Pool of the player's choice |
| `wounds` | Additional wounds of each severity |
| `freelyUse` | Same names as in `system.settings.combat.freelyUse` of a PC |
| `abilities` | `uuid` and `tier` of each ability. Types give all of them |
| `choose` | Foci only: number of abilities to choose at the `first` tier, and at each `later` tier |
| `genreAbilities` | At these `tiers`, choose an ability from the pages in `from` |
| `originAbilities` | Number of abilities to `choose` from the page in `from` |
| `powerShifts` | Number of power shifts |
| `skills` | List of skills to train. For each, `choose` that many of the skills in `from`. `text` is the original text |
| `chooseWeapon` | Number of weapons of the player's choice |
| `equipmentBundle` | Items of the equipment bundle that are in the compendium. The text can mention more |
| `other` | Text that has to be applied by hand |

Foci also have their `flowchart` with the `uuid` of each ability.

Journal pages use the sheet `cyphersystem.ContentPageSheet`, which arranges the text and data on a page. It only exists with the new Cypher. Otherwise, Foundry shows the text as a normal page.

Nonstandard cyphers and power boosts have a `cypherKind`, which the sheets show as the type of the cypher.

Manifest cyphers also have their `power`, which the sheets show, and `names` with their `standard`, `fantasy`, and `scienceFiction` name, and `icons` with the matching icons.
