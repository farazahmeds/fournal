"""Run with Python Playwright and Chromium against a local Fournal server."""
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000')
    for prompt, answer in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'),
                           ('NAME:', 'Test'), ('NEW PASSWORD:', 'testing123'),
                           ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("prompt => document.querySelector('#pl').textContent.trim() === prompt", arg=prompt)
        p.keyboard.type(answer)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')
    def order():
        """The columns as shown: 'J/T X' is T0D0 below Journal, Scratch beside them."""
        return p.evaluate("""[...document.querySelectorAll('.hstk')].map(
            s => [...s.querySelectorAll('.hcol')].map(c => c.dataset.p).join('/')).join(' ')""")
    def toggle(name):
        p.click('.hcustom')
        p.locator('#ctx .ml').get_by_text(name, exact=True).click()
    # the week ahead takes a column's room at the right; without it, three sections fit beside each other here
    toggle('The week ahead')
    assert p.locator('.hweek').count() == 0
    def box(c, part=''):
        return p.locator(f'[data-p="{c}"] {part}' if part else f'[data-p="{c}"]').bounding_box()
    def drag(a, x, y, says):
        h = box(a, '.hmove')
        p.mouse.move(h['x'] + 5, h['y'] + 5)
        p.mouse.down()
        p.mouse.move(x, y, steps=8)
        assert p.locator('.hghost span').inner_text() == says, p.locator('.hghost span').inner_text()
        p.mouse.up()
        assert p.locator('.hghost,.hdrop').count() == 0
    def onto(a, b, says):  # the middle of a section, under its heading
        r, h = box(b), box(b, '.hlab')
        drag(a, r['x'] + r['width'] / 2, max(r['y'] + r['height'] * .7, h['y'] + h['height'] + 12), says)
    def swap(a, b):
        r = box(b, '.hmove')
        drag(a, r['x'] + 5, r['y'] + 5, 'swap with ' + p.locator(f'[data-p="{b}"] .hmove').inner_text().capitalize().replace('T0d0', 'T0D0'))
    def beside(a, b, side):
        r = box(b)
        drag(a, r['x'] + (r['width'] - 8 if side == 'right' else -18), r['y'] + 60, f'{side} of ' + p.locator(f'[data-p="{b}"] .hmove').text_content())

    assert order() == 'J X'
    swap('X', 'J')
    assert order() == 'X J', order()
    onto('J', 'X', 'below Scratch')
    assert order() == 'X/J', order()
    assert box('J')['y'] > box('X')['y'] + box('X')['height']
    drag('J', box('X')['x'] + 200, box('X')['y'] + 4, 'above Scratch')
    assert order() == 'J/X', order()
    beside('X', 'J', 'right')
    assert order() == 'J X', order()
    # below a short column, on the empty part of the page
    r = box('X')
    drag('J', r['x'] + 200, 800, 'below Scratch')
    assert order() == 'X/J', order()
    beside('J', 'X', 'left')
    assert order() == 'J X', order()
    # Escape puts it back
    h, r = box('J', '.hmove'), box('X')
    p.mouse.move(h['x'] + 5, h['y'] + 5)
    p.mouse.down()
    p.mouse.move(r['x'] + 200, 700, steps=5)
    p.keyboard.press('Escape')
    p.mouse.up()
    assert order() == 'J X' and p.locator('.hghost,.hdrop').count() == 0

    toggle('T0D0')
    assert order() == 'J X T', order()
    p.fill('#htn', 'Keep this draft')
    p.locator('[data-p=T] .hmove').hover()
    p.click('[data-p=T] .hremove')
    assert order() == 'J X T'
    onto('T', 'J', 'below Journal')
    assert order() == 'J/T X', order()
    assert p.input_value('#htn') == 'Keep this draft'
    p.fill('#htn', '')
    toggle('Boards')
    assert order() == 'J/T X/B', order()
    toggle('Time capsule')
    assert order() == 'J/T/C X/B', order()
    # the menu does the same
    p.locator('[data-p=C] .hmove').click()
    p.locator('#ctx').get_by_text('Move below').click()
    p.locator('#ctx .mn .mn').get_by_text('Scratch', exact=True).click()
    assert order() == 'J/T X/C/B', order()
    p.locator('[data-p=C] .hmove').click()
    p.locator('#ctx').get_by_text('Move to its own column').click()
    assert order() == 'J/T X/B C', order()
    p.locator('[data-p=J] .hmove').click()
    p.locator('#ctx').get_by_text('Swap with Scratch').click()
    assert order() == 'X/T J/B C', order()
    p.reload()
    p.wait_for_selector('.hcustom')
    assert order() == 'X/T J/B C', order()

    # a phone: one column, dragged up goes above and dragged down goes below
    p.set_viewport_size({'width': 390, 'height': 820})
    p.locator('[data-p=C] .hmove').scroll_into_view_if_needed()
    r = box('B', '.hlab')
    drag('C', 150, r['y'] + 8, 'above Boards')
    assert order() == 'X/T J/C/B', order()
    # held at the bottom edge the page scrolls along
    p.evaluate("document.querySelector('#home').scrollTop=0")
    p.locator('[data-p=X] .hmove').scroll_into_view_if_needed()
    h = box('X', '.hmove')
    p.mouse.move(h['x'] + 5, h['y'] + 5)
    p.mouse.down()
    p.mouse.move(150, 770, steps=8)
    p.wait_for_function("document.querySelector('.hghost span').textContent === 'below Boards'")
    p.mouse.up()
    assert order() == 'T J/C/B/X', order()
    for c in 'TJCBX':
        p.click(f'[data-p="{c}"] .hremove')
    assert order() == ''
    toggle('Journal')
    toggle('Scratch')
    assert order() == 'J X'

    # lists kept before sections could be stacked
    p.set_viewport_size({'width': 1440, 'height': 900})
    for kept, shown in [('DAILY SCRATCH T0D0 BOARDS', 'J/T X/B'), ('DAILY SCRATCH T0D0 BOARDS CAPSULE', 'J/B X/C T')]:
        p.evaluate("""v => { for (const k of Object.keys(localStorage)) if (k.endsWith('homeparts')) localStorage.setItem(k, JSON.stringify(v));
            for (const k of Object.keys(localStorage)) if (k.endsWith('prefs')) { const o=JSON.parse(localStorage.getItem(k)); if (o) { o.HOMEPAGE=v; localStorage.setItem(k, JSON.stringify(o)); } } }""", kept)
        p.reload()
        p.wait_for_selector('.hcustom')
        assert order() == shown, order()
    assert not errors, errors
    browser.close()
