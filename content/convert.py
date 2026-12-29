"""Convert the Cypher Reference Document (.docx) to the files in content/source.

Usage: python3 -I content/convert.py path/to/CypherReferenceDocument.docx

See README.md for the data that is saved in addition to the text.
"""

import hashlib
import html
import json
import re
import shutil
import sys
import xml.etree.ElementTree as ElementTree
import zipfile
from collections import defaultdict
from pathlib import Path

SOURCE = Path(__file__).parent / "source"
FOUNDRY_ICONS = json.loads((Path(__file__).parent / "icons.json").read_text(encoding="utf-8"))
FLOWCHARTS = json.loads((Path(__file__).parent / "flowcharts.json").read_text(encoding="utf-8"))
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

HEADINGS = ("Heading1", "Heading2", "Heading3", "H2")
STATS = ("Might", "Speed", "Intellect")
NUMBERS = {"a": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6}
WEAPONS = {"light weapon": (2, 1), "medium weapon": (4, 0), "heavy weapon": (6, 0)}
PRICES = {
    "Inexpensive Items": "inexpensive",
    "Moderately Priced Items": "moderate",
    "Expensive Items": "expensive",
    "Very Expensive Items": "very expensive",
    "Exorbitant Items": "exorbitant",
}

# Genres. An entry without genres fits all of them.
FANTASY = ["dungeon-fantasy", "swords-and-sorcery", "epic-fantasy"]
SPACE = ["hard-science-fiction", "space-opera"]
GENRES = ["real-world", *FANTASY, *SPACE, "postapocalypse", "superheroes"]
# The document says that these are marked with a symbol, but the symbols are missing in the file
NONSTANDARD_CYPHERS = {
    "Calm Sniper", "Crying Jag", "Equipment Cache", "Extended Breath", "Hamper Foe", "Ignite", "Improved Initiative",
    "Improvised Shelter", "Inhibit Foe", "Inspire Aggression", "Master Password", "Near-Death Experience", "Pacify Beast",
    "Quick Disable", "Repel", "Restrain", "Reveal Unseen", "Sated", "Slippery", "Teach Trick", "Traumatic Amnesia",
}
MANIFEST_CYPHER_GENRES = [*FANTASY, *SPACE, "superheroes"]

SKILL_LISTS = {
    "Real-World Skills": ["real-world"],
    "Fantasy Skills": FANTASY,
    "Science Fiction Skills": SPACE,
    "Postapocalypse Skills": ["postapocalypse"],
    "Superhero Skills": ["superheroes"],
}
FOCUS_LISTS = {
    "Suggested Foci for a Dungeon Fantasy Game": ["dungeon-fantasy"],
    "Suggested Foci for a Swords & Sorcery Game": ["swords-and-sorcery"],
    "Suggested Foci for an Epic Fantasy Game": ["epic-fantasy"],
    "Suggested Foci for a Hard Science Fiction Game": ["hard-science-fiction"],
    "Suggested Foci for a Space Opera Game": ["space-opera"],
    "Suggested Foci for a Postapocalypse Game": ["postapocalypse"],
    "Suggested Foci for a Superhero Game": ["superheroes"],
}
SPECIES_LISTS = {
    "Dungeon Fantasy Character Species Options": ["dungeon-fantasy"],
    "Epic Fantasy Character Species Options": ["epic-fantasy"],
    "Space Opera Character Species Options": ["space-opera"],
}
# Chapter with the types, and its genres
TYPE_CHAPTERS = {
    "Dungeon Fantasy": ["dungeon-fantasy"],
    "Swords & Sorcery": ["swords-and-sorcery"],
    "Epic Fantasy": ["epic-fantasy"],
    "Hard Science Fiction": ["hard-science-fiction"],
    "Space Opera": ["space-opera"],
    "Postapocalypse": ["postapocalypse"],
    "Power Shifts": ["superheroes"],
}
EQUIPMENT_CHAPTERS = {
    "Real-World Equipment": ["real-world", "superheroes"],
    "Fantasy Equipment": FANTASY,
    "Science Fiction Equipment": SPACE,
    "Postapocalypse Equipment": ["postapocalypse"],
    "Superhero Equipment": ["superheroes"],
}
EQUIPMENT_LABELS = {
    "Real-World Equipment": "Real World",
    "Fantasy Equipment": "Fantasy",
    "Science Fiction Equipment": "Science Fiction",
    "Postapocalypse Equipment": "Postapocalypse",
    "Superhero Equipment": "Superheroes",
}
# Name of the page, first and last heading, and genres
GENRE_ABILITIES = [
    ("Fantasy Genre Abilities", "Fantasy Genre Abilities", "Fantasy Species", [*FANTASY, "superheroes"]),
    ("Science Fiction Genre Abilities", "Science Fiction Genre Abilities", "Science Fiction Species", [*SPACE, "postapocalypse", "superheroes"]),
    ("Origin Superhero Abilities", "Origin Superhero Abilities", "Adapting Alternate Types", ["superheroes"]),
]

