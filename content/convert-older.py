"""Create content/source/older-creatures from the older Cypher System Reference Document (2015-2025).

Usage: python3 -I content/convert-older.py path/to/og-csrd.html

The file is the web page https://callmepartario.github.io/og-csrd/. Its page references name the books that the
material was first published in, but all of it is part of the reference document. Notes of the page's editor are left out.
Only creatures in older-creatures.json are converted. That file has what the document doesn't: icons, folders for
creatures from the general rulebook, and the text for the new Cypher.
"""

import hashlib
import json
import re
import shutil
import sys
from html import escape
from html.parser import HTMLParser
from pathlib import Path

CONTENT = Path(__file__).resolve().parent
TARGET = CONTENT / "source" / "older-creatures"

# The folder of creatures from books about a single genre
BOOKS = {
    "Godforsaken": "Fantasy",
    "It's Only Magic": "Modern Magic",
    "The Stars are Fire": "Science Fiction",
    "Stay Alive!": "Horror",
    "Rust and Redemption": "Post-Apocalyptic",
    "We Are All Mad Here": "Fairy Tale",
    "High Noon at Midnight": "Weird West",
}
EDITED = " (edited: wounds instead of damage and the damage track)"
MISPRINTS = {"Say Alive!": "Stay Alive!", "Stay Alive": "Stay Alive!"}

# Beginning of the ids of the lists of creatures in the chapters about genres
GENRE_LISTS = {
    "modern-magic-creatures": "Modern Magic",
    "cyberpunk-creatures": "Cyberpunk",
    "science-fiction-creatures": "Science Fiction",
    "horror-creatures": "Horror",
    "creatures-by-apocalypse": "Post-Apocalyptic",
    "fairy-tale-suggested-additional-creatures": "Fairy Tale",
    "fairy-tale-beasts-and-beings": "Fairy Tale",
    "weird-west-creatures": "Weird West",
}

KEPT_TAGS = {"p", "ul", "ol", "li", "strong", "em", "table", "caption", "thead", "tbody", "tr", "th", "td"}


