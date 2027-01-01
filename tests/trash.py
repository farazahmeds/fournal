"""Trash: what was deleted on the left, a look at it on the right, and bringing it back.
Run like demo.py (served on port 3000, CHROMIUM=path): it works in the demo's pages. SHOTS=folder keeps pictures."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900}, device_scale_factor=2 if SHOTS else 1)
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'trash' in m.text else None)
    p.goto('http://127.0.0.1:3000/?demo')
    p.wait_for_selector('#home .pgr.now')

    def shot(name):
        if SHOTS:
            p.evaluate("document.querySelector('#toast').classList.remove('on')")
            p.wait_for_timeout(400)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def home():
        p.click('#tra [data-a=home]' if p.locator('#tra').is_visible() else '#hmb')
        p.wait_for_selector('#home .pgr.now')

    def trash():
        p.click('#home .hside [data-a=BIN]')
        p.wait_for_selector('#tra .zls')
        p.wait_for_timeout(300)

    names = lambda: p.locator('#tra .zr .zn b').all_inner_texts()
    row = lambda name: p.locator('#tra .zr').filter(has=p.get_by_text(name, exact=True)).first
    body = p.locator('#tra .zbody')
    page = lambda name: p.locator('#home .hr[data-k]').filter(has=p.get_by_text(name, exact=True)).first

    def see(name, text):
        row(name).click()
        p.wait_for_function("t => document.querySelector('#tra .zbody')?.innerText.includes(t)", arg=text)

    # the list: newest first, a folder's pages under it; the first one is shown
    trash()
    assert names() == ['Old opening hours', 'Oven manual, second copy', 'Food truck', 'Names we did not pick', 'Sign, wrong green', 'Winter market', 'Winter stall', 'Soup for forty'], names()
    assert p.locator('#tra .zr.in').count() == 2
    assert 'Nobody should work these hours' in body.inner_text() and 'was in Low Tide Café' in p.locator('#tra .zvt').inner_text()
    assert p.url.endswith('#/robin/trash'), p.url
    shot('page')
    # every kind shows
    row('Oven manual, second copy').click()
    p.wait_for_selector('#tra .zpdf canvas')
    shot('pdf')
    see('Food truck', 'Paint it harbour blue')
    assert p.locator('#tra .zbl').count() == 3 and p.locator('#tra .zbc.done').count() == 1
    shot('board')
    row('Sign, wrong green').click()
    p.wait_for_selector('#tra .zbody img.pimg')
    assert 'Too green' in body.inner_text()
    shot('picture')
    see('Winter market', 'Soup for forty')
    shot('folder')
    p.click('#tra [data-see] >> text=Winter stall')
    p.wait_for_function("document.querySelector('#tra .zbody').innerText.includes('candle people')")
    assert row('Winter stall').get_attribute('aria-selected') == 'true'
    assert not p.evaluate("/[\\u{E0020}-\\u{E007F}]/u.test(document.querySelector('#tra .ztx').textContent)")
    shot('styles')

    # one comes back to its folder, and opens from there
    see('Old opening hours', 'Nobody')
    p.click('#tra [data-a=back]')
    p.wait_for_selector('#tra .zok')
    assert 'back in Low Tide Café' in p.locator('#tra .zok').inner_text()
    assert 'Old opening hours' not in names()
    shot('recovered')
    p.click('#tra [data-a=go]')
    p.wait_for_function("document.querySelector('#ta').value.includes('Nobody should work')")
    assert not p.locator('#tra').is_visible()
    home()
    assert page('Old opening hours').count() == 1

    # the board comes back with its cards, and a deleted one goes to Trash
    trash()
    see('Food truck', 'Paint it')
    p.click('#tra [data-a=back]')
    p.wait_for_selector('#tra .zok')
    p.click('#tra [data-a=go]')
    p.wait_for_selector('#brd .bc')
    assert 'Paint it harbour blue' in p.locator('#brd').inner_text()
    p.click('#hmb')
    p.wait_for_selector('#home .pgr.now')
    b = p.locator('#home .hside [data-b]').filter(has=p.get_by_text('Food truck', exact=True))
    b.click(button='right')
    p.locator('#ctx').get_by_text('Delete board', exact=True).click()
    assert 'Trash keeps it for 30 days' in p.locator('#popb').inner_text()
    p.locator('#popf').get_by_text('Delete board', exact=True).click()
    p.wait_for_function("!document.querySelector('#home .hside').innerText.includes('Food truck')")
    trash()
    assert names()[0] == 'Food truck', names()

    # a folder comes back with its pages in it
    see('Winter market', 'Soup for forty')
    p.click('#tra [data-a=back]')
    p.wait_for_selector('#tra .zok')
    assert not [n for n in names() if 'Winter' in n or 'Soup' in n], names()
    home()
    f = p.locator('#home .hf').filter(has=p.locator('[data-f="Fwinter"]')).last
    f.wait_for()
    assert 'Winter stall' in f.inner_text() and 'Soup for forty' in f.inner_text()
    # deleted again on home with its pages, an ordinary folder is kept whole
    p.click('[data-f="Fwinter"]', button='right')
    p.locator('#ctx').get_by_text('Delete folder', exact=True).click()
    p.locator('#popf').get_by_text('Delete them', exact=True).click()
    p.wait_for_function("!document.querySelector('[data-f=\"Fwinter\"]')")
    trash()
    assert names()[0] == 'Winter market' and sorted(names()[1:3]) == ['Soup for forty', 'Winter stall'], names()

    # several at once, and a page out of a deleted folder by itself
    row('Winter stall').click()
    row('Sign, wrong green').click(modifiers=['ControlOrMeta'])
    assert p.locator('#tra [data-a=back]').inner_text() == 'Recover 2'
    shot('several')
    p.click('#tra [data-a=back]')
    p.wait_for_selector('#tra .zok')
    assert 'Winter stall' not in names() and 'Winter market' in names()

    # for good: asked first, and Cancel keeps it
    see('Names we did not pick', 'Soggy')
    p.click('#tra [data-a=kill]')
    p.locator('#popf').get_by_text('Cancel', exact=True).click()
    assert 'Names we did not pick' in names()
    p.click('#tra [data-a=kill]')
    p.locator('#popf').get_by_text('Delete forever', exact=True).click()
    p.wait_for_function("!document.querySelector('#tra .zls').innerText.includes('did not pick')")
    home()
    trash()
    assert 'Names we did not pick' not in names()

    # keys: down, Enter recovers, Esc goes home
    p.keyboard.press('ArrowDown')
    assert row(names()[1]).get_attribute('aria-selected') == 'true', names()
    p.keyboard.press('Escape')
    p.wait_for_selector('#home .pgr.now')

    # a page deleted on home is the first one there, with what it said
    page('Loose ideas').click(button='right')
    p.locator('#ctx').get_by_text('Delete', exact=False).last.click()
    p.locator('#popf').get_by_text('Delete', exact=True).click()
    p.wait_for_function("!document.querySelector('#home .hmain').innerText.includes('Loose ideas')")
    trash()
    assert names()[0] == 'Loose ideas' and 'loyalty card' in body.inner_text()

    # a phone: the list, then the picked one over it
    p.set_viewport_size({'width': 390, 'height': 800})
    home()
    trash()
    assert not p.locator('#tra .zv').is_visible()
    shot('phone-list')
    row('Loose ideas').click()
    assert p.locator('#tra .zbody').is_visible() and not p.locator('#tra .zl').is_visible()
    shot('phone-page')
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
    p.click('#tra [data-a=list]')
    assert p.locator('#tra .zl').is_visible()
    p.set_viewport_size({'width': 1440, 'height': 900})

    # everything
    p.click('#tra [data-a=empty]')
    p.locator('#popf').get_by_text('Empty Trash', exact=True).click()
    p.wait_for_selector('#tra .zno')
    shot('empty')
    home()
    trash_empty = p.locator('#home .hside [data-a=BIN]')
    trash_empty.click()
    p.wait_for_selector('#tra .zno')
    assert not errors, errors
    browser.close()
print('trash: ok')