# Mistakes in the document
CORRECTIONS = {
    "SoldierDiplomat": "Diplomat",
    "Stands Like A Bastion": "Stands Like a Bastion",
    "one-houror": "one-hour or",
    "For oneday": "For one day",
    "potion of invulnerability;": "potion of invulnerability (fantasy);",
}


# Document

class Paragraph:
    def __init__(self, element, cell=None):
        style = element.find(f"{WORD}pPr/{WORD}pStyle")
        self.style = style.get(WORD + "val") if style is not None else ""
        self.cell = cell  # number of the table, row, and column
        self.is_item = self.style == "Compact" and not cell
        self.text = ""
        self.html = ""
        for run in element.iter(WORD + "r"):
            self.add_run(run)
        self.html = re.sub(r"</(strong|em)>(\s*)<\1>", r"\2", self.html)
        self.html = self.clean(self.html)
        self.text = self.clean(self.text)

    @staticmethod
    def clean(text):
        text = re.sub(r"\s+", " ", text).strip()
        for mistake, correction in CORRECTIONS.items():
            text = text.replace(mistake, correction)
        return text

    def add_run(self, run):
        text = ""
        for part in run:
            if part.tag == WORD + "t":
                text += part.text or ""
            elif part.tag in (WORD + "br", WORD + "tab"):
                text += " "
            elif part.tag == WORD + "noBreakHyphen":
                text += "-"
        self.text += text
        text = html.escape(text, quote=False)
        if text.strip():
            for tag, name in (("i", "em"), ("b", "strong")):
                style = run.find(f"{WORD}rPr/{WORD}{tag}")
                if style is not None and style.get(WORD + "val") not in ("0", "false"):
                    text = f"<{name}>{text}</{name}>"
        self.html += text


def read_document(path):
    body = ElementTree.fromstring(zipfile.ZipFile(path).read("word/document.xml")).find(WORD + "body")
    paragraphs = []
    for number, element in enumerate(body):
        if element.tag == WORD + "p":
            paragraphs.append(Paragraph(element))
        elif element.tag == WORD + "tbl":
            for row, row_element in enumerate(element.iter(WORD + "tr")):
                for column, cell in enumerate(row_element.iter(WORD + "tc")):
                    paragraphs += [Paragraph(p, (number, row, column)) for p in cell.iter(WORD + "p")]
    return [p for p in paragraphs if p.text]


def find(document, text, styles, start=0):
    for i in range(start, len(document)):
        if document[i].text == text and document[i].style in styles:
            return i
    raise ValueError(f"{text} not found")


def section(document, start, styles):
    """All paragraphs after a heading, until the next heading of these styles."""
    end = start + 1
    while end < len(document) and document[end].style not in styles:
        end += 1
    return document[start + 1:end]


def list_genres(document, lists):
    """Genres of every name in the lists of skills, foci, or species."""
    genres = defaultdict(list)
    for title, list_of_genres in lists.items():
        start = next(i for i, p in enumerate(document) if p.text == title and p.style != "Heading1")
        names = document[start + 1:]
        while names[0].style in ("FirstParagraph", "BodyText") and len(names[0].text) > 60 or names[0].text.startswith("These skills"):
            names = names[1:]
        style = names[0].style
        for p in names:
            if p.style != style or len(p.text) > 60:
                break
            genres[p.text.lower().split(" (")[0]] += list_of_genres
    return genres


# Output

def make_id(key):
    number = int.from_bytes(hashlib.sha256(key.encode()).digest(), "big")
    letters = ""
    for _ in range(16):
        number, rest = divmod(number, len(ALPHABET))
        letters += ALPHABET[rest]
    return letters


def uuid(pack, name):
    document_type = "Item" if pack in ("abilities", "skills", "cyphers", "equipment") else "JournalEntry"
    return f"Compendium.cyphersystem.new-cypher-{pack}.{document_type}.{make_id(pack + '/' + name)}"


def link(pack, name, label=None):
    return f"@UUID[{uuid(pack, name)}]{{{label or name}}}"


def foundry_icon(pack, name):
    """Icon of an entry. Versions with their source in parentheses share the icon, unless they have their own."""
    icons = FOUNDRY_ICONS[pack]
    return f"icons/{icons.get(name) or icons[re.sub(r' [(][^)]*[)]$', '', name)]}.webp"


