"""The Scratch panel beside a page: folders start closed, except around the page on show. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    row = lambda name: p.locator('#xpin .xr', has=p.get_by_text(name, exact=True)).first

    def unfolded():
        return sorted(p.locator('#xpin .xf.open > .xr .nm').all_inner_texts())

    def visit(name):
        row(name).click()
        p.wait_for_selector(f'#xpin .xr.xc:has-text("{name}")', state='attached')
        p.wait_for_timeout(400)

    def start():
        p.goto('http://127.0.0.1:3000/?demo')
        p.wait_for_selector('#home .pgr.now')
        p.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
        p.wait_for_selector('#xstrip .tree')
        p.wait_for_timeout(800)
        if not p.is_visible('#xpin .xr'):
            p.click('#xstrip .tree')
        p.wait_for_selector('#xpin .xr.xc')
        p.wait_for_timeout(800)

    def in_view():
        return p.evaluate('''() => { const a = document.querySelector('#xpin .xpb').getBoundingClientRect(),
          b = document.querySelector('#xpin .xr.xc').getBoundingClientRect(); return b.height > 0 && b.top >= a.top - 1 && b.bottom <= a.bottom + 1; }''')

    start()
    assert unfolded() == [], unfolded()                      # a loose page: all closed
    row('Trips').click()
    assert unfolded() == ['Trips']
    visit('Packing list')
    visit('Loose ideas')
    assert unfolded() == ['Trips'], unfolded()               # opened by hand: stays

    # a page opened by its tab brings its folder with it, which closes again after it
    row('Trips').click()
    assert unfolded() == []
    p.locator('#xtabs .xt', has_text='Packing list').click()
    p.wait_for_timeout(500)
    assert unfolded() == ['Trips'] and in_view()
    row('Trips').click()
    assert unfolded() == []                                  # it can be closed around the open page too
    p.locator('#xtabs .xt', has_text='Loose ideas').click()
    p.wait_for_timeout(500)
    p.locator('#xtabs .xt', has_text='Packing list').click()
    p.wait_for_timeout(500)
    assert unfolded() == ['Trips']
    visit('Loose ideas')
    assert unfolded() == [], unfolded()

    # a folder in a folder: both open, and the page is scrolled into view in a low window
    row('Low Tide Café').click()
    row('Menu').click()
    visit('Lemon tart')
    row('Low Tide Café').click()
    visit('Loose ideas')
    p.set_viewport_size({'width': 1440, 'height': 330})
    p.locator('#xpin .xpb').evaluate('e => e.scrollTop = e.scrollHeight')
    p.locator('#xtabs .xt', has_text='Lemon tart').click()
    p.wait_for_timeout(600)
    assert unfolded() == ['Low Tide Café', 'Menu'] and in_view(), unfolded()
    p.locator('#xpin .xpb').evaluate('e => e.scrollTop = 0')
    p.locator('#xtabs .xt', has_text='Loose ideas').click()
    p.wait_for_timeout(600)
    assert in_view()
    p.set_viewport_size({'width': 1440, 'height': 900})
    if os.environ.get('SHOT'):
        visit('Loose ideas'); p.screenshot(path=os.environ['SHOT'] + '-loose.png')

    start()                                                  # opened again: closed again
    assert unfolded() == [], unfolded()

    # side by side: the folder of the page in the other pane stays open too
    row('Trips').click()
    visit('Packing list')
    row('Trips').click()
    p.locator('#xtabs .xt', has_text='Packing list').click(button='right')
    p.locator('#ctx .mi', has_text='Split right').click()
    p.wait_for_timeout(500)
    p.locator('.xt:visible', has_text='Loose ideas').first.click()
    p.wait_for_timeout(500)
    assert row('Loose ideas').evaluate("e => e.classList.contains('xc')")
    assert p.locator('.xpane:visible').count() and unfolded() == ['Trips'], unfolded()
    start()

    # a phone: the panel lies over the page
    p.click('#xpin [data-x=hide]')
    p.set_viewport_size({'width': 390, 'height': 800})
    p.wait_for_timeout(300)
    p.click('#xstrip .tree')
    row('Trips').click()
    assert unfolded() == ['Trips']
    p.wait_for_timeout(300)
    if os.environ.get('SHOT'):
        p.screenshot(path=os.environ['SHOT'] + '-phone.png')
    row('Packing list').click()
    p.wait_for_timeout(800)
    p.click('#xstrip .tree')
    p.wait_for_timeout(500)
    assert unfolded() == ['Trips'] and in_view()
    assert not errors, errors
    browser.close()
