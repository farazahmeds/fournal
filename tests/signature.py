"""Signatures: drawn, kept, inserted, dragged, resized, undone, on paper and in a PDF.
Run like palette.py. SHOTS=<folder> saves pictures of the steps."""
import os
import re
import zlib
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3000/'
SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    p = context.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto(URL)

    def shot(name):
        if SHOTS:
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def answer(text, reply):
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        p.keyboard.type(reply)
        p.keyboard.press('Enter')

    def sig():
        p.wait_for_timeout(120)
        return p.locator('#sigs .sig').first.bounding_box()

    def near(a, b, slack=2):
        assert abs(a - b) <= slack, (a, b)

    def sign():
        p.locator('#ta').press_sequentially(' /sign')
        p.keyboard.press('Enter')
        p.wait_for_selector('#sigw .sgp')

    def stroke(points):
        box = p.locator('.sgp').bounding_box()
        for n, (x, y) in enumerate(points):
            p.mouse.move(box['x'] + x * box['width'], box['y'] + y * box['height'], steps=8)
            if not n:
                p.mouse.down()
        p.mouse.up()

    def drag(x, y, dx, dy):
        p.mouse.move(x, y)
        p.mouse.down()
        p.mouse.move(x + dx, y + dy, steps=10)
        p.mouse.up()

    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        answer(text, reply)
    p.wait_for_selector('.hnew')
    p.keyboard.press('1')
    p.wait_for_selector('#inkSwitch')
    p.keyboard.type('Dear all,\n\nthe tables arrive on Friday.\n\nKind regards,')

    # draw: undo a stroke, start over, nothing to insert while empty
    sign()
    insert = p.get_by_role('button', name='Insert', exact=True)
    assert insert.is_disabled()
    stroke([(.2, .7), (.3, .2), (.35, .75), (.45, .3), (.5, .7), (.7, .5)])
    stroke([(.2, .8), (.8, .78)])
    d = "document.querySelector('.sgp path').getAttribute('d').split('M').length - 1"
    assert p.evaluate(d) == 2
    p.keyboard.press('Control+z')
    assert p.evaluate(d) == 1
    p.get_by_role('button', name='Start over').click()
    assert insert.is_disabled()
    p.get_by_role('radio', name='Blue').click()
    stroke([(.2, .7), (.3, .2), (.35, .75), (.45, .3), (.5, .7), (.7, .5)])
    shot('window')
    insert.click()

    # on the page, under the last line, and the words are as they were
    first = sig()
    assert 'on' in p.locator('.sig').get_attribute('class')
    text = p.input_value('#ta').rstrip()
    assert text.endswith('Kind regards,') and '/sign' not in text
    shot('inserted')

    # drag, resize from a corner, undo both, redo
    drag(first['x'] + 40, first['y'] + 20, 300, 60)
    moved = sig()
    near(moved['x'], first['x'] + 300); near(moved['y'], first['y'] + 60)
    drag(moved['x'] + moved['width'] + 7, moved['y'] + moved['height'] + 7, 120, 40)
    big = sig()
    assert big['width'] > moved['width'] + 60
    near(big['width'] / big['height'], moved['width'] / moved['height'], .05)
    near(big['x'], moved['x']); near(big['y'], moved['y'])
    p.keyboard.press('Control+z')
    near(sig()['width'], moved['width'])
    p.keyboard.press('Control+z')
    near(sig()['x'], first['x'])
    p.keyboard.press('Control+y')
    p.keyboard.press('Control+y')
    near(sig()['width'], big['width'])

    # writing above it takes it along, deleting that brings it back; what is written after it leaves it alone
    p.focus('#ta')
    p.keyboard.press('Control+Home')
    p.keyboard.type('One\nTwo\n')
    row = p.evaluate("parseFloat(getComputedStyle(document.querySelector('#mir')).lineHeight)")
    near(sig()['y'], big['y'] + 2 * row, 3)
    for _ in range(8):
        p.keyboard.press('Backspace')
    near(sig()['y'], big['y'])
    p.keyboard.press('Control+a')
    p.keyboard.press('Delete')
    p.keyboard.press('Control+z')
    near(sig()['y'], big['y'])
    p.keyboard.press('Control+End')
    p.keyboard.type('\nTest')
    near(sig()['y'], big['y'])

    # DELETE takes it off, Ctrl+Z brings it back; another text size and a phone keep it at its line
    p.mouse.click(big['x'] + 30, big['y'] + 20)
    p.keyboard.press('Delete')
    p.wait_for_timeout(100)
    assert p.locator('.sig').count() == 0
    p.keyboard.press('Control+z')
    near(sig()['x'], big['x'])
    p.set_viewport_size({'width': 390, 'height': 800})
    p.wait_for_timeout(300)
    small = sig()
    assert small['x'] >= 0 and small['x'] + small['width'] <= 390, small
    shot('phone')
    p.set_viewport_size({'width': 1440, 'height': 900})
    p.wait_for_timeout(300)
    near(sig()['x'], big['x']); near(sig()['y'], big['y'])

    # still there after a reload of the page's text (home and back)
    p.wait_for_timeout(1500)
    p.click('#hmb')
    p.wait_for_selector('.hnew')
    shot('home')
    p.keyboard.press('1')
    p.wait_for_selector('#sigs .sig', state='visible')
    near(sig()['x'], big['x']); near(sig()['y'], big['y'])

    # kept: the window offers it, one click inserts it
    p.focus('#ta')
    p.keyboard.press('Control+End')
    p.keyboard.type('\n')
    sign()
    p.locator('.sgk button').first.wait_for()
    shot('kept')
    p.locator('.sgk button').first.click()
    p.wait_for_timeout(200)
    assert p.locator('.sig').count() == 2
    p.keyboard.press('Delete')
    p.wait_for_timeout(200)
    assert p.locator('.sig').count() == 1

    # on paper
    p.evaluate("window.dispatchEvent(new Event('beforeprint'))")
    assert p.locator('#printv .psig path').count() == 1
    if SHOTS:
        p.pdf(path=f'{SHOTS}/print.pdf', prefer_css_page_size=True, format='A4')

    # in a PDF, as lines (its colour, and curves)
    with p.expect_download() as got:
        p.locator('#ta').press_sequentially(' /export pdf')
        p.keyboard.press('Enter')
    raw = open(got.value.path(), 'rb').read()
    if SHOTS:
        open(f'{SHOTS}/export.pdf', 'wb').write(raw)
    streams = b''
    for part in re.findall(rb'stream\n(.*?)\nendstream', raw, re.S):
        try:
            streams += zlib.decompress(part)
        except zlib.error:
            pass
    assert b'0.106 0.247 0.612 RG' in streams and b' c\n' in streams

    assert not errors, errors
    browser.close()