def write(pack, name, data, genres, **flags):
    folder = SOURCE / pack
    folder.mkdir(parents=True, exist_ok=True)
    file = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("’", "")).strip("-") + ".json"
    if (folder / file).exists():
        raise ValueError(f"{pack}/{file} exists twice")
    genres = [genre for genre in GENRES if genre in genres]
    if len(genres) == len(GENRES):
        genres = []
    data = {"_id": make_id(f"{pack}/{name}"), "name": name, **data, "flags": {"cyphersystem": {"genres": genres, **flags}}}
    (folder / file).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf8")


def table_html(paragraphs):
    rows = defaultdict(lambda: defaultdict(list))
    for p in paragraphs:
        rows[p.cell[1]][p.cell[2]].append(p.html)
    columns = max(max(row) for row in rows.values()) + 1
    output = "<table>"
    for number, row in enumerate(rows.values()):
        tag = "th" if number == 0 else "td"
        output += "<tr>" + "".join(f"<{tag}>{'<br>'.join(row[c])}</{tag}>" for c in range(columns)) + "</tr>"
    return output + "</table>"


def to_html(paragraphs):
    output = ""
    i = 0
    while i < len(paragraphs):
        # Paragraphs of the same kind belong together
        kind = block_kind(paragraphs[i])
        end = i + 1
        while end < len(paragraphs) and kind and block_kind(paragraphs[end]) == kind:
            end += 1
        block = paragraphs[i:end]
        if kind == "list":
            output += "<ul>" + "".join(f"<li>{p.html}</li>" for p in block) + "</ul>"
        elif kind == "note":
            output += "<blockquote>" + "".join(f"<p>{p.html}</p>" for p in block) + "</blockquote>"
        elif kind:
            output += table_html(block)
        elif block[0].style in ("TypeHeaders", "Heading3"):
            output += f"<h2>{html.escape(block[0].text, quote=False)}</h2>"
        else:
            output += f"<p>{block[0].html}</p>"
        i = end
    return output


def block_kind(p):
    if p.cell:
        return p.cell[0]
    if p.is_item:
        return "list"
    if p.style == "Callout":
        return "note"
    return None


def plain(paragraphs):
    return re.sub(r"\W+", "", " ".join(p.text for p in paragraphs).lower())


# Abilities

class Ability:
    def __init__(self, first, source, genres, tier):
        # The name is bold and ends with a colon. The cost and other remarks are in parentheses.
        title = re.match(r"[^:]+", first.text)[0]
        self.name, remarks = re.match(r"(.*?)((?: \([^)]*\))*)$", title).groups()
        self.remarks = re.findall(r"\(([^)]*)\)", remarks)
        self.first = first
        self.others = []
        self.source = source
        self.genres = genres
        self.tier = tier
        self.item_name = self.name
        self.cost, self.pool = "0", "Pool"
        for remark in self.remarks:
            cost = re.match(rf"(\d+\+?) ({'|'.join(STATS)})( or )?", remark)
            if cost:
                self.cost = cost[1]
                self.pool = "Pool" if cost[3] else cost[2]

    def key(self):
        return plain([self.first, *self.others])

    def text(self):
        # Remove the name and cost, but keep the formatting of the remaining text
        text = re.sub(r"^(?:<[^>]+>)*[^:]*:(?:\s*</[^>]+>)*\s*", "", self.first.html)
        return f"<p>{text}</p>" + to_html(self.others)

    def action(self):
        for p in (self.first, *self.others):
            match = re.search(r"(?:^|[.)”] )(First|Last) action(?: to [^.;]*|; enabler[^.;]*)?[.;]", p.text)
            if match and p.style != "Callout" and not p.text.startswith("At tier"):
                return match[1].lower()
        return ""

    def entry(self):
        """The ability on a journal page, with a link to drag to the sheet."""
        remarks = "".join(f" ({remark})" for remark in self.remarks)
        return f"<h3>{link('abilities', self.item_name, self.name)}{remarks}</h3>" + self.text()

    def write(self, genres):
        # Costs are part of the data, but the sheet has no field for other remarks
        others = [r for r in self.remarks if not re.fullmatch(rf"\d+\+? ({'|'.join(STATS)})", r)]
        remarks = "".join(f"<p><em>{remark[0].upper() + remark[1:]}</em></p>" for remark in others)
        write("abilities", self.item_name, {
            "type": "ability",
            "img": foundry_icon("abilities", self.item_name),
            "system": {
                "description": remarks + self.text(),
                "basic": {"cost": self.cost, "pool": self.pool},
                "settings": {"general": {"action": self.action()}},
            },
        }, genres)


