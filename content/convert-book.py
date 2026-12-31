"""Convert the rules in the Cypher Reference Document (.docx) to the pages in content/source/book.

Usage: python3 -I content/convert-book.py path/to/CypherReferenceDocument.docx

Run convert.py first. Types, foci, abilities, cyphers, and so on have their own compendiums, so the book links to them
instead of repeating their text. At the end, the script lists every paragraph that is in neither of them.
"""

import html
import importlib.util
import json
import re
import shutil
import sys
import zipfile
from datetime import date
from pathlib import Path

CONTENT = Path(__file__).parent
SOURCE = CONTENT / "source"
BOOK = SOURCE / "book"
spec = importlib.util.spec_from_file_location("convert", CONTENT / "convert.py")
convert = importlib.util.module_from_spec(spec)
spec.loader.exec_module(convert)

BOOK_NAME = "Cypher Reference Document"
BOOK_ID = convert.make_id("book")

# Chapters in the order in which they are read, instead of the order of the document. Each has its main headings.
CHAPTERS = {
    "Rules of the Game": ["Rules of the Game"],
    "Creating a Character": [
        "Creating Your Character", "The Core Character", "Skills", "Descriptors", "Foci",
        "Genre Character Abilities from Types and Foci",
    ],
    "Genres": ["The Real World Genre", "Fantasy Genre", "Science Fiction Genre", "Superheroes Genre"],
    "Equipment and Cyphers": ["Equipment", "Cyphers"],
    "Advancement": ["Advancing Your Character"],
    "About": ["Credits"],
}
RENAMED = {"Rules of the Game": "How to Play", "Credits": "Credits and License"}
# Smaller headings of the document that are long enough for their own page
EXTRA_PAGES = ["GM Intrusions", "Player Intrusions", "Glossary of Game Terms", "Example Cyphers"]
# Short sections that stay on the page before them
MERGED = {
    "Creating Your Character": None,  # all
    "Foci": None,
    "Superheroes Genre": ["Playing a Superhero Character"],
    "Equipment": ["Currency and Prices", "Price Categories", "Armor", "Weapons", "Miscellaneous Items and Services", "Cyphers", "Artifacts"],
    "Cyphers": ["Use Them and Replace Them", "Cypher Limit"],
    "Rules of the Game": ["Retrying a Task After Failure", "Cooperative Actions", "Crafting, Building, and Repairing", "Guarding", "Interacting With NPCs"],
}
# The abilities below these headings are only listed
ABILITY_LISTS = [
    "Mid-Tier Fantasy Abilities", "High-Tier Fantasy Abilities", "Mid-Tier Science Fiction Abilities",
    "High-Tier Science Fiction Abilities", "Origin Superhero Abilities",
]
# Mistakes in the lists of the document
CORRECTIONS = {"Pickpocketin": "Pickpocketing", "Heavy equipment operatio": "Heavy equipment operation"}
# Types whose name is also a normal word
AMBIGUOUS_TYPES = {"Heavy", "Noble", "Pilot", "Survivor", "Tech", "Tender"}
# Other words that link to a page or a heading, once on each page
RULES = {
    "GM intrusion": "GM Intrusions", "GM intrusions": "GM Intrusions", "player intrusion": "Player Intrusions", "player intrusions": "Player Intrusions",
    "target number": "Taking Action", "initiative roll": "Actions and Initiative", "defense roll": "Defending", "defense rolls": "Defending",
    "block roll": "Defending", "dodge roll": "Defending", "recovery": "Recoveries", "recoveries": "Recoveries", "treat a wound": "Healing Wounds",
    "area attack": "Area Attacks", "area attacks": "Area Attacks", "follower": "Followers", "followers": "Followers",
    "power shift": "Power Shifts", "power shifts": "Power Shifts", "manifest cypher": "Manifest Cyphers", "manifest cyphers": "Manifest Cyphers",
    "power boost cypher": "Power Boost Cyphers", "power boost cyphers": "Power Boost Cyphers", "resource points": "Resource Points",
    "resource point": "Resource Points", "experience points": "Earning XP", "price category": "Equipment", "genre ability": "Genre Character Abilities from Types and Foci",
}
# Explained when the mouse is over them, once on each page
TERMS = {
    "asset": "ASSET", "assets": "ASSET", "Edge": "EDGE", "Effort": "EFFORT", "inability": "INABILITY",
    "freely use": "FREELY USE", "extra action": "EXTRA ACTION", "specialized": "SPECIALIZED", "expert": "EXPERT",
    "trained": "TRAINED", "eased": "EASE", "eases": "EASE", "hindered": "HINDER", "hinders": "HINDER",
}
# Instead of the credits in the document, which are about the publisher and its other products
DESIGNERS = "Monte Cook, Bruce R. Cordell, Sean K. Reynolds"

