"""Home: Opened and Starred lie under the columns, their pages side by side. Uses the demo's files. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000/?demo')
    O, X = '.hopn:not(.hstar) .hr[data-k]', '#home [data-p=X]'
    p.wait_for_selector(O)
    p.wait_for_timeout(1500)
    box = lambda s: p.locator(s).first.bounding_box()
    names = lambda: p.locator(O + ' .nm').all_inner_texts()
    focused = lambda: p.evaluate("document.activeElement.querySelector('.nm')?.textContent")
    tops = lambda: [round(b['y']) for b in (r.bounding_box() for r in p.locator(O).all())]

    # under both columns, as wide as both, in rows; no longer in the tree
    cols, opened = box('.hcols'), box('.hopn')
    assert opened['y'] >= cols['y'] + cols['height'] and opened['width'] >= cols['width'] - 1
    assert not p.locator(X + ' [data-f=Fopened]').count() and len(names()) == 8
    per = tops().count(tops()[0])
    assert per >= 3 and len(set(tops())) == -(-8 // per), tops()

    # Starred under Opened, in rows too, and a small gap above each
    S = '.hstar .hr[data-k]'
    star = box('.hstar')
    assert star['y'] >= opened['y'] + opened['height'] and star['width'] == opened['width']
    assert p.locator(S).count() == 2 and p.locator(S).nth(0).bounding_box()['y'] == p.locator(S).nth(1).bounding_box()['y']
    assert opened['y'] - cols['y'] - cols['height'] < 32 and not p.locator('.hcol .hstar').count()

    # arrows: beside, below, up to the heading, and up again into the columns
    n = names()
    p.locator(O).first.focus()
    p.keyboard.press('ArrowRight')
    assert focused() == n[1]
    p.keyboard.press('ArrowDown')
    assert focused() == n[1 + per]
    p.keyboard.press('ArrowLeft')
    assert focused() == n[per]
    p.keyboard.press('ArrowUp')
    p.keyboard.press('ArrowUp')
    assert focused() == 'Opened'
    p.keyboard.press('ArrowUp')
    assert p.evaluate("!!document.activeElement.closest('.hcol')")
    p.keyboard.press('ArrowDown')
    assert focused() == 'Opened'
    p.keyboard.press('ArrowLeft')
    assert not p.is_visible(O)
    p.keyboard.press('ArrowRight')
    assert p.is_visible(O)

    p.locator(O).last.focus()
    p.keyboard.press('ArrowDown')
    assert focused() == 'Starred'
    p.keyboard.press('ArrowUp')
    assert p.evaluate("!!document.activeElement.closest('.hopn:not(.hstar)')")

    # picking a run, then letting go (Shift+click starts from the row in focus, so none is)
    p.locator('.hopn [data-f=Fopened]').focus()
    p.locator(O).first.click(modifiers=['Shift'])
    p.locator(O).nth(3).click(modifiers=['Shift'])
    assert p.locator('.hopn .hsel').count() == 4
    p.keyboard.press('Escape')

    def drag(a, x, y):
        p.locator(a).first.scroll_into_view_if_needed()
        b = box(a)
        p.mouse.move(b['x'] + 60, b['y'] + 8)
        p.mouse.down()
        p.mouse.move(b['x'] + 70, b['y'] + 12, steps=3)
        x, y = (x, y) if not callable(x) else x()
        p.mouse.move(x, y, steps=8)
        line = p.locator('.hdl').bounding_box()
        p.mouse.up()
        p.wait_for_timeout(500)
        return line

    # a file dragged to the right half of another lands after it, with a standing line between them
    def after_second():
        b = p.locator(O).nth(1).bounding_box()
        return b['x'] + b['width'] * .8, b['y'] + 8
    line = drag(O, after_second, 0)
    assert line['height'] > line['width'], line
    assert names()[:2] == [n[1], n[0]], names()

    # a file out into a Scratch folder, and a Scratch page onto Opened's heading
    def heading(s):
        def at():
            b = box(s)
            return b['x'] + 60, b['y'] + 8
        return at
    p.evaluate("document.querySelector('#home').scrollTop = 1e6")
    p.set_viewport_size({'width': 1440, 'height': 1900})
    p.wait_for_timeout(300)
    drag(O, heading(X + ' [data-f=Ftrips]'), 0)
    assert len(names()) == 7 and p.locator(X + ' .hr[data-k]', has_text=n[1]).count()
    drag(X + ' .hr[data-k]:has-text("Loose ideas")', heading('.hopn [data-f=Fopened]'), 0)
    assert 'Loose ideas' in names()

    # the right-click menu and typing a new name
    p.locator('.hopn [data-f=Fopened]').click(button='right')
    p.locator('#ctx .mi', has_text='Rename').click()
    p.keyboard.type('From my computer')
    p.keyboard.press('Enter')
    p.wait_for_timeout(400)
    assert p.locator('.hopn [data-f=Fopened] .nm').inner_text().lower() == 'from my computer'

    # with the last star taken off Starred is gone, and starring a page brings it back
    def star_item(row, name):
        p.locator(row).first.click(button='right')
        p.locator('#ctx .mi', has_text=name).click()
        p.wait_for_timeout(700)
    star_item(S, 'Take the star off')
    star_item(S, 'Take the star off')
    assert not p.locator('.hstar').count()
    star_item(O, 'Star')
    assert p.locator(S).count() == 1

    # one under the other on a phone, nothing wider than the screen; gone with Scratch
    p.set_viewport_size({'width': 390, 'height': 844})
    p.wait_for_timeout(400)
    assert len(set(tops())) == 8 and p.evaluate("(e => e.scrollWidth <= e.clientWidth)(document.querySelector('#home'))")
    p.set_viewport_size({'width': 1440, 'height': 900})
    p.locator(X + ' .hlab').hover()
    p.locator(X + ' .hremove').click()
    p.wait_for_timeout(400)
    assert not p.locator('.hopn').count()
    assert not errors, errors
    print('ok')