def split_abilities(paragraphs, source, genres, tier):
    abilities = []
    for p in paragraphs:
        is_name = p.html.startswith("<strong>") and ":" in p.text and p.style in ("FirstParagraph", "BodyText") and not p.is_item
        if is_name:
            abilities.append(Ability(p, source, genres, tier))
        elif abilities:
            abilities[-1].others.append(p)
        else:
            raise ValueError(f"No ability name in {source}: {p.text}")
    return abilities


def write_abilities(abilities):
    """Write each ability once. Other versions with the same name get the name of their source."""
    versions = defaultdict(lambda: defaultdict(list))
    for ability in abilities:
        versions[ability.name][ability.key()].append(ability)
    for name, groups in versions.items():
        groups = sorted(groups.values(), key=len, reverse=True)
        for number, group in enumerate(groups):
            for ability in group:
                ability.item_name = name if number == 0 else f"{name} ({group[0].source})"
            group[0].write([genre for ability in group for genre in ability.genres])


# Types, foci, descriptors, and species

class Entry:
    """A journal entry. Its content is a list of paragraphs, abilities, and finished HTML."""

    def __init__(self, pack, name, genres):
        self.pack = pack
        self.name = name
        self.genres = list(genres)
        self.changes = {}
        self.parts = []
        self.abilities = []
        self.flowchart = None

    def add_abilities(self, paragraphs, tier):
        abilities = split_abilities(paragraphs, self.name.split(" (")[0], self.genres, tier)
        self.abilities += abilities
        self.parts += abilities

    def write(self):
        content = ""
        paragraphs = []
        for part in self.parts:
            if isinstance(part, Paragraph):
                paragraphs.append(part)
                continue
            content += to_html(paragraphs)
            paragraphs = []
            content += part.entry() if isinstance(part, Ability) else part
        content += to_html(paragraphs)
        for name, *_ in GENRE_ABILITIES:
            if name != self.name:
                content = content.replace(name + " list", link("genre-abilities", name) + " list")
        if self.abilities:
            self.changes["abilities"] = [{"tier": a.tier, "uuid": uuid("abilities", a.item_name)} for a in self.abilities]
        flags = {"flowchart": self.link_flowchart()} if self.flowchart else {}
        write(self.pack, self.name, {"content": content}, self.genres, icon=foundry_icon(self.pack, self.name), changes=self.changes, **flags)

    def link_flowchart(self):
        """Refer to the abilities of the flowchart by their item."""
        uuids = {a.name: uuid("abilities", a.item_name) for a in self.abilities}
        if set(uuids) != {node["name"] for node in self.flowchart}:
            raise ValueError(f"The flowchart of {self.name} has other abilities than its text")
        return [{**node, "uuid": uuids[node["name"]], "to": [uuids[name] for name in node["to"]]} for node in self.flowchart]


def read_benefits(entry, paragraphs):
    """Save the benefits of a type, descriptor, or species as data. What isn't recognized is saved as text."""
    changes = entry.changes
    for p in paragraphs:
        if not p.is_item:
            continue
        text = p.text
        pool = re.fullmatch(r"(?:Add )?\+(\d+) to (?:your )?(Might|Speed|Intellect) Pool", text)
        wounds = re.findall(r"(\w+) (?:more |additional )?(minor|moderate|major) wounds?", text) if "Able to take" in text or "more minor wound than" in text else []
        freely = re.fullmatch(r"Freely use (.*) (weapons|armor)", text)
        shifts = re.fullmatch(r"(\w+) power shifts", text)
        genre_ability = re.match(r"At tier 3 and tier 6, choose an", text)
        pool_choice = re.fullmatch(r"\+(\d+) to your (\w+) or (\w+) Pool", text)
        superheroics = re.fullmatch(r"Add \+(\d+) to the Pool you choose for your Superheroics ability", text)
        weapon = re.match(r"Gain (\w+) weapons? of your choice", text)
        if pool:
            changes.setdefault("pools", {})[pool[2].lower()] = int(pool[1])
        elif pool_choice:
            changes["choosePool"] = {"points": int(pool_choice[1]), "from": [pool_choice[2].lower(), pool_choice[3].lower()]}
        elif superheroics:
            changes["choosePool"] = {"points": int(superheroics[1]), "from": [stat.lower() for stat in STATS]}
        elif wounds or "more minor wound than" in text:
            changes["wounds"] = {severity: NUMBERS[number] for number, severity in wounds} or {"minor": 1}
        elif text == "Add +1 Edge in Pool of your choice":
            changes["edge"] = 1
        elif freely and re.fullmatch(r"(all|light|medium|heavy|and|,| )+", freely[1]):
            # "All weapons", but also "all light and medium weapons"
            kinds = re.findall(r"light|medium|heavy", freely[1]) or ["light", "medium", "heavy"]
            part = "Weapon" if freely[2] == "weapons" else "Armor"
            # The same names as in system.settings.combat.freelyUse
            changes.setdefault("freelyUse", []).extend(k + part for k in kinds if k + part != "lightWeapon")
        elif weapon:
            changes["chooseWeapon"] = NUMBERS[weapon[1]]
        elif shifts:
            changes["powerShifts"] = NUMBERS[shifts[1].lower()]
        elif text.startswith("One ability from the Origin Superhero"):
            changes["originAbilities"] = {"choose": 1, "from": [uuid("genre-abilities", "Origin Superhero Abilities")]}
        elif genre_ability:
            lists = [uuid("genre-abilities", name) for name, *_ in GENRE_ABILITIES[:2] if name in text]
            changes["genreAbilities"] = {"tiers": [3, 6], "from": lists}
        elif text.startswith("At tier 1, you gain"):
            continue
        else:
            changes.setdefault("other", []).append(text)