class Cleaner(HTMLParser):
    """Keep the text and simple tags. The page leaves some tags open, so close them."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.open = []
        self.skipped = 0

    def handle_starttag(self, tag, attrs):
        # Notes of the page's editor
        if tag == "div" and (self.skipped or "og-ed" in dict(attrs).get("class", "").split()):
            self.skipped += 1
        if self.skipped:
            return
        if tag in ("dt", "dd"):
            if tag == "dt":
                self.start("p")
            tag = "strong" if tag == "dt" else "p"
        if tag in ("p", "ul", "ol", "table") and "p" in self.open:
            self.close("p")
        if tag == "li" and "li" in self.open[self.last_list():]:
            self.close("li")
        if tag in KEPT_TAGS:
            self.start(tag)
        # The page has space around these
        if tag == "span":
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag == "div" and self.skipped:
            self.skipped -= 1
            return
        if tag == "span" and not self.skipped:
            self.parts.append(" ")
        tag = {"dt": "strong", "dd": "p"}.get(tag, tag)
        if not self.skipped and tag in self.open:
            self.close(tag)

    def handle_data(self, data):
        if not self.skipped:
            self.parts.append(escape(re.sub(r"\s+", " ", data), quote=False))

    def last_list(self):
        return max([n for n, tag in enumerate(self.open) if tag in ("ul", "ol")], default=0)

    def start(self, tag):
        self.open.append(tag)
        self.parts.append(f"<{tag}>")

    def close(self, tag):
        while self.open:
            last = self.open.pop()
            self.parts.append(f"</{last}>")
            if last == tag:
                return


def clean(html):
    cleaner = Cleaner()
    cleaner.feed(html)
    while cleaner.open:
        cleaner.close(cleaner.open[-1])
    text = re.sub(r"\s+", " ", "".join(cleaner.parts))
    text = re.sub(r" ([,.;:)])", r"\1", text)
    text = re.sub(r"(<strong>[^<:]+)</strong> (Immediate|Short|Long)", r"\1:</strong> \2", text)
    text = re.sub(r"\s+(</?(?:p|ul|ol|li|table|caption|thead|tbody|tr|th|td)>)", r"\1", text)
    text = re.sub(r"(<(?:p|ul|ol|li|table|caption|thead|tbody|tr|th|td)>)\s+", r"\1", text)
    text = re.sub(r"<li><p>((?:(?!</?p>).)*)</p></li>", r"<li>\1</li>", text)
    # Typographic quotes, like in the rest of the content
    text = re.sub(r"(^|[\s(>—])\"", r"\1“", text).replace('"', "”")
    text = re.sub(r"(^|[\s(>—“])'", r"\1‘", text).replace("'", "’")
    return text.replace("<p></p>", "").strip()


def plain(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html)).strip()


def first_number(text, default=0):
    number = re.search(r"\d+", text or "")
    return int(number.group()) if number else default


def severity(damage):
    """Same as severityOfDamage in module/utilities/edition-checklist.js"""
    if damage >= 8:
        return "major"
    return "moderate" if damage >= 4 else "minor"


def top_level_items(html):
    """The entries of the list with Motive, Health, and so on. Some have lists of their own."""
    items = []
    depth = 0
    for part in re.split(r"(</?li>)", html):
        if part == "<li>":
            depth += 1
            if depth == 1:
                items.append("")
                continue
        elif part == "</li>":
            depth -= 1
        if depth > 0:
            items[-1] += part
        elif part not in ("<li>", "</li>"):
            rest = re.sub(r"</?ul>", "", part)
            if rest:
                items.append(rest)
    return items


def read_blocks(page):
    """The part of the page for each creature, by its id. Versions of a creature have smaller headings."""
    start = page.index('id="chapter-22-creatures"')
    chapters = page[start:page.index('id="chapter-24-cyphers"')]
    headings = list(re.finditer(r'<h[1-6][^>]*id="([^"]+)"[^>]*>(.*?)</h[1-6]>', chapters, re.S))
    blocks = {}
    for heading, following in zip(headings, [*headings[1:], None]):
        end = following.start() if following else len(chapters)
        blocks[heading.group(1)] = (heading.group(2), chapters[heading.end():end])
    return blocks


def read_genres(page):
    """The genres of each creature, from the lists in the chapters about genres."""
    headings = list(re.finditer(r'<h[1-6][^>]*id="([^"]+)"', page))
    genres = {}
    for heading, following in zip(headings, [*headings[1:], None]):
        name = next((name for start, name in GENRE_LISTS.items() if heading.group(1).startswith(start)), None)
        if not name:
            continue
        end = following.start() if following else len(page)
        for creature in re.findall(r'href="#((?:creature|npc)-[^"]+)"', page[heading.end():end]):
            genres.setdefault(creature, set()).add(name)
    return genres


def read_lines(html):
    """The paragraphs and entries of the list as pairs of label and text. Some boxes are between the parts of the list."""
    html = re.sub(r'<p class="og-cite">.*?</p>', "", html, flags=re.S)
    lines = []
    for item in top_level_items(clean(html)):
        label = re.match(r"(?:<p>)?<strong>([^<]+?):?</strong>:?", item)
        lines.append((label.group(1) if label else None, item if item.startswith(("<p>", "<ul>", "<table>")) else f"<p>{item}</p>"))
    return lines


def for_both(new_cypher, classic):
    """The system shows the text that fits the rules of the world."""
    return f"@NewCypher[{new_cypher}]{{{classic}}}"


def replace_damage(line, wounds):
    if not wounds:
        return line
    # Longer texts first, because they can contain others
    originals = "|".join(re.escape(original) for original in sorted(wounds, key=len, reverse=True))
    return re.sub(rf"(?<![\w+])(?:{originals})(?!\w)", lambda match: for_both(wounds[match.group()], match.group()), line)


def make_id(key):
    return hashlib.sha256(f"older-creatures/{key}".encode()).hexdigest()[:16]


def read_heading(heading):
    title = re.match(r"(.+?)(?: (\d+) \(.*)?$", plain(clean(re.sub(r"<a .*?</a>", "", heading, flags=re.S))))
    return title.group(1).replace("Pharrmaceutical", "Pharmaceutical"), int(title.group(2) or 0)


def convert(key, blocks, extra, genres):
    heading, html = blocks[key]
    name, level = read_heading(heading)
    level = extra.get("level", level)
    book, page_number = re.search(r'class="og-ref">\((.+?), page (\d*)\)', html).groups()
    book = MISPRINTS.get(book, book).replace("’", "'")
    page_number = extra.get("page") or int(page_number)

    lines = read_lines(html)
    # Versions of a creature don't repeat its introduction and general lines
    if extra.get("parent"):
        labels = {label for label, line in lines if label}
        general = [(label, line) for label, line in read_lines(blocks[extra["parent"]][1]) if label not in labels]
        lines = [line for line in general if not line[0]] + lines + [line for line in general if line[0]]
    values = {}
    for label, line in lines:
        if label:
            values.setdefault(label, plain(line).removeprefix(label).lstrip(": "))

    # The rule of the document for creatures without their own numbers, only used for those that are marked
    health = first_number(values.get("Health"), level * 3 if extra.get("standard") or extra.get("level") else 0)
    damage = extra.get("damage") or first_number(values.get("Damage Inflicted"), level if extra.get("standard") else 0)
    armor = first_number(values.get("Armor"))
    if not level or not health or not damage:
        raise ValueError(f"{name} has no level, health, or damage")
    folder = extra.get("folder") or BOOKS[book]
    source_genres = sorted({*genres, *([BOOKS[book]] if book in BOOKS else [])})
    shown_genres = sorted({*source_genres, folder} - {"General"})

    # Simple numbers are at the top of the sheet
    shown = {
        "Health": [str(health)], "Damage Inflicted": [str(damage), f"{damage} point", f"{damage} points"], "Armor": [str(armor)]
    }
    lines = [(label, line) for label, line in lines if label not in shown or values[label] not in shown[label]]
    wounds = extra.get("wounds", {})
    text = "".join(
        line.replace(values[label], for_both(extra["damageText"], values[label])) if label == "Damage Inflicted" and extra.get("damageText")
        else replace_damage(line, wounds)
        for label, line in lines
    )
    for original in wounds:
        if f"{{{original}}}" not in text:
            raise ValueError(f"{name} doesn't have the text: {original}")
    if extra.get("abilitiesOf"):
        other = extra["abilitiesOf"]
        link = f"@UUID[Compendium.cyphersystem.older-creatures.Actor.{make_id(other)}]{{{read_heading(blocks[other][0])[0]}}}"
        text += f"<p><strong>Descriptions of the abilities:</strong> {link}</p>"
    if shown_genres:
        text += f"<p><strong>Genres:</strong> {', '.join(shown_genres)}</p>"
    text += f"<p><strong>Older edition:</strong> {book.replace(chr(39), '’')}, page {page_number}"
    if "@NewCypher[" in text:
        text += for_both(EDITED, "")
    text += "</p>"

    icon = f"icons/{extra['icon']}.webp"
    return {
        "_id": make_id(key),
        "name": name,
        "type": "npc",
        "img": icon,
        "folder": folder,
        "system": {
            "basic": {"level": level},
            "pools": {"health": {"value": health, "max": health}},
            "combat": {"damage": damage, "damageSeverity": severity(damage), "armor": armor},
            "description": text,
            "notes": "",
        },
        "prototypeToken": {"name": name, "texture": {"src": icon}},
        "flags": {"cyphersystem": {
            "olderEdition": True,
            "sourceGenres": source_genres,
            "source": {"book": book, "page": page_number},
        }},
    }


def main():
    page = Path(sys.argv[1]).read_text(encoding="utf-8")
    extras = json.loads((CONTENT / "older-creatures.json").read_text(encoding="utf-8"))
    blocks = read_blocks(page)
    genres = read_genres(page)
    shutil.rmtree(TARGET, ignore_errors=True)
    TARGET.mkdir(parents=True)
    for key, extra in extras.items():
        creature = convert(key, blocks, extra, genres.get(extra.get("genresOf", key), set()))
        file = TARGET / f"{key.split('-', 1)[1]}.json"
        file.write_text(json.dumps(creature, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(extras)} creatures")


if __name__ == "__main__":
    main()
