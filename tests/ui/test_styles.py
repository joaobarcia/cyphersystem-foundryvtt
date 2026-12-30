"""The fonts and colors of the setting "Interface Style", and whether all texts still fit."""

from harness import equal, run

STYLES = {
    "standard": ("Libre Franklin", "rgb(90, 92, 128)"),
    "fantasy": ("Alegreya", "rgb(110, 74, 42)"),
    "scienceFiction": ("Saira", "rgb(14, 102, 128)"),
    "horror": ("Spectral", "rgb(63, 107, 47)"),
}

# Texts that are cut off or reach over the edge of their element
CUT_OFF = """root => [...root.querySelectorAll("label, span, b, small, button, h2, h3, h6, input, summary, .item-name, .attack-type, .item-quantity, .ability-cost, nav a")]
    .filter(e => e.checkVisibility({visibilityProperty: true}) && !e.closest(".row-action") && !["checkbox", "radio"].includes(e.type))
    .filter(e => {
        if (getComputedStyle(e).display == "inline") return false;
        if (e.scrollWidth > e.clientWidth + 1) return true;
        const text = document.createRange();
        text.selectNodeContents(e);
        return getComputedStyle(e).overflowX == "hidden" && text.getBoundingClientRect().width > e.getBoundingClientRect().width + 0.1;
    })
    .map(e => `${e.tagName}.${e.className}: ${(e.value ?? e.innerText).trim()}`)"""


def test(t):
    page = t.login("Gamemaster")
    t.set_edition(True)
    t.js("""async () => {
        const actor = await Actor.create({name: 'Tess', type: 'pc', system: {
            basic: {descriptor: 'Brash', type: 'Barbarian', focus: 'Blazes With Fire', tier: 2, xp: 3},
            pools: {might: {value: 14, max: 14}, speed: {value: 10, max: 10}, intellect: {value: 7, max: 8}}
        }});
        await actor.createEmbeddedDocuments('Item', [
            {name: 'Athletics', type: 'skill', system: {basic: {rating: 'Specialized'}}},
            {name: 'Shroud of Flame', type: 'ability', system: {basic: {cost: '1+', pool: 'Intellect'}}},
            {name: 'Battleaxe', type: 'attack', system: {basic: {type: 'medium weapon', damage: 4, range: 'long range'}}},
            {name: 'Chainmail', type: 'armor', system: {basic: {type: 'medium armor'}}},
            {name: 'Shield', type: 'armor', system: {basic: {type: 'shield'}}},
            {name: 'Backpack', type: 'equipment'}
        ]);
    }""")

    def style(name):
        font, accent = STYLES[name]
        t.js("style => game.settings.set('cyphersystem', 'interfaceStyle', style)", name)
        t.reload()
        t.open_chat()
        sheet = t.open_sheet("Tess", "skills")
        used = sheet.locator(".window-content").evaluate("e => getComputedStyle(e).fontFamily.split(',')[0].replaceAll('\\\"', '')")
        equal(used, font)
        equal(t.js("font => [...document.fonts].some(f => f.family.includes(font) && f.status == 'loaded')", font), True)
        equal(sheet.locator("nav.sheet-tabs .item.active").first.evaluate("e => getComputedStyle(e).borderBottomColor"), accent)
        # The last name doesn't touch the first icon
        last, icon = [sheet.locator(f"nav.sheet-tabs .item{which}").bounding_box() for which in (":not(.narrow) >> nth=-1", ".narrow >> nth=0")]
        assert last["x"] + last["width"] + 8 <= icon["x"], f"tabs too close: {last}, {icon}"
        icon = sheet.locator("li.item[data-action=itemUse]", has_text="Backpack").locator(".row-action i").get_attribute("class")
        equal(icon, "fas fa-cube" if name == "scienceFiction" else "fas fa-sack")
        # All chat messages have the font of the style. Whispers keep their own color.
        t.js("ChatMessage.create({content: '<p>Hello there!</p>'}).then(() => ChatMessage.create({content: '<p>Psst!</p>', whisper: [game.user.id]}))")
        t.wait(600)
        hello, whisper = [page.locator("#chat .chat-message", has_text=text).last for text in ("Hello there!", "Psst!")]
        look = lambda message: message.evaluate("""e => [getComputedStyle(e.querySelector('p')).fontFamily.split(',')[0].replace(/"/g, ''), /background-(paper|metal)|linear-gradient/.test(getComputedStyle(e).backgroundImage)]""")
        equal((look(hello), look(whisper)), ([font, name != "standard"], [font, False]))
        t.shot(hello, f"style-{name}-chat")
        t.shot(whisper, f"style-{name}-whisper")
        for tab in ("skills", "combat", "healing", "items", "advancement"):
            t.open_tab(sheet, tab)
            page.mouse.move(5, 5)
            t.shot(sheet, f"style-{name}-{tab}")
            equal((tab, sheet.evaluate(CUT_OFF)), (tab, []))

        t.open_tab(sheet, "healing")
        for action in ("recoveryRoll", "treatment"):
            sheet.locator(f"[data-action={action}]").first.click()
            dialog = t.roll_dialog()
            t.wait()
            t.shot(dialog, f"style-{name}-{action}")
            equal((action, dialog.evaluate(CUT_OFF)), (action, []))
            dialog.locator("[data-action=close]").first.click()
            t.wait()

        t.open_tab(sheet, "combat")
        sheet.locator("li.item", has_text="Battleaxe").click(position={"x": 330, "y": 14})
        dialog = t.roll_dialog()
        t.wait()
        t.shot(dialog, f"style-{name}-roll")
        equal(("roll", dialog.evaluate(CUT_OFF)), ("roll", []))
        t.new_message(dialog.locator("[data-action=roll]").first.click)
        t.shot(page.locator("#sidebar .chat-message").last, f"style-{name}-chat")

    for name in STYLES:
        t.check(f"{name} style", lambda: style(name))


run(test)