def convert_types(document):
    entries = {}
    repeated = defaultdict(list)
    for chapter, genres in TYPE_CHAPTERS.items():
        start = find(document, chapter, ("Heading2",))
        paragraphs = section(document, start, ("Heading1", "Heading2"))
        for i, p in enumerate(paragraphs):
            if p.style != "Heading3":
                continue
            text = section(paragraphs, i, HEADINGS)
            if text and text[0].text.startswith("The stats for"):
                repeated[p.text.split(" (")[0]] += genres
            elif any(q.text == "At tier 1, you gain the following abilities:" for q in text):
                entries[p.text] = convert_type(p.text, text, genres)
    # The genres are only complete after reading all chapters
    for entry in entries.values():
        entry.genres += repeated[entry.name]
        for ability in entry.abilities:
            ability.genres = entry.genres
    return list(entries.values())


def convert_type(name, paragraphs, genres):
    entry = Entry("types", name, genres)
    abilities = next(i for i, p in enumerate(paragraphs) if p.text == "At tier 1, you gain the following abilities:") + 1
    bundle = next((i for i, p in enumerate(paragraphs) if p.text.endswith("Equipment Bundle") and p.style == "TypeHeaders"), len(paragraphs))
    benefits = next(i for i, p in enumerate(paragraphs) if p.text == "You gain all of the following benefits:")
    read_benefits(entry, paragraphs[benefits:abilities])
    entry.parts += paragraphs[:abilities]
    entry.add_abilities(paragraphs[abilities:bundle], 1)
    entry.bundle = paragraphs[bundle:]
    return entry


def convert_foci(document):
    genres = list_genres(document, FOCUS_LISTS)
    start = find(document, "Foci List", ("H2",))
    names = [p.text for p in section(document, start, ("Heading3",))]
    entries = []
    for name in names:
        paragraphs = section(document, find(document, name, ("Heading3",), start), HEADINGS)
        entry = Entry("foci", name, genres[name.lower()])
        # Two abilities at the first tier, then one for each new tier
        entry.changes["choose"] = {"first": 2, "later": 1}
        entry.flowchart = FLOWCHARTS[name]
        headers = [i for i, p in enumerate(paragraphs) if p.style == "TypeHeaders"]
        entry.parts += paragraphs[:headers[0]]
        for p in paragraphs[:headers[0]]:
            if p.text.startswith("Additional equipment: "):
                entry.changes["other"] = [p.text]
        for i, end in zip(headers, headers[1:] + [len(paragraphs)]):
            tier = re.fullmatch(r"Tier (\d)", paragraphs[i].text)
            if tier:
                entry.parts.append(paragraphs[i])
                entry.add_abilities(paragraphs[i + 1:end], int(tier[1]))
            else:
                entry.parts += paragraphs[i:end]
        if name == "Strikes With Mystic Might":
            source = find(document, "Mystic Source", ("Heading3",), start)
            entry.parts += [document[source], *section(document, source, HEADINGS)]
        entries.append(entry)
    return entries


def convert_descriptors(document, skills):
    start = find(document, "Descriptors List", ("TOCHeading",))
    names = [p.text for p in section(document, start, ("Heading3",))]
    entries = []
    for name in names:
        paragraphs = section(document, find(document, name, ("Heading3",), start), HEADINGS)
        entries.append(convert_characteristics("descriptors", name, paragraphs, [], skills))
    return entries


