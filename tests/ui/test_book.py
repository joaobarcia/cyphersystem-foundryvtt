"""The rules as a book, in the compendium Rules."""

import re

from harness import equal, run

OPEN = """async () => {
    const [book] = await game.packs.get("cyphersystem.new-cypher-book").getDocuments();
    await book.sheet.render({force: true});
    globalThis.book = book;
}"""


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.reload()
    t.js(OPEN)
    book = page.locator(".cypher-book")
    title = book.locator(".content-page-title")
    book.locator(".cypher-book-title").wait_for()
    go_to = lambda name: (t.js("name => book.sheet.goToPage(book.pages.getName(name).id)", name), t.wait())

    def cover():
        equal(book.locator(".cypher-book-title").inner_text().lower(), "cypher reference document")
        assert re.fullmatch(r"Version of \w+ \d+, 20\d\d", book.locator(".cypher-book-version").inner_text()), "no date"
        assert "Monte Cook, Bruce R. Cordell, Sean K. Reynolds" in book.locator(".cypher-book-credits").inner_text(), "no credits"
        assert book.locator(".cypher-book-cover img").evaluate("e => e.complete && e.naturalWidth > 0"), "no logo"
        equal(book.locator(".toc .page-title:visible").all_inner_texts(), ["Cover"])
        t.shot(book, "book-cover")
        book.locator("[data-action=nextPage]").click()
        t.wait()
    t.check("cover", cover)

    def chapters():
        equal(book.locator(".toc .category").all_inner_texts()[1:3], ["Rules of the Game", "Creating a Character"])
        equal(title.inner_text(), "How to Play")
        book.locator(".toc .page-title", has_text="Healing Wounds").click()
        t.wait()
        equal(title.inner_text(), "Healing Wounds")
        t.shot(book, "book")
    t.check("chapters", chapters)

    shown = lambda: book.locator(".toc .page-title:visible").all_inner_texts()

    def collapse():
        chapter = lambda name: book.locator(".toc .category strong", has_text=name)
        assert "Damage" in shown() and "Fantasy Genre" not in shown(), shown()
        chapter("Genres").click()
        assert "Damage" in shown() and "Fantasy Genre" in shown(), shown()
        equal(chapter("Genres").get_attribute("aria-expanded"), "true")
        chapter("Rules of the Game").click()
        chapter("Genres").click()
        equal(shown(), ["Cover"])
        t.shot(book, "book-chapters")
        # The chapter of a page opens with it
        go_to("Resource Points")
        assert "Earning XP" in shown() and "Damage" not in shown(), shown()
        # The same after the sidebar is hidden and shown again
        for _ in range(2):
            book.locator("[data-action=toggleSidebar]").click()
            t.wait(500)
        assert "Earning XP" in shown() and "Damage" not in shown(), shown()
    t.check("chapters open and close", collapse)

    def sections():
        go_to("Dungeon Fantasy")
        page_of = lambda name: book.locator(".toc .page", has=page.locator(".page-title", has_text=re.compile(f"^{name}$")))
        assert "Epic Fantasy" in shown() and "Space Opera" not in shown(), shown()
        t.shot(book, "book-sections")
        # Not more than three levels: no headings below the pages of a section, nor headings of headings
        equal(book.locator(".toc .level2 .heading").count(), 0)
        # What is open shows its headings, also if it isn't the current page
        equal(book.locator(".toc .page.open:not(.in-closed-section) .headings").evaluate_all("lists => lists.filter(list => !list.offsetParent).length"), 0)
        # An arrow for everything with something below it, and only for that
        wrong = book.locator(".toc").evaluate("""toc => [...toc.querySelectorAll(".page")].filter(page => {
          const below = page.querySelector(".heading") || (page.matches(".level1") && page.nextElementSibling?.matches(".level2"));
          return !!below != !!page.querySelector(".cypher-book-toggle");
        }).map(page => page.innerText)""")
        equal(wrong, [])
        page_of("Science Fiction Genre").locator(".cypher-book-toggle").click()
        page_of("Fantasy Genre").locator(".cypher-book-toggle").click()
        assert "Epic Fantasy" not in shown() and "Space Opera" in shown(), shown()
        equal(title.inner_text(), "Dungeon Fantasy")
        # The names of each level line up
        left = lambda name: round(page_of(name).locator(".page-title").bounding_box()["x"])
        equal(left("Fantasy Genre"), left("Superheroes Genre"))
        page_of("Fantasy Genre").locator(".cypher-book-toggle").click()
        equal(left("Epic Fantasy"), left("Space Opera"))
        equal(left("Epic Fantasy") - left("Fantasy Genre"), 18)
        book.locator(".toc .category strong", has_text="Genres").click()
        assert "Epic Fantasy" not in shown(), shown()
    t.check("sections of a chapter open and close", sections)

    def stays():
        """What was clicked in the sidebar stays below the mouse"""
        def click(entry):
            before = entry.bounding_box()["y"]
            entry.click()
            t.wait(600)
            assert abs(entry.bounding_box()["y"] - before) < 2, (entry.inner_text(), before, entry.bounding_box()["y"])
        entry = lambda name: book.locator(".toc .page-title", has_text=re.compile(f"^{name}$"))
        current = lambda: book.locator(".toc .current").all_inner_texts()
        go_to("Damage")
        for name in ("Recoveries", "Healing Wounds"):
            entry(name).scroll_into_view_if_needed()
            click(entry(name))
            equal(title.inner_text(), name)
        for heading in ("Rest", "Treatment", "Rallying", "Exceptional Healing Abilities"):
            click(book.locator(".toc .active .heading-link", has_text=re.compile(f"^{heading}$")))
            equal(current(), [heading])
        equal(book.locator(".toc .heading:not(.h2)").count(), 0)
        # The mark follows the text, but the sidebar doesn't move
        top = entry("Healing Wounds").bounding_box()["y"]
        book.locator(".journal-entry-pages").evaluate("e => { e.scrollTop = 0; }")
        t.wait()
        equal(current(), [])
        assert abs(entry("Healing Wounds").bounding_box()["y"] - top) < 2, "the sidebar moved"
        t.shot(book, "book-stays")
        # Further down the list
        go_to("Dungeon Fantasy")
        entry("Epic Fantasy").scroll_into_view_if_needed()
        click(entry("Epic Fantasy"))
        equal(title.inner_text(), "Epic Fantasy")
        # A page without headings doesn't get any space for them
        go_to("Player Intrusions")
        item = book.locator(".toc .page.active")
        equal(item.locator(".heading").count(), 0)
        extra = item.bounding_box()["height"] - item.locator(".page-heading").bounding_box()["height"]
        assert extra < 1, f"{extra} pixels of empty space"
        # The entry of a page that wasn't visible in the sidebar
        go_to("Resource Points")
        box, toc = entry("Resource Points").bounding_box(), book.locator(".toc").bounding_box()
        assert toc["y"] <= box["y"] <= toc["y"] + toc["height"] - box["height"], (box, toc)
        book.locator(".toc .category strong", has_text="Rules of the Game").click()
    t.check("the sidebar doesn't jump", stays)

    def no_flash():
        """While a page opens, the sidebar only ever looks like before or like after"""
        go_to("Damage")
        for name in ("Healing Wounds", "Attack"):
            states = book.locator(".toc").evaluate("""async (toc, name) => {
              const look = () => [...document.querySelectorAll(".cypher-book .toc :is(.page-title, .heading-link, strong)")].filter(e => e.offsetParent).map(e => e.innerText).join("|");
              const states = [look()];
              [...toc.querySelectorAll(".page-title")].find(e => e.innerText == name).click();
              const end = performance.now() + 800;
              while (performance.now() < end) {
                await new Promise(requestAnimationFrame);
                if (look() != states.at(-1)) states.push(look());
              }
              return {count: states.length, same: toc.isConnected};
            }""", name)
            equal(title.inner_text(), name)
            assert states["count"] <= 2 and states["same"], states
        # Links to headings of pages that aren't open
        book.locator(".toc .page", has=page.locator(".page-title", has_text=re.compile("^Healing Wounds$"))).locator(".heading-link", has_text=re.compile("^Rest$")).click()
        t.wait(600)
        equal(title.inner_text(), "Healing Wounds")
        equal(book.locator(".toc .current").all_inner_texts(), ["Rest"])
    t.check("the sidebar doesn't flash", no_flash)

    def headings_exist():
        missing = t.js("""async () => {
          const missing = [];
          for (const entry of book.sheet.element.querySelectorAll(".toc .page:has(.heading)")) {
            await book.sheet.goToPage(entry.dataset.pageId);
            for (const {dataset} of entry.querySelectorAll(".heading")) {
              if (!book.sheet.element.querySelector(`.journal-entry-pages [data-anchor="${dataset.anchor}"]`)) missing.push(dataset.anchor);
            }
          }
          return missing;
        }""")
        equal(missing, [])
        # As before: only the last chapters are open
        for chapter in book.locator(".toc .category.open strong").all()[::-1]: chapter.click()
        go_to("Resource Points")
    t.check("all headings in the sidebar exist", headings_exist)

    def close_open_page():
        """A click on the title of the open page closes and opens what is below it"""
        entry = lambda name: book.locator(".toc .page-title", has_text=re.compile(f"^{name}$"))
        go_to("Healing Wounds")
        headings = book.locator(".toc .active .heading:visible")
        count = headings.count()
        assert count > 2, count
        for expected in (0, count):
            entry("Healing Wounds").click()
            t.wait()
            equal(headings.count(), expected)
        go_to("Fantasy Genre")
        for expected in (False, True):
            entry("Fantasy Genre").click()
            t.wait()
            equal("Epic Fantasy" in shown(), expected)
        # Another page always opens with its headings
        go_to("Healing Wounds")
        entry("Healing Wounds").click()
        entry("Damage").click()
        t.wait()
        equal(title.inner_text(), "Damage")
        entry("Healing Wounds").click()
        t.wait()
        equal(headings.count(), count)
        for name in ("Rules of the Game", "Genres"):
            book.locator(".toc .category strong", has_text=name).click()
    t.check("a click on the open page closes it", close_open_page)

    def search():
        field = book.locator("search input")
        field.fill("hog all of the GM")
        t.wait(600)
        equal(shown(), ["Taking Action"])
        equal(book.locator(".toc .heading:visible").count(), 0)
        equal(book.locator(".toc .category:visible").count(), 1)
        t.shot(book, "book-search")
        field.fill("")
        t.wait(600)
        assert "Earning XP" in shown() and "Damage" not in shown(), shown()
        book.locator("[data-action=toggleSearch]").click()
        t.wait()
        field.fill("hog all of the GM")
        t.wait(600)
        equal(shown(), [])
        field.fill("")
        t.wait(600)
    t.check("search the text or the names", search)

    def links():
        broken = t.js("""async () => {
            const broken = [];
            const hasHeading = (headings, slug) => headings.some(h => h.slug == slug || hasHeading(h.children ?? [], slug));
            const checked = new Set();
            for (const page of book.pages) {
                for (const [link, uuid, slug] of page.text.content.matchAll(/@UUID\\[([^\\]#]+)(?:#([^\\]]+))?\\]/g)) {
                    if (checked.has(link)) continue;
                    checked.add(link);
                    const target = await fromUuid(uuid);
                    if (!target || slug && !hasHeading(Object.values(target.toc), slug)) broken.push(page.name + ": " + link);
                }
            }
            if (checked.size < 500) broken.push("Only " + checked.size + " links");
            return broken;
        }""")
        equal(broken, [])
    t.check("all links lead somewhere", links)

    def follow():
        go_to("Taking Action")
        book.locator("a.content-link", has_text="initiative roll").click()
        t.wait()
        equal(title.inner_text(), "Actions and Initiative")
    t.check("links between pages", follow)

    def term():
        go_to("Defending")
        book.locator(".cypher-book-term", has_text="Effort").first.hover()
        t.wait()
        assert "Spending points from a stat Pool" in page.locator("#tooltip").inner_text(), "no explanation"
        page.mouse.move(5, 5)
    t.check("game terms explain themselves", term)

    def boxes():
        go_to("Glossary of Game Terms")
        space = book.locator("blockquote").first.evaluate("""box => {
          const outside = box.getBoundingClientRect();
          return [box.firstElementChild.getBoundingClientRect().top - outside.top, outside.bottom - box.lastElementChild.getBoundingClientRect().bottom];
        }""")
        assert min(space) >= 16 and abs(space[0] - space[1]) < 2, space
        t.shot(book, "book-box")
    t.check("boxes have space around the text", boxes)

    def link_tooltips():
        wrong = t.js("""async () => {
          const wrong = [];
          const kinds = new Set();
          let count = 0;
          for (const name of ["Equipment", "Recoveries", "Dungeon Fantasy", "Real-World Equipment"]) {
            const id = book.pages.getName(name).id;
            await book.sheet.goToPage(id);
            for (const link of book.sheet.element.querySelectorAll(".cypher-book-page a.content-link")) {
              const target = await fromUuid(link.dataset.uuid);
              count++;
              const expected = target.parent == book ? "Go to page" : `Open ${target.name}`;
              kinds.add(target.documentName);
              if (link.dataset.tooltipText != expected || link.dataset.tooltip) wrong.push(link.outerHTML);
            }
          }
          return count > 20 && kinds.size == 3 ? wrong : [`only ${count} links to ${[...kinds]}`];
        }""")
        equal(wrong, [])
        go_to("Dungeon Fantasy")
        book.locator(".cypher-book-page a.content-link", has_text="Fantasy Skills").first.hover()
        t.wait(200)
        equal(page.locator("#tooltip").inner_text(), "Go to page")
        book.locator(".cypher-book-page a.content-link", has_text="Rides the Lightning").first.hover()
        t.wait(200)
        equal(page.locator("#tooltip").inner_text(), "Open Rides the Lightning")
    t.check("tooltips of links say what they open", link_tooltips)

    def random_tables():
        go_to("Manifest Cyphers")
        rolls = book.locator(".cypher-book-roll")
        equal(rolls.count(), 6)
        # Every number of the die has a row
        t.js("() => { globalThis.randomUniform = CONFIG.Dice.randomUniform; }")
        missing = t.js("""async names => {
          const missing = [];
          for (const name of names) {
            await book.sheet.goToPage(book.pages.getName(name).id);
            for (const bar of book.sheet.element.querySelectorAll(".cypher-book-roll")) {
              for (let number = 1; number <= 100; number++) {
                CONFIG.Dice.randomUniform = () => (number - 0.5) / 100;
                bar.querySelector("span").replaceChildren();
                try { bar.querySelector("button").click(); } catch {}
                const text = bar.querySelector("span").textContent;
                if (!text.startsWith(String(number % 100).padStart(2, "0")) || text.length < 4 || bar.nextElementSibling.querySelectorAll(".chosen").length != 1) missing.push([name, number, text]);
              }
            }
          }
          CONFIG.Dice.randomUniform = randomUniform;
          return missing;
        }""", ["Manifest Cyphers", "Example Cyphers", "Power Boost Cyphers"])
        equal(missing, [])
        go_to("Example Cyphers")
        equal(rolls.locator("button").inner_text().strip(), "Roll")
        rolls.locator("button").scroll_into_view_if_needed()
        rolls.locator("button").click()
        page.mouse.move(5, 5)
        t.wait(300)
        t.shot(book, "book-roll")
        # The result opens the cypher
        rolls.locator("a.content-link").click()
        page.locator(".item-sheet").first.wait_for()
        t.js("() => { for (const app of foundry.applications.instances.values()) if (app.document?.documentName == 'Item') app.close(); }")
    t.check("rolls on random tables", random_tables)

    def titles_of_the_sheet():
        t.js("""async () => {
          await book.sheet.close();
          const actor = await Actor.create({name: "Reader", type: "pc"});
          await actor.sheet.render({force: true});
        }""")
        sheet = page.locator(".cypher-sheet:not(.item-sheet)")
        sheet.wait_for()
        t.wait(600)
        links = sheet.locator("a.rules-link").evaluate_all("list => list.map(e => ({text: e.textContent, page: e.dataset.page, anchor: e.dataset.anchor ?? null}))")
        assert len(links) >= 14 and "Abilities" in [link["text"] for link in links], links
        for link in links:
            t.js("""async ({page, anchor}) => {
              const link = [...document.querySelectorAll(".cypher-sheet a.rules-link")].find(e => e.dataset.page == page && (e.dataset.anchor ?? null) == anchor);
              link.click();
            }""", link)
            page.wait_for_function("name => document.querySelector('.cypher-book .content-page-title')?.textContent == name", arg=link["page"])
            t.wait(300)
            if link["anchor"]:
                place = book.evaluate("""(book, anchor) => {
                  const heading = book.querySelector(`.journal-entry-pages [data-anchor="${anchor}"]`);
                  return heading && heading.getBoundingClientRect().top - book.querySelector(".journal-entry-pages").getBoundingClientRect().top;
                }""", link["anchor"])
                assert place is not None and 25 <= place < 600, (link, place)
        # Always the same window
        equal(t.js("() => [...foundry.applications.instances.values()].filter(app => app.document?.name == book.name).length"), 1)
        t.js("() => book.sheet.close()")
        t.js("() => document.querySelector('.cypher-sheet a.rules-link[data-anchor=treatment]').click()")
        book.wait_for()
        t.wait(600)
        t.shot(book, "book-heading")
        # The index shows the page together with its headings
        inside = book.locator(".toc").evaluate("""toc => {
          const list = toc.getBoundingClientRect();
          return [...toc.querySelectorAll(".active .page-heading, .active .heading")].filter(e => e.getBoundingClientRect().top < list.top || e.getBoundingClientRect().bottom > list.bottom).length;
        }""")
        equal(inside, 0)
        equal(book.locator(".toc .current").all_inner_texts(), ["Treatment"])
        t.js("() => book.sheet.close()")
        for tab in ("combat", "healing", "advancement"):
            t.open_tab(sheet, tab)
            sheet.locator(f".tab.{tab} a.rules-link").first.hover()
            t.wait(300)
            equal(page.locator("#tooltip").inner_text(), "Go to rules")
            t.shot(sheet, f"book-title-{tab}")
        t.js("async () => { await game.actors.getName('Reader').delete(); await book.sheet.render({force: true}); }")
        book.wait_for()
    t.check("titles of the sheet open the rules", titles_of_the_sheet)

    def classic():
        t.set_edition(False)
        t.reload()
        t.js("() => { ui.sidebar.expand(); ui.sidebar.changeTab('compendium', 'primary'); }")
        t.wait()
        equal(page.locator("[data-pack='cyphersystem.new-cypher-book']").count(), 0)
    t.check("not in the classic rules", classic)


run(test)
