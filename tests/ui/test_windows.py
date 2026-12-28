"""Damage to a Pool, GM intrusion range, difficulty, and the logo, with the new Cypher."""

from harness import equal, run
from windows import close, open_window, prepare, system


def test(t):
    page = prepare(t)

    def pool_damage():
        t.open_sheet("Tess")
        window = open_window(t, "Windows", "Pool Damage")
        window = page.locator("#cypher-pool-damage")
        window.locator("label[for=pool-damage-Speed]").click()
        t.wait(300)
        for _ in range(4):
            window.locator("[data-action=increase]").click()
            t.wait(150)
        text = window.locator(".roll-engine-result").inner_text()
        assert "Speed 3 → 0" in text and "2 damage causes a minor wound" in text, text
        t.shot(window, "window-pool-damage")
        window.locator("button[type=submit]").click()
        t.wait(600)
        tess = system(t, "Tess")
        equal([tess["pools"]["speed"]["value"], tess["combat"]["wounds"]["minor"]["value"]], [0, 2])
    t.check("damage to a Pool", pool_damage)

    def small_windows():
        # Only the characters of players are listed. The player does not have to join.
        t.js("User.create({name: 'Friend', role: 1})")
        t.js("game.actors.getName('Tess').update({ownership: {default: 3}})")
        window = open_window(t, "Windows", "GM Intrusion Range")
        window.locator("[data-action=incRange]").first.click()
        t.wait()
        t.shot(window, "window-gmi-global")
        equal(t.js("game.settings.get('cyphersystem', 'globalGMIRange')"), 2)
        window.locator("[data-action=toggleGlobalRange]").click()
        t.wait()
        window.locator(".item", has_text="Tess").locator("[data-action=incRange]").click()
        t.wait()
        t.shot(window, "window-gmi")
        equal(system(t, "Tess")["basic"]["gmiRange"], 2)
        window.locator("[data-action=toggleGlobalRange]").click()
        t.wait()
        close(t, window)
        window = open_window(t, "Windows", "Difficulty")
        for _ in range(5):
            window.locator("[data-action=incDifficulty]").click()
            t.wait(200)
        assert "Target number 12" in window.inner_text(), window.inner_text()
        t.shot(window, "window-difficulty")
        window.locator("[data-action=resetDifficulty]").click()
        t.wait()
        close(t, window)
        window = open_window(t, "Windows", "Logo")
        t.shot(window, "window-logo")
        window.locator("label", has=page.locator("[value=none]")).click()
        t.wait(600)
        equal(t.js("game.settings.get('cyphersystem', 'sheetCustomizationLogoImage')"), "none")
        window.locator("label", has=page.locator("[value=custom]")).click()
        t.wait(600)
        t.shot(window, "window-logo-custom")
        window.locator("label", has=page.locator("[value=black]")).click()
        t.wait(600)
        close(t, window)
    t.check("intrusion range, difficulty, and logo", small_windows)


run(test)