def convert_species(document, skills):
    genres = list_genres(document, SPECIES_LISTS)
    # The document only mentions humans for the other genres
    genres["human"] = GENRES
    entries = {}
    fantasy = section(document, find(document, "Fantasy Species", ("Heading3",)), HEADINGS)
    start = find(document, "Science Fiction Species", ("Heading3",))
    names = {p.text for p in section(document, start, HEADINGS)}
    headings = [(fantasy, i, ("TypeHeaders",)) for i, p in enumerate(fantasy) if p.style == "TypeHeaders"]
    headings += [(document, find(document, name, ("Heading3",), start + 1), HEADINGS) for name in sorted(names)]
    for paragraphs, i, styles in headings:
        name = paragraphs[i].text
        text = section(paragraphs, i, styles)
        if name in entries:
            # Humans are in both lists, with the same characteristics
            continue
        entries[name] = convert_characteristics("species", name, text, genres[name.lower()], skills)
    return list(entries.values())


def convert_characteristics(pack, name, paragraphs, genres, skills):
    """Descriptors and species have a text and a list of characteristics."""
    entry = Entry(pack, name, genres)
    read_benefits(entry, paragraphs)
    # Descriptors offer a choice of skills
    others = entry.changes.pop("other", [])
    for text in others:
        found = find_skills(text, skills) if re.match(r"(You (are )?)?[Tt]rained in", text) else []
        if found:
            # There is always one skill, or a choice of one
            entry.changes.setdefault("skills", []).append({"choose": 1, "from": [uuid("skills", s) for s in found], "text": text})
        else:
            entry.changes.setdefault("other", []).append(text)
    entry.parts = paragraphs
    for p in paragraphs:
        if p.is_item and "rained in" in p.text:
            for skill in find_skills(p.text, skills):
                p.html = re.sub(rf"\b{skill}\b(?![^[]*\])", lambda m: link("skills", skill, m[0]), p.html, count=1, flags=re.IGNORECASE)
    return entry


def find_skills(text, skills):
    found = []
    for skill in sorted(skills, key=len, reverse=True):
        match = re.search(rf"\b{skill}\b", text, re.IGNORECASE)
        if match:
            found.append((match.start(), skill))
            text = text[:match.start()] + "_" * len(skill) + text[match.end():]
    return [skill for _, skill in sorted(found)]


def convert_genre_abilities(document):
    entries = []
    for name, first, last, genres in GENRE_ABILITIES:
        entry = Entry("genre-abilities", name, genres)
        start = find(document, first, ("Heading2",))
        end = find(document, last, ("Heading2", "Heading3"), start)
        paragraphs = document[start + 1:end]
        if not any(p.style == "Heading3" for p in paragraphs):
            entry.add_abilities(paragraphs, 1)
        else:
            tiers = [i for i, p in enumerate(paragraphs) if p.style == "Heading3"]
            entry.parts += paragraphs[:tiers[0]]
            for i, end, tier in zip(tiers, tiers[1:] + [len(paragraphs)], (3, 6)):
                entry.parts.append(paragraphs[i])
                entry.add_abilities(paragraphs[i + 1:end], tier)
        entries.append(entry)
    # The superhero types refer to these rules
    shifts = Entry("genre-abilities", "Power Shifts", ["superheroes"])
    start = find(document, "Power Shifts", ("Heading2",))
    shifts.parts += document[start + 1:find(document, "Superhero Types", ("Heading3",), start)]
    return [*entries, shifts]


# Items

# The Pool that is usually used for a skill; Intellect for all skills that aren't listed.
# The rules only name it for Athletics, Gymnastics, and Defending. The others are suggestions.
SKILL_POOLS = {
    "Might": ("Athletics", "Mining", "Woodcutting"),
    "Speed": (
        "Driving", "Gymnastics", "Initiative", "Lockpicking", "Pickpocketing", "Piloting", "Piloting spacecraft",
        "Riding", "Stealth", "Zero-G fluency",
    ),
    # Depends on the task, so the player chooses
    "Pool": (
        "Attacking", "Crafting", "Defending", "Disarming traps", "Escaping", "Farming", "Firefighting", "Gunnery",
        "Heavy equipment operation", "Performance", "Skilled trade",
    ),
}


def convert_skills(document):
    """Write the skills and return their names."""
    genres = list_genres(document, SKILL_LISTS)
    paragraphs = section(document, find(document, "Master Skill List", ("H2",)), ("Heading1",))
    skills = []
    for p in paragraphs:
        match = re.match(r"([A-Z][^:.]*?)(?: \((tier.restricted)\))?: ", p.text) if p.style == "BodyText" else None
        if match:
            skills.append((match[1], match[2], [p]))
        elif skills:
            skills[-1][2].append(p)
    pools = {name: pool for pool, names in SKILL_POOLS.items() for name in names}
    for name, restricted, text in skills:
        description = re.sub(r"^(?:<[^>]+>)*[^:]*:(?:\s*</[^>]+>)*\s*", "", text[0].html)
        description = f"<p>{description}</p>" + to_html(text[1:])
        if restricted:
            description = "<p><em>Tier restricted</em></p>" + description
        # Some names are cut off in the lists
        found = [genre for key, value in genres.items() if key == name.lower() or len(key) > 10 and name.lower().startswith(key) and len(name) - len(key) == 1 for genre in value]
        write("skills", name, {
            "type": "skill",
            "img": foundry_icon("skills", name),
            "system": {
                "description": description,
                "basic": {"rating": "Trained"},
                "settings": {
                    "rollButton": {"pool": pools.pop(name, "Intellect")},
                    "general": {"initiative": name == "Initiative", "defense": "treatment" if name == "Healing" else ""},
                },
            },
        }, found or GENRES)
    assert not pools, f"unknown skills: {list(pools)}"
    return [name for name, *_ in skills]


