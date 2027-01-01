"""Signing and writing on an opened PDF: dropped anywhere, dragged, resized, undone, kept, and in the PDF that is downloaded.
Run like palette.py. SHOTS=<folder> saves pictures and the PDFs."""
import base64
import os
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3000/'
SHOTS = os.environ.get('SHOTS')
FILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')


def turned():
    """A one-page PDF shown rotated by 90 degrees."""
    body = b'BT /F 20 Tf 60 700 Td (Turned page) Tj ET'
    objs = [b'<</Type/Catalog/Pages 2 0 R>>', b'<</Type/Pages/Count 1/Kids[4 0 R]>>', b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>',
            b'<</Type/Page/Parent 2 0 R/Rotate 90/MediaBox[0 0 595 842]/Resources<</Font<</F 3 0 R>>>>/Contents 5 0 R>>',
            b'<</Length %d>>\nstream\n%s\nendstream' % (len(body), body)]
    out, at = b'%PDF-1.4\n', []
    for n, obj in enumerate(objs, 1):
        at.append(len(out))
        out += b'%d 0 obj\n%s\nendobj\n' % (n, obj)
    x = len(out)
    return out + b'xref\n0 6\n0000000000 65535 f \n' + b''.join(b'%010d 00000 n \n' % a for a in at) + b'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n' % x


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    p = context.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'pdf' in m.text else None)
    p.goto(URL)

    def annotate(kind):
        p.click('[data-r=an]')
        p.click(f'[data-an={kind}]')

    def shot(name):
        if SHOTS:
            p.wait_for_timeout(300)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def pick(name):
        with p.expect_file_chooser() as chooser:
            p.locator('#mbar .mt', has_text='File').click()
            p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Open")')).hover()
            p.locator('#mbar .ml:text-is("Open")').click()
        chooser.value.set_files(name if isinstance(name, dict) else os.path.join(FILES, name))

    def drawn():
        p.wait_for_selector('#rd .textLayer span', state='attached')
        p.wait_for_timeout(500)

    def near(a, b, slack=2):
        assert abs(a - b) <= slack, (a, b)

    def text_at(x, y, words):
        annotate('tx')
        p.mouse.click(x, y)
        p.wait_for_selector('.pmk.ed textarea')
        p.keyboard.type(words)

    def drag(x, y, dx, dy):
        p.mouse.move(x, y)
        p.mouse.down()
        p.mouse.move(x + dx, y + dy, steps=10)
        p.mouse.up()
        p.wait_for_timeout(100)

    def draw_signature():
        annotate('sg')
        box = p.locator('.sgp').bounding_box()
        for n, (x, y) in enumerate([(.2, .7), (.3, .2), (.35, .75), (.45, .3), (.5, .7), (.7, .5)]):
            p.mouse.move(box['x'] + x * box['width'], box['y'] + y * box['height'], steps=8)
            if not n:
                p.mouse.down()
        p.mouse.up()
        p.get_by_role('button', name='Insert', exact=True).click()

    def download(name):
        with p.expect_download() as got:
            p.click('[data-r=dl]')
        assert got.value.suggested_filename == name, got.value.suggested_filename
        data = open(got.value.path(), 'rb').read()
        if SHOTS:
            got.value.save_as(f'{SHOTS}/{name}')
        return data

    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        p.keyboard.type(reply)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')

    pick('oven.pdf')
    drawn()
    plain = download('oven.pdf')
    assert plain == open(os.path.join(FILES, 'oven.pdf'), 'rb').read()

    # text: click where it goes, write, click away; Esc leaves an empty one out
    page = p.locator('.rdpg').first.bounding_box()
    text_at(page['x'] + 200, page['y'] + 420, 'Approved, with thanks\nTest /home')
    shot('writing')
    p.mouse.click(page['x'] + 600, page['y'] + 700)
    assert p.locator('.pmk .pmkt').inner_text() == 'Approved, with thanks\nTest /home'
    annotate('tx')
    p.mouse.click(page['x'] + 300, page['y'] + 600)
    p.keyboard.press('Escape')
    assert p.locator('.pmk').count() == 1

    # pick it, move it, bigger and blue, change the words
    words = p.locator('.pmk.tx')
    a = words.bounding_box()
    near(a['x'], page['x'] + 200)
    drag(a['x'] + 20, a['y'] + 10, 60, 40)
    b = words.bounding_box()
    near(b['x'], a['x'] + 60); near(b['y'], a['y'] + 40)
    p.get_by_role('button', name='Bigger letters').click()
    p.get_by_role('button', name='Blue').click()
    assert words.bounding_box()['height'] > b['height'] and 'blue' in words.get_attribute('class')
    p.keyboard.press('Control+z')
    p.keyboard.press('Control+z')
    near(words.bounding_box()['height'], b['height'])
    p.keyboard.press('Control+y')
    p.mouse.click(b['x'] + 20, b['y'] + 10)
    if not p.locator('.pmk.ed').count():
        p.mouse.click(b['x'] + 20, b['y'] + 10)
    p.keyboard.type('!')
    p.mouse.click(page['x'] + 600, page['y'] + 700)
    assert words.inner_text().endswith('/home!'), words.inner_text()

    # sign: drawn once, dragged, resized from a corner
    draw_signature()
    sig = p.locator('.pmk:not(.tx)')
    a = sig.bounding_box()
    drag(a['x'] + 40, a['y'] + 20, -80, 60)
    b = sig.bounding_box()
    near(b['x'], a['x'] - 80); near(b['y'], a['y'] + 60)
    drag(b['x'] + b['width'] + 6, b['y'] + b['height'] + 6, 90, 30)
    c = sig.bounding_box()
    assert c['width'] > b['width'] + 40
    near(c['x'], b['x']); near(c['y'], b['y'])
    shot('signed')

    # zoom keeps them where they are on the page
    share = (c['x'] - page['x']) / page['width']
    p.click('[data-r=in]')
    p.wait_for_timeout(500)
    big = p.locator('.rdpg').first.bounding_box()
    near((sig.bounding_box()['x'] - big['x']) / big['width'], share, .005)
    p.click('[data-r=z]')
    p.wait_for_timeout(500)

    # letters Helvetica does not have, and words too long for the page
    text_at(page['x'] + 120, page['y'] + 640, 'اردو, žluťoučký, 日本')
    p.mouse.click(page['x'] + 600, page['y'] + 300)
    text_at(page['x'] + 500, page['y'] + 560, 'This is a long remark that has to go on in the next line because the page ends')
    p.mouse.click(page['x'] + 100, page['y'] + 300)
    assert '\n' in p.locator('.pmk.tx').last.inner_text()

    # kept: away and back
    p.wait_for_timeout(1500)
    p.click('#hmb')
    p.wait_for_selector('.hnew')
    p.locator('#home').get_by_text('oven', exact=True).first.click()
    drawn()
    assert p.locator('.pmk').count() == 4
    near(sig.bounding_box()['x'], c['x'])
    shot('back')

    # the PDF has them; what the file held is still in front, untouched
    data = download('oven signed.pdf')
    assert data.startswith(plain) and len(data) > len(plain) + 1000
    new = data[len(plain):]
    assert b'(Approved, with thanks) Tj' in new and new.count(b'/Subtype /Stamp') == 2 and new.count(b'/Subtype /FreeText') == 2, new[:3000]

    # printing prepares pages with them
    p.evaluate('window.print = () => { window.printed = document.querySelectorAll("#printv img").length }')
    p.keyboard.press('Control+p')
    p.wait_for_function('window.printed > 0', timeout=20000)
    if SHOTS:
        src = p.evaluate('''async () => { const i = document.querySelector('#printv img'), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/jpeg').split(',')[1] }''')
        open(f'{SHOTS}/printed.jpg', 'wb').write(base64.b64decode(src))

    # Delete, and Ctrl+Z
    p.keyboard.press('Escape') if p.locator('.pmk.on').count() else None
    sig.click()
    p.keyboard.press('Delete')
    assert p.locator('.pmk').count() == 3
    p.keyboard.press('Control+z')
    assert p.locator('.pmk').count() == 4

    # a page that is turned, and one with a password
    p.click('#hmb')
    p.wait_for_selector('.hnew')
    pick({'name': 'turned.pdf', 'mimeType': 'application/pdf', 'buffer': turned()})
    p.wait_for_selector('#rd .textLayer span:has-text("Turned")', state='attached')
    p.wait_for_timeout(500)
    page = p.locator('.rdpg').first.bounding_box()
    text_at(page['x'] + 300, page['y'] + 200, 'Upright')
    p.mouse.click(page['x'] + 700, page['y'] + 60)
    annotate('sg')
    p.locator('.sgk button').first.click()
    p.wait_for_timeout(200)
    shot('turned')
    download('turned signed.pdf')
    p.click('#hmb')
    p.wait_for_selector('.hnew')
    pick('locked.pdf')
    p.wait_for_selector('#opw[open]')
    p.keyboard.type('bread')
    p.keyboard.press('Enter')
    drawn()
    annotate('sg')
    p.locator('.sgk button').first.click()
    p.wait_for_timeout(200)
    data = download('locked signed.pdf')
    assert b'/Encrypt' in data

    assert not errors, errors
    browser.close()