LICENSE = (
    "<p><strong>Design and development:</strong> " + DESIGNERS + "</p>"
    "<h2>License</h2><p>Compatible with Cypher.</p><p>This product is an independent production and is not affiliated with Monte Cook Games, LLC. "
    "It is published under the Cypher Open License, found at <a href=\"https://col.montecookgames.com\">https://col.montecookgames.com</a>. "
    "CYPHER and its logo are trademarks of Monte Cook Games, LLC in the U.S.A. and other countries. All Monte Cook Games characters and character names, "
    "and the distinctive likenesses thereof, are trademarks of Monte Cook Games, LLC.</p>"
    "<p>The text comes from the Cypher Reference Document by Monte Cook Games. The chapters are in a different order, and lists link to the compendiums.</p>"
)
TOP = ("Heading1", "Heading2", "Heading3", "H2", "TOCHeading")
LINK_OR_TAG = re.compile(r"(@UUID\[[^\]]*\]\{[^}]*\}|<[^>]*>)")


# Entries of the compendiums

def key(name):
    name = re.sub(r"\s*\((tier.restricted|rank[^)]*|from [^)]*)\)", "", CORRECTIONS.get(name, name), flags=re.IGNORECASE)
    return re.sub(r"\W+", " ", name.replace("’", "")).strip().lower()


def read_entries():
    entries, text = {}, ""
    for folder in SOURCE.iterdir():
        if folder.name in ("book", "older-creatures"):
            continue
        entries[folder.name] = {}
        for file in sorted(folder.iterdir()):
            data = json.loads(file.read_text(encoding="utf-8"))
            entries[folder.name][key(data["name"])] = data["name"]
            text += json.dumps(data, ensure_ascii=False)
    return entries, text


ENTRIES, ENTRY_TEXT = read_entries()


def link_to(pack, name, label=None):
    return convert.link(pack, ENTRIES[pack][key(name)], label or CORRECTIONS.get(name, name))


# Pages

class Page:
    def __init__(self, name, chapter, level):
        self.name = RENAMED.get(name, name)
        self.id = convert.make_id(f"book/{self.name}")
        self.chapter = chapter
        self.level = level
        self.paragraphs = []
        self.content = ""

    def link(self, label, heading=""):
        anchor = "#" + slug(heading) if heading else ""
        return f"@UUID[Compendium.cyphersystem.new-cypher-book.JournalEntry.{BOOK_ID}.JournalEntryPage.{self.id}{anchor}]{{{label}}}"


def slug(heading):
    """Same as JournalEntryPage.slugifyHeading"""
    return re.sub(r"[-\s]+", "-", re.sub(r"[^a-z0-9\s-]", "", heading.lower())).strip("-")[:64]


def split_pages(document):
    pages = []
    for chapter, headings in CHAPTERS.items():
        for heading in headings:
            start = convert.find(document, heading, ("Heading1",))
            merged = MERGED.get(heading, [])
            page = Page(heading, chapter, 1)
            pages.append(page)
            for p in convert.section(document, start, ("Heading1",)):
                is_section = p.style == "Heading2" and merged is not None and p.text not in merged
                if is_section or p.text in EXTRA_PAGES and p.style in TOP:
                    # The only main heading of a chapter isn't above the others, but the first of them
                    page = Page(p.text, chapter, 2 if len(headings) > 1 else 1)
                    pages.append(page)
                else:
                    page.paragraphs.append(p)
    return pages


