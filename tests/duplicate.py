"""Duplicating a scratch page, and what the copies are called.
Run like demo.py (served on port 3000, CHROMIUM=path): it works in the demo's pages."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000/?demo')
    p.wait_for_selector('#home .pgr.now')
    text = lambda: p.evaluate("document.querySelector('#ta').value")
    visible = lambda: p.evaluate("[...document.querySelectorAll('#mbar .mi .ml')].filter(x => x.offsetParent).map(x => x.textContent)")

    def home():
        p.click('#hmb')
        p.wait_for_selector('#home .pgr.now')

    def row(name):
        return p.locator('#home .hr[data-k]').filter(has=p.get_by_text(name, exact=True)).first

    def file_menu(label):
        p.mouse.move(700, 800)
        p.locator('#mbar').get_by_text('File', exact=True).click()
        r = p.locator('#mbar .mi', has=p.locator(f':scope > .ml:text-is("{label}")'))
        assert r.locator(':scope > svg.mg > *').count()  # its picture
        r.hover(position={'x': 40, 'y': 9})

    def duplicate(name):
        file_menu('This scratch')
        p.locator('.mi:visible').get_by_text('Duplicate', exact=True).click()
        p.wait_for_selector(f'#toast.on >> text=You are now on "{name}".')

    # from the menu: the copy opens, with the same words, in the same folder
    row('Opening week').click()
    p.wait_for_function("document.querySelector('#ta').value.includes('Who does what')")
    words = text()
    duplicate('Opening week copy')
    assert text() == words
    # writing on the copy leaves the original alone; a copy of a copy counts on
    p.keyboard.type(' only on the copy')
    duplicate('Opening week copy 2')
    assert text().endswith('only on the copy')
    home()
    for name in ('Opening week', 'Opening week copy', 'Opening week copy 2'):
        assert row(name).count() == 1, name
    row('Opening week').click()
    p.wait_for_function('words => document.querySelector("#ta").value === words', arg=words)

    # a code page keeps its ending; one there is already is counted
    home()
    for name, copy in (('prices.py', 'prices copy.py'), ('prices.py', 'prices copy 2.py'), ('prices copy.py', 'prices copy 3.py'), ('Packing list', 'Packing list copy 2')):
        row(name).click(button='right')
        p.locator('#ctx').get_by_text('Duplicate', exact=True).click()
        row(copy).wait_for()

    # the command does the same
    row('Loose ideas').click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    for _ in range(4):
        p.keyboard.press('Escape')
        p.wait_for_timeout(300)
        if p.evaluate("document.activeElement.id === 'ki'"):
            break
    p.keyboard.type('DUPLICATE')
    p.keyboard.press('Enter')
    p.wait_for_selector('#toast.on >> text=You are now on "Loose ideas copy".')

    # its tab too
    p.locator('.xt:visible', has_text='Loose ideas copy').first.click(button='right')
    p.locator('#ctx').get_by_text('Duplicate', exact=True).click()
    p.wait_for_selector('#toast.on >> text=You are now on "Loose ideas copy 2".')
    if os.environ.get('SHOT'):
        file_menu('This scratch')
        p.wait_for_timeout(300)
        p.screenshot(path=os.environ['SHOT'])
        p.keyboard.press('Escape')

    # a day is not a scratch page: the menu says so, and has no Duplicate
    home()
    p.locator('#home .pgr.now').click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    file_menu('This day')
    assert 'Duplicate' not in visible() and 'Details' in visible() and 'This scratch' not in visible(), visible()
    p.keyboard.press('Escape')

    assert not errors, errors
    browser.close()
