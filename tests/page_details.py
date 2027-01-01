"""Version history and Details of a page, from File > This scratch and from right-clicks.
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
    facts = lambda: p.evaluate("""Object.fromEntries([...document.querySelectorAll('#popb .pgd dt')].map(d => {
        const v = d.nextSibling, s = v.querySelector('small'); return [d.textContent, [v.firstChild.textContent, s ? s.textContent : '']]; }))""")

    def home():
        p.click('#hmb')
        p.wait_for_selector('#home .pgr.now')

    def row(name):
        return p.locator('#home .hr[data-k]').filter(has=p.get_by_text(name, exact=True)).first

    def this_page(item):
        p.mouse.move(700, 800)
        p.locator('#mbar').get_by_text('File', exact=True).click()
        p.locator('.mi:visible', has_text='This scratch').first.hover(position={'x': 40, 'y': 9})
        p.locator('.mi:visible').get_by_text(item, exact=True).click()

    def details():
        p.wait_for_selector('#pop.on .pgd')
        p.wait_for_function("!document.querySelector('#popb').textContent.includes('Looking…')")
        return facts()

    # the panel: every version, what one changed, a label, restore, and the way back
    row('Opening week').click()
    p.wait_for_function("document.querySelector('#ta').value.includes('Who does what')")
    now = text()
    this_page('Version history')
    p.wait_for_selector('#hist:not([hidden])')
    assert p.locator('#hlist .he').count() == 5  # the page now, and four versions
    p.locator('#hlist .he', has_text='everyone agreed').click()
    assert 'menus, shelf' in p.locator('#htext .ha').first.inner_text()
    p.locator('#hlist .he.on').get_by_text('Label', exact=True).click()
    p.keyboard.type('second label')
    p.keyboard.press('Enter')
    p.wait_for_selector('#hlist .he.on .lb >> text=second label')
    p.click('#hx')
    assert p.locator('#hist').is_hidden() and text() == now
    assert 'ESC=COMMANDS' in p.locator('#escb .key').inner_text()
    this_page('Version history')
    p.locator('#hlist .he', has_text='everyone agreed').click()
    p.locator('#hlist .he.on').get_by_text('Restore', exact=True).click()
    p.wait_for_function("document.querySelector('#ta').value.endsWith('door, coffee, bread')")
    this_page('Version history')
    p.wait_for_selector('#hlist >> text=before restoring')  # what was there is kept
    p.keyboard.press('Escape')
    p.wait_for_selector('#hist', state='hidden')

    # Details of the open page
    this_page('Details')
    f = details()
    assert f['Kind'][0] == 'Scratch page' and f['Folder'][0] == 'Low Tide Café' and f['Owner'][0] == 'Robin (you)', f
    assert f['Shared with'][0] == 'Only you' and f['Marked'][0] == 'Starred' and f['Versions'][0].startswith('5 '), f
    assert f['Size'][0] == f"{len(text().encode())} bytes" and f['Last edited'][1] == 'Just now' and '2026' not in f['Size'][0], f
    p.locator('#popf').get_by_text('Version history', exact=True).click()
    p.wait_for_selector('#hist:not([hidden])')
    p.keyboard.press('Escape')

    # from a right-click on home, without opening the page
    home()
    row('Opening party').click(button='right')
    p.locator('#ctx').get_by_text('Details', exact=True).click()
    f = details()
    assert f['Shared with'][0] == 'Mia and Tom' and p.locator('#home').is_visible(), f
    p.keyboard.press('Escape')
    row('Packing list').click(button='right')
    p.locator('#ctx').get_by_text('Details', exact=True).click()
    f = details()
    assert f['Shared with'][0] == 'Anyone with the link' and 'Until' in f['Shared with'][1], f
    p.keyboard.press('Escape')
    row('Oven manual').click(button='right')
    p.locator('#ctx').get_by_text('Details', exact=True).click()
    f = details()
    assert f['Kind'][0] == 'PDF' and 'Oven manual.pdf' in f['Created'][1] and 'Length' not in f, f
    p.keyboard.press('Escape')
    row('Lisbon, day by day').click(button='right')
    p.locator('#ctx').get_by_text('Details', exact=True).click()
    f = details()
    assert '1 picture' in f['Size'][1], f
    p.keyboard.press('Escape')
    row('Lemon tart').click(button='right')
    p.locator('#ctx').get_by_text('Version history', exact=True).click()
    p.wait_for_selector('#hlist .he >> text=the winner')
    p.keyboard.press('Escape')

    # a page with a drawing: its marker never shows among the words
    home()
    row('Logo sketches').click()
    p.wait_for_function("document.querySelector('#ta').value.startsWith('Two ideas')")
    this_page('Version history')
    p.wait_for_selector('#hlist .he')
    assert p.locator('#htext').text_content() == 'Two ideas for the sign. The cup is the one, I think. #cafe'
    p.keyboard.press('Escape')

    assert not errors, errors
    browser.close()