def without_entries(paragraphs, page):
    """Leave out the descriptions of types, foci, cyphers, and so on. Abilities become a list of links."""
    output, i = [], 0
    in_abilities = page.name in ABILITY_LISTS
    while i < len(paragraphs):
        p = paragraphs[i]
        if p.style in TOP:
            in_abilities = p.text in ABILITY_LISTS
        name = re.match(r"<strong>([^:(]+?)\s*(?:\([^)]*\)\s*)*:", p.html)
        if in_abilities and p.style not in TOP:
            if name and key(html.unescape(name[1])) in ENTRIES["abilities"]:
                output.append(ListItem("abilities", html.unescape(name[1])))
            i += 1
        elif page.name == "Skills" and name and key(name[1]) in ENTRIES["skills"]:
            return output
        elif p.style in ("Heading3", "TypeHeaders") and any(key(p.text) in ENTRIES[pack] for pack in ("types", "species", "descriptors", "foci", "cyphers")):
            ends = TOP if p.style == "Heading3" else (*TOP, "TypeHeaders")
            i += 1
            while i < len(paragraphs) and paragraphs[i].style not in ends:
                i += 1
        else:
            output.append(p)
            i += 1
    # Headings whose whole content is gone
    return [p for n, p in enumerate(output) if not (
        isinstance(p, convert.Paragraph) and p.text.endswith("Descriptions") and p.style == "Heading3"
        and (n + 1 == len(output) or output[n + 1].style in TOP))]


class ListItem:
    style, cell, is_item = "", None, False

    def __init__(self, pack, name):
        self.pack, self.text, self.html = pack, name, ""


# Text

def find_list(paragraphs, start):
    """A list of names, such as the suggested foci of a genre. Returns its pack and its end."""
    if start >= len(paragraphs) or paragraphs[start].text.endswith(" Types"):
        return None, start
    if isinstance(paragraphs[start], ListItem):
        end = start
        while end < len(paragraphs) and isinstance(paragraphs[end], ListItem):
            end += 1
        return paragraphs[start].pack, end
    style = paragraphs[start].style
    end = start
    while end < len(paragraphs) and paragraphs[end].style == style and not paragraphs[end].cell and not paragraphs[end].is_item and len(paragraphs[end].text) < 45 and "<strong>" not in paragraphs[end].html and not (end > start and paragraphs[end].text.endswith(" Types")):
        end += 1
    names = [key(p.text) for p in paragraphs[start:end]]
    if len(names) < 3 or style in TOP:
        return None, start
    pack = max(ENTRIES, key=lambda pack: sum(name in ENTRIES[pack] for name in names))
    return (pack, end) if sum(name in ENTRIES[pack] for name in names) > 0.7 * len(names) else (None, start)


def list_html(pack, paragraphs):
    names = [p.text for p in paragraphs if key(p.text) in ENTRIES[pack]]
    # Headings of a table
    others = [p.text for p in paragraphs if p.text not in names and p.text not in ("Species", "Foci")]
    for name in others:
        print(f"Not a link: {name} ({pack})")
    items = [link_to(pack, name) for name in names] + [html.escape(name, quote=False) for name in others]
    return '<ul class="cypher-book-list">' + "".join(f"<li>{item}</li>" for item in items) + "</ul>"


def table_html(paragraphs, page):
    """Link the names in tables of equipment and cyphers"""
    label = convert.EQUIPMENT_LABELS.get(page.name)
    for p in paragraphs:
        name = p.text
        if label and p.cell[2] == 0 and p.cell[1] > 0:
            for option in (f"{name} ({label})", name):
                if key(option) in ENTRIES["equipment"]:
                    p.html = link_to("equipment", option, name)
                    break
        elif page.chapter == "Equipment and Cyphers" and p.cell[2] == 1 and p.cell[1] > 0 and key(name) in ENTRIES["cyphers"]:
            p.html = link_to("cyphers", name)
    table = without_empty_columns(convert.table_html(paragraphs))
    # Without a heading, the first row is like the others: only its first words are bold
    return re.sub(r"^<table><tr><th>(<strong>[^<]*</strong>[^<]+)</th></tr>", r"<table><tr><td>\1</td></tr>", table)


