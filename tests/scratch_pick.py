"""The Scratch panel beside a page: picking several pages and what can be done with them, and double-click to rename.
Run like demo.py (served on port 3000, CHROMIUM=path). SHOTS=folder keeps pictures."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    errors = []

    def start(**how):
        p = browser.new_context(service_workers='block', device_scale_factor=2 if SHOTS else 1, **how).new_page()
        p.set_default_timeout(6000)
        p.on('pageerror', lambda error: errors.append(str(error)))
        p.goto('http://127.0.0.1:3000/?demo')
        p.wait_for_selector('#home .pgr.now')
        p.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
        p.wait_for_selector('#xstrip .tree')
        p.wait_for_timeout(800)
        if not p.is_visible('#xpin .xr'):
            p.click('#xstrip .tree')
        p.wait_for_selector('#xpin .xr.xc')
        p.wait_for_timeout(800)
        return p

    p = start(viewport={'width': 1440, 'height': 900})
    row = lambda name: p.locator('#xpin .xr', has=p.get_by_text(name, exact=True)).first
    sel = lambda: p.locator('#xpin .xr.xsel .nm').all_inner_texts()
    title = lambda: p.locator('#xtabs .xt.act').inner_text().strip()
    loose = lambda: p.evaluate("[...document.querySelectorAll('#xpin .xpb>.xr[data-k] .nm')].map(x => x.textContent)")
    folder = lambda name: p.evaluate("n => { const r = [...document.querySelectorAll('#xpin .xr[data-k]')].find(r => r.querySelector('.nm').textContent === n), f = r && r.closest('.xf'); return f && f.querySelector('.xr .nm').textContent; }", name)
    saves = lambda: p.locator('#sl').inner_text() if p.locator('#sl').count() else p.locator('#st').inner_text()

    def menu(name, item):
        row(name).click(button='right')
        p.locator('#ctx').get_by_text(item, exact=True).click()
        p.wait_for_timeout(400)

    def shot(name):
        if SHOTS:
            p.wait_for_timeout(300)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def double(at):
        b = row(at).locator('.nm').bounding_box()
        p.mouse.dblclick(b['x'] + 15, b['y'] + b['height'] / 2, delay=40)
        p.wait_for_selector('#xpin input.xin')
        p.wait_for_timeout(500)   # nothing that comes after the page opened takes the box away
        assert p.evaluate("document.activeElement.matches('#xpin input.xin')")

    # Ctrl+click picks and drops, the page on show stays
    row('Lease').click() if row('Lease').is_visible() else None
    row('Low Tide Café').click()
    row('Lease').click()
    first = title()
    drafts = ['Lease, first draft', 'Lease, second draft', 'Lease, as signed']
    for name in drafts:
        row(name).click(modifiers=['ControlOrMeta'])
    assert sorted(sel()) == sorted(drafts) and title() == first, (sel(), title())
    assert '3 PAGES PICKED' in saves(), saves()
    row(drafts[2]).click(modifiers=['ControlOrMeta'])
    assert sorted(sel()) == sorted(drafts[:2])
    p.keyboard.press('Escape')
    assert sel() == [] and 'PICKED' not in saves(), saves()

    # the menu is home's, and Compare has them in the order they were picked
    for name in drafts:
        row(name).click(modifiers=['ControlOrMeta'])
    row(drafts[0]).click(button='right')
    p.wait_for_selector('#ctx .mi')
    items = p.locator('#ctx > .mn > .mi > .ml').all_inner_texts()
    assert items == ['Compare 3 pages', 'Move 3 pages to folder', 'Pin 3 pages to top', 'Star 3 pages', 'Lock 3 pages', 'Delete 3 pages', 'Clear selection'], items
    shot('menu')
    p.locator('#ctx').get_by_text('Compare 3 pages', exact=True).click()
    p.wait_for_selector('#cmp .kr')
    assert p.locator('#cmp .knm b').all_inner_texts() == drafts
    p.keyboard.press('Escape')
    p.wait_for_selector('#home .pgr.now')
    p.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
    p.wait_for_selector('#xpin .xr.xc')
    p.wait_for_timeout(600)

    # a run with Shift, from the page on show; a picked one again drops it; Ctrl+A is all that is in sight
    names = loose()
    row(names[0]).click()
    p.wait_for_timeout(600)
    i, j = 0, 2
    row(names[j]).click(modifiers=['Shift'])
    assert sel() == names[min(i, j):max(i, j) + 1], (sel(), names)
    row(names[j]).click(modifiers=['Shift'])
    assert len(sel()) == 2
    p.keyboard.press('ControlOrMeta+a')
    assert set(names) <= set(sel())
    p.keyboard.press('Escape')
    # back to writing, a plain click, or the empty space lets go
    row(names[j]).click(modifiers=['ControlOrMeta'])
    p.evaluate("document.querySelector('#ta').focus()")
    assert sel() == []

    # star, lock, move, a new folder, drag
    a, b = names[j], names[(i + j) // 2]
    for name in (a, b):
        row(name).click(modifiers=['ControlOrMeta'])
    menu(a, 'Star 2 pages')
    assert row(a).locator('.mk.s').count() and row(b).locator('.mk.s').count() and len(sel()) == 2
    menu(a, 'Take the stars off')
    menu(a, 'Lock 2 pages')
    assert row(a).locator('.mk').count() and row(b).locator('.mk').count()
    menu(a, 'Unlock 2 pages')
    assert not row(a).locator('.mk').count()
    row(a).click(button='right')
    p.locator('#ctx').get_by_text('Move 2 pages to folder', exact=True).hover()
    p.locator('#ctx').get_by_text('New folder', exact=True).click()
    p.wait_for_selector('#xpin input.xin')
    p.keyboard.type('Pair')
    p.keyboard.press('Enter')
    p.wait_for_timeout(400)
    assert folder(a) == folder(b) == 'Pair', (folder(a), folder(b))
    if not sel():
        for name in (a, b):
            row(name).click(modifiers=['ControlOrMeta'])
    f, t = row(a).bounding_box(), row('Trips').bounding_box()
    p.mouse.move(f['x'] + 40, f['y'] + 8)
    p.mouse.down()
    p.mouse.move(t['x'] + 40, t['y'] + 4, steps=6)
    p.mouse.move(t['x'] + 40, t['y'] + 10)
    assert p.locator('.xghost .nm').inner_text() == '2 pages'
    shot('drag')
    p.mouse.up()
    p.wait_for_timeout(400)
    assert folder(a) == folder(b) == 'Trips', (folder(a), folder(b))

    row(a).click(button='right')
    p.locator('#ctx').get_by_text('Move 2 pages to folder', exact=True).hover()
    p.locator('#ctx').get_by_text('No folder', exact=True).click()
    p.wait_for_timeout(400)
    assert a in loose() and b in loose()
    p.keyboard.press('Escape')
    now = title()

    # double-click: a page that is not open, the one that is, a folder
    other = [n for n in loose() if n not in (now, 'Loose ideas')][0]
    double(other)
    p.keyboard.press('ControlOrMeta+a')
    p.keyboard.type('Named here')
    shot('rename')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    assert title() == 'Named here' and row('Named here').count(), title()
    double('Named here')
    p.keyboard.type('Named again')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    assert title() == 'Named again'
    was = p.evaluate("[...document.querySelectorAll('#xpin .xf.open>.xr .nm')].map(x => x.textContent)")
    double('Reading')
    p.keyboard.type('Books')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    assert row('Books').count() and was == p.evaluate("[...document.querySelectorAll('#xpin .xf.open>.xr .nm')].map(x => x.textContent)")
    # a folder above closes as its page is left, so the rows move between the two clicks: still the one clicked first
    p.keyboard.press('Escape')
    p.evaluate("document.querySelector('#xpin .xr.xc').focus()")
    for name in p.locator('#xpin .xf.open > .xr .nm').all_inner_texts()[::-1]:
        row(name).click()
    row('Trips').click()
    row('Packing list').click()
    p.wait_for_timeout(600)
    row('Trips').click()
    p.locator('#xtabs .xt', has_text='Named again').click()
    p.wait_for_timeout(600)
    p.locator('#xtabs .xt', has_text='Packing list').click()
    p.wait_for_timeout(600)
    double('Named again')
    assert p.locator('#xpin input.xin').input_value() == 'Named again'
    p.keyboard.press('Escape')
    # two slow clicks only open
    row('Packing list').click() if row('Packing list').is_visible() else None
    p.wait_for_timeout(700)
    row('Named again').click()
    p.wait_for_timeout(700)
    row('Named again').click()
    p.wait_for_timeout(300)
    assert not p.locator('#xpin input.xin').count()

    # delete, which asks; the page on show is not one of them and stays
    a, b = 'Packing list', 'Packing list copy'
    now = title()
    if not row(a).is_visible():
        row('Trips').click()
    for name in (a, b):
        row(name).click(modifiers=['ControlOrMeta'])
    p.keyboard.press('Delete')
    p.get_by_role('button', name='Delete 2 pages').click()
    p.wait_for_timeout(800)
    assert not row(a).count() and not row(b).count() and title() == now and sel() == []

    # Opened too, and picks from both tabs together
    row('Named again').click(modifiers=['ControlOrMeta'])
    p.click('#xstrip .open')
    row('Oven manual').click(modifiers=['ControlOrMeta'])
    row('Oven manual').click(button='right')
    assert p.locator('#ctx').get_by_text('Compare 2 pages', exact=True).count()
    p.keyboard.press('Escape')
    p.locator('#mbar').get_by_text('Tools', exact=True).click()
    p.locator('#mbar .mi').get_by_text('Compare documents', exact=True).click()
    p.wait_for_selector('#cmp .kr')
    assert p.locator('#cmp .knm b').all_inner_texts() == ['Named again', 'Oven manual']

    # home as before
    p.keyboard.press('Escape')
    p.wait_for_selector('#home .pgr.now')
    hrow = lambda name: p.locator('#home .hr[data-k]').filter(has=p.get_by_text(name, exact=True)).first
    hrow('Loose ideas').click(modifiers=['ControlOrMeta'])
    p.keyboard.press('Shift+ArrowDown')
    assert p.locator('#home .hr.hsel').count() == 2
    hrow('Loose ideas').click(button='right')
    p.locator('#ctx').get_by_text('Star 2 pages', exact=True).click()
    p.wait_for_timeout(500)
    assert p.locator('#home .hr.hsel').count() >= 2

    # a phone: hold a page, Select, tap another, hold for the menu
    p = start(**{k: v for k, v in playwright.devices['iPhone 13'].items() if k not in ('default_browser_type', 'device_scale_factor')})
    cdp = p.context.new_cdp_session(p)

    def hold(name):
        b = row(name).bounding_box()
        at = [{'x': b['x'] + 60, 'y': b['y'] + b['height'] / 2}]
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': at})
        p.wait_for_timeout(650)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        p.wait_for_selector('#ctx .mi')
        p.wait_for_timeout(350)

    names = loose()
    hold(names[0])
    p.locator('#ctx').get_by_text('Select', exact=True).tap()
    p.wait_for_timeout(600)
    row(names[1]).tap()
    assert sel() == names[:2], sel()
    hold(names[1])
    assert p.locator('#ctx').get_by_text('Compare 2 pages', exact=True).count()
    shot('phone')
    assert not errors, errors
    browser.close()
print('ok')