def genre_names(name, paragraphs):
    """Names of a manifest cypher, from a line such as "Genre Items: scroll of web (fantasy); restraint grenade (sci-fi)"."""
    text = next(p.text for p in paragraphs if p.text.startswith("Genre Items: ")).removeprefix("Genre Items: ")
    fantasy, science_fiction = re.fullmatch(r"(.*) \(fantasy\); (.*) \(sci-fi\)", text).groups()
    return {"standard": name, "fantasy": title_case(fantasy), "scienceFiction": title_case(science_fiction)}


def title_case(text):
    # Only the first name if there are several
    words = text.split(", ")[0].split(" ")
    small = ("a", "an", "and", "for", "from", "in", "of", "on", "the", "to", "with")
    words = [word if word in small and i > 0 else word[0].upper() + word[1:] for i, word in enumerate(words)]
    return re.sub(r"-[a-z]", lambda m: m[0].upper(), " ".join(words))


def convert_cyphers(document):
    # Power levels of manifest cyphers
    powers = {}
    for power in ("Low", "Medium", "Advanced", "High", "Ultra"):
        for p in section(document, find(document, f"{power}-Power Manifest Cyphers", ("Heading3",)), HEADINGS):
            powers[p.text.lower()] = power
    chapters = (
        ("Cypher Descriptions", "Cyphers", "4", 1, GENRES),
        ("Manifest Cypher Descriptions", "Manifest Cyphers", "6", 2, MANIFEST_CYPHER_GENRES),
        ("Power Boost Cypher Descriptions", "Power Boost Cyphers", "4", 0, ["superheroes"]),
    )
    written = set()
    for heading, folder, level, kind, genres in chapters:
        paragraphs = section(document, find(document, heading, ("Heading3",)), HEADINGS)
        for i, p in enumerate(paragraphs):
            if p.style != "TypeHeaders":
                continue
            text = section(paragraphs, i, ("TypeHeaders",))
            # The names for the genres are in the flags
            description = to_html([part for part in text if not part.text.startswith("Genre Items: ")])
            icons = FOUNDRY_ICONS["cyphers"][p.text]
            flags = {}
            if kind == 2:
                icons = {style: f"icons/{icon}.webp" for style, icon in icons.items()}
                flags = {"names": genre_names(p.text, text), "icons": icons}
            if kind == 0:
                flags["cypherKind"] = "powerBoost"
            elif kind == 1 and p.text in NONSTANDARD_CYPHERS:
                flags["cypherKind"] = "nonstandard"
            power = powers.get(p.text.lower())
            # The power of a teleporter depends on its kind, which is part of the text
            if kind == 2 and power:
                flags["power"] = power.lower()
                description += f"<p><strong>Power:</strong> {power}</p>"
            name = p.text if p.text not in written else f"{p.text} ({folder.removesuffix(' Cyphers')})"
            written.add(name)
            write("cyphers", name, {
                "type": "cypher",
                "img": icons["standard"] if kind == 2 else f"icons/{icons}.webp",
                "folder": folder,
                "system": {"description": description, "basic": {"level": level, "type": [kind, 0]}},
            }, genres, **flags)