def without_empty_columns(table):
    """The document has columns for page numbers and icons, which are empty"""
    rows = [re.findall(r"<t[hd]>.*?</t[hd]>", row) for row in re.findall(r"<tr>(.*?)</tr>", table)]
    used = [i for i in range(len(rows[0])) if any(i < len(row) and re.sub("<[^>]*>", "", row[i]) for row in rows[1:])]
    if len(used) == len(rows[0]) or len({len(row) for row in rows}) > 1:
        return table
    return "<table>" + "".join("<tr>" + "".join(row[i] for i in used) + "</tr>" for row in rows) + "</table>"


def page_html(page):
    paragraphs = without_entries(page.paragraphs, page)
    has_sections = any(p.style == "Heading2" for p in paragraphs)
    output, i, below = "", 0, 0
    while i < len(paragraphs):
        p = paragraphs[i]
        pack, end = find_list(paragraphs, i)
        if pack:
            output += list_html(pack, paragraphs[i:end])
            i = end
        elif p.style in ("Heading2", "H2"):
            output, below = output + heading_html(p, 2), 2
            i += 1
        elif p.style in ("Heading3", "TOCHeading"):
            below = 3 if has_sections else 2
            output += heading_html(p, below)
            i += 1
        elif p.style in ("TypeHeaders", "Heading4"):
            output += heading_html(p, min((below or 1) + 1, 4))
            i += 1
        elif is_list_title(paragraphs, i):
            output += heading_html(p, min((below or 1) + 1, 4))
            i += 1
        elif p.text == "Tier Skill":
            rows = []
            while i + 1 < len(paragraphs) and (row := re.match(r"(\d) (You .*)", paragraphs[i + 1].html)):
                rows.append(row.groups())
                i += 1
            output += "<table><tr><th>Tier</th><th>Skill</th></tr>" + "".join(f"<tr><td>{tier}</td><td>{text}</td></tr>" for tier, text in rows) + "</table>"
            i += 1
        else:
            # Paragraphs of the same kind belong together, but not a note and the title of a list after it
            kind = convert.block_kind(p)
            end = i + 1
            while end < len(paragraphs) and kind and convert.block_kind(paragraphs[end]) == kind and not find_list(paragraphs, end)[0] and not is_list_title(paragraphs, end) and paragraphs[end].text != "Tier Skill":
                end += 1
            output += table_html(paragraphs[i:end], page) if p.cell else convert.to_html(paragraphs[i:end])
            i = end
    return output


def is_list_title(paragraphs, i):
    p = paragraphs[i]
    if p.text.endswith(" Types") and p.style == "BodyText":
        return bool(find_list(paragraphs, i + 1)[0])
    if p.style != "Callout" or not re.fullmatch(r"<strong>[^<]*</strong>", p.html):
        return False
    return any(n < len(paragraphs) and find_list(paragraphs, n)[0] for n in (i + 1, i + 2)) or paragraphs[i + 1].text == "Tier Skill"


def heading_html(p, level):
    return f"<h{level}>{html.escape(p.text, quote=False)}</h{level}>"


# Links and explanations in the text

def replace_once(content, names, replace, same=lambda target: target):
    """Replace the first time that a name is in normal text, but not in a heading, a link, or a table."""
    if not names:
        return content
    pattern = re.compile(r"(?<![\w’-])(" + "|".join(re.escape(name) for name in sorted(names, key=len, reverse=True)) + r")(?![\w’-])")
    found, inside, output = set(), 0, []
    for part in LINK_OR_TAG.split(content):
        if re.match(r"<(h\d|table|a|span)\b", part):
            inside += 1
        elif re.match(r"</(h\d|table|a|span)>", part):
            inside -= 1
        elif not LINK_OR_TAG.fullmatch(part) and not inside:
            def change(match):
                target = names[match[1]]
                if same(target) in found:
                    return match[0]
                found.add(same(target))
                return replace(match[1], target)
            part = pattern.sub(change, part)
        output.append(part)
    return "".join(output)


def add_links(pages):
    names = {}
    for pack in ("abilities", "foci", "types"):
        for name in ENTRIES[pack].values():
            is_clear = " " in name if pack != "types" else name not in AMBIGUOUS_TYPES
            if is_clear and "(" not in name:
                names[name] = convert.link(pack, name)
    for page in pages:
        for heading in re.findall(r"<h[23]>(.*?)</h[23]>", page.content):
            # A normal phrase at the start of a sentence isn't a link
            if len(heading.split()) > 1 and heading not in names and sum(f"<h2>{heading}</h2>" in p.content or f"<h3>{heading}</h3>" in p.content for p in pages) == 1:
                names[heading] = page.link(heading, html.unescape(heading))
    for page in pages:
        name = html.escape(page.name, quote=False)
        # The document also has this name where it only means the real world
        if len(name.split()) > 1 and name != "The Real World Genre":
            names[name] = page.link(name)
    for words, title in RULES.items():
        names[words] = next(page for page in pages if page.name == title).link(words)
    for page in pages:
        others = {name: target for name, target in names.items() if page.id not in target}
        page.content = replace_once(page.content, others, lambda text, target: re.sub(r"\{.*\}$", "{" + text + "}", target), lambda target: target.split("{")[0])


def add_terms(pages):
    glossary = next(page for page in pages if page.name == "Glossary of Game Terms")
    texts = {match[1]: match[2] for p in glossary.paragraphs if (match := re.match(r"([A-Z ]+): (.*)", p.text))}
    for page in pages:
        if page is not glossary and page.chapter != "About":
            page.content = replace_once(page.content, TERMS, lambda text, term: f'<span class="cypher-book-term" data-tooltip="{html.escape(texts[term])}">{text}</span>')


# Output

def make_cover(path):
    """The first page, which isn't in any chapter. The sheet adds the logo."""
    # The document has no version number, only the day it was last changed
    properties = zipfile.ZipFile(path).read("docProps/core.xml").decode()
    day = date.fromisoformat(re.search(r"<dcterms:modified[^>]*>(\d{4}-\d\d-\d\d)", properties)[1])
    page = Page("Cover", "", 1)
    page.content = (
        f'<p class="cypher-book-title">{BOOK_NAME}</p>'
        f'<p class="cypher-book-version">Version of {day:%B} {day.day}, {day.year}</p>'
        f'<p class="cypher-book-credits"><span>Design and development</span> {DESIGNERS}</p>'
    )
    return page


def check_text(pages, document):
    """List all paragraphs that are neither in the book nor in another compendium"""
    simple = lambda text: re.sub(r"\W+", "", text).lower()
    strip = lambda text: re.sub(r"@UUID\[[^\]]*\]\{([^}]*)\}", r"\1", re.sub(r"<[^>]*>", "", text.replace('\\"', '"')))
    book = simple(html.unescape("".join(strip(page.content) + page.name for page in pages)))
    others = simple(html.unescape(strip(ENTRY_TEXT)))
    # Skills have their name, and cyphers the names of each genre, in their own fields
    in_fields = lambda p: simple(re.sub(r"^[^:]*: ", "", p.text)) in others or p.text.startswith("Genre Items:")
    credits = convert.find(document, "Credits", ("Heading1",))
    missing = [p for p in document[:credits] if p.style not in ("Heading1", "Title") and simple(p.text) not in book and simple(p.text) not in others and not in_fields(p)]
    print(f"{len(missing)} of {len(document)} paragraphs are missing")
    for p in missing:
        print("  ", p.style or "-", "|", p.text[:150])


def main():
    convert.CORRECTIONS["Skillls"] = "Skills"
    document = convert.read_document(sys.argv[1])
    pages = split_pages(document)
    for page in pages:
        page.content = page_html(page)
    pages[-1].content = LICENSE
    check_text(pages, document)
    add_links(pages)
    add_terms(pages)
    pages.insert(0, make_cover(sys.argv[1]))
    shutil.rmtree(BOOK, ignore_errors=True)
    BOOK.mkdir(parents=True)
    for number, page in enumerate(pages):
        data = {"_id": page.id, "book": BOOK_NAME, "bookId": BOOK_ID, "name": page.name, "chapter": page.chapter, "level": page.level, "content": page.content}
        file = f"{number:02} {page.name}".lower()
        (BOOK / (re.sub(r"[^a-z0-9]+", "-", file.replace("’", "")) + ".json")).write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        words = len(re.sub(r"<[^>]*>|@UUID\[[^\]]*\]", " ", page.content).split())
        print(f"{'  ' * page.level}{page.name}: {words} words, {page.content.count('@UUID')} links")


if __name__ == "__main__":
    main()