def convert_equipment(document):
    """Write the equipment and return the names of the items for each genre."""
    rows = []
    for chapter, genres in EQUIPMENT_CHAPTERS.items():
        price = None
        for p in section(document, find(document, chapter, ("Heading2",)), ("Heading1", "Heading2")):
            if p.style == "Heading3":
                price = PRICES.get(p.text)
            elif price and p.cell and p.cell[1] > 0 and p.cell[2] == 0:
                rows.append({"chapter": chapter, "name": p.text, "note": "", "price": price, "genres": genres, "cell": p.cell})
            elif price and p.cell and p.cell[1] > 0:
                rows[-1]["note"] = p.text
    versions = defaultdict(lambda: defaultdict(list))
    for row in rows:
        if row["name"].endswith("*"):
            # Only for settings with fantastic technology
            row["name"] = row["name"].rstrip("*")
            row["note"] += ("; " if row["note"] else "") + "fantastic-level technology"
            row["genres"] = ["space-opera"]
        row["name"] = re.sub(r"^Knife, simple$", "Knife (simple)", row["name"])
        note = re.sub(r"\W+", "", row["note"].lower()).replace("ammofor", "ammunitionfor")
        versions[row["name"]][note, row["price"]].append(row)
    names = defaultdict(dict)
    for name, groups in versions.items():
        groups = sorted(groups.values(), key=len, reverse=True)
        labels = [EQUIPMENT_LABELS[group[0]["chapter"]] for group in groups]
        for number, group in enumerate(groups):
            row = group[0]
            item_name = name
            if number > 0:
                label = labels[number] if labels.count(labels[number]) == 1 else f"{labels[number]}, {row['price']}"
                item_name = f"{name} ({label})"
            write_equipment(item_name, row, [genre for r in group for genre in r["genres"]])
            for r in group:
                names[r["chapter"]].setdefault(name, item_name)
    return names


def equipment_icon(name):
    """Icon from Foundry. An item for one genre, such as "Rope (Fantasy)", can use the icon of "Rope"."""
    icons = FOUNDRY_ICONS["equipment"]
    icon = icons.get(name) or icons[re.sub(r" \([^()]*\)$", "", name)]
    return f"icons/{icon}.webp"


def write_equipment(name, row, genres):
    note = row["note"]
    system = {"description": f"<p>{html.escape(note, quote=False)}</p>" if note else "", "price": {"category": row["price"]}}
    kind = re.match(r"(light|medium|heavy) (weapon|armor)|can block wounds|explosive weapon", note.lower())
    details = [part.strip() for part in re.split(r"[,;] ", note)[1:]]
    if kind and kind[2] == "weapon" or kind and kind[0] == "explosive weapon":
        damage, steps = WEAPONS.get(kind[0], (0, 0))
        special = re.search(r"(\d+) damage", note)
        if special and "ignores" not in note:
            damage = int(special[1])
        if "inflicts no damage" in note:
            damage = 0
        weapon_range = next((d for d in details if re.search(r"\brange\b", d)), "")
        if kind[0] == "explosive weapon":
            weapon_range = "short range"
        details = [d for d in details if d != weapon_range]
        data = {"type": "attack", "folder": "Weapons"}
        system["basic"] = {
            "type": kind[0] if kind[2] else "special ability",
            "damage": damage, "modifier": "eased", "steps": steps, "range": weapon_range, "notes": ", ".join(details),
        }
        # Physical ranged attacks are Speed actions. Melee weapons that can be thrown keep the default.
        if weapon_range and "thrown" not in weapon_range:
            system["settings"] = {"rollButton": {"pool": "Speed"}}
    elif kind:
        data = {"type": "armor", "folder": "Armor"}
        system["basic"] = {"type": kind[0] if kind[2] else "shield", "notes": ", ".join(details)}
    else:
        data = {"type": "equipment", "folder": "Other Equipment"}
    write("equipment", name, {**data, "img": equipment_icon(name), "system": system}, genres)


def link_equipment(entry, equipment):
    """Link the items of the equipment bundle of a type."""
    chapters = [chapter for chapter, genres in EQUIPMENT_CHAPTERS.items() if set(genres) & set(entry.genres)]
    names = {}
    for chapter in chapters:
        names = {**equipment[chapter], **names}
    content = to_html(entry.bundle)
    found = []
    for name in sorted(names, key=len, reverse=True):
        words = re.sub(r" \(.*\)$", "", name)
        content, count = re.subn(rf"\b{re.escape(words)}\b(?![^[]*\])(?![^{{]*\}})", lambda m: link("equipment", names[name], m[0]), content, count=1, flags=re.IGNORECASE)
        if count:
            found.append(uuid("equipment", names[name]))
    entry.changes["equipmentBundle"] = found
    entry.parts.append(content)


def main():
    document = read_document(sys.argv[1])
    shutil.rmtree(SOURCE, ignore_errors=True)
    skills = convert_skills(document)
    convert_cyphers(document)
    equipment = convert_equipment(document)
    entries = convert_types(document)
    for entry in entries:
        if entry.bundle:
            link_equipment(entry, equipment)
    entries += convert_foci(document) + convert_descriptors(document, skills) + convert_species(document, skills)
    entries += convert_genre_abilities(document)
    write_abilities([ability for entry in entries for ability in entry.abilities])
    for entry in entries:
        entry.write()
    for folder in sorted(SOURCE.iterdir()):
        print(f"{folder.name}: {len(list(folder.iterdir()))}")


if __name__ == "__main__":
    main()
