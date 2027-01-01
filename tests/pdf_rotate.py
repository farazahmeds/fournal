"""The round arrow on an opened PDF: the page on screen turns a quarter to the right each time, what is on it turns along and can still be
moved and changed, Ctrl+Z, kept, and turned in the PDF that is downloaded. Run like palette.py (needs pypdf too). SHOTS=<folder> saves pictures."""
import io
import os
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

URL = 'http://127.0.0.1:3000/'
SHOTS = os.environ.get('SHOTS')


def made(words, turn=0):
    """A PDF with one page for each word, and a box at the top left of each."""
    n = len(words)
    objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Count %d/Kids[%s]>>' % (n, ' '.join(f'{4 + i * 2} 0 R' for i in range(n))),
            '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
    for i, w in enumerate(words):
        body = f'0.9 0.3 0.2 rg 0 802 40 40 re f 0 g BT /F 30 Tf 60 722 Td ({w} first line) Tj 0 -36 Td ({w} second line) Tj ET'
        objs += [f'<</Type/Page/Parent 2 0 R/Rotate {turn}/MediaBox[0 0 595 842]/Resources<</Font<</F 3 0 R>>>>/Contents {5 + i * 2} 0 R>>',
                 f'<</Length {len(body)}>>\nstream\n{body}\nendstream']
    out, at = '%PDF-1.4\n', []
    for i, o in enumerate(objs, 1):
        at.append(len(out))
        out += f'{i} 0 obj\n{o}\nendobj\n'
    x = len(out)
    return (out + f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n' + ''.join(f'{a:010d} 00000 n \n' for a in at) + f'trailer\n<</Size {len(objs) + 1}/Root 1 0 R>>\nstartxref\n{x}\n%%EOF\n').encode()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    p = context.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'pdf' in m.text else None)
    p.goto(URL)

    def shot(name):
        if SHOTS:
            p.wait_for_timeout(500)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def pick(name, data):
        with p.expect_file_chooser() as chooser:
            p.locator('#mbar .mt', has_text='File').click()
            p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Open")')).hover()
            p.locator('#mbar .ml:text-is("Open")').click()
        chooser.value.set_files({'name': name, 'mimeType': 'application/pdf', 'buffer': data})
        p.wait_for_selector('#rd .textLayer span', state='attached')
        p.wait_for_timeout(300)

    def box(css, n=0):
        return p.locator(css).nth(n).bounding_box()

    def frac(css, n=0, page=0):
        """Where the middle of something is on its page, from 0 to 1."""
        b, g = box(css, n), box('.rdpg', page)
        return (b['x'] + b['width'] / 2 - g['x']) / g['width'], (b['y'] + b['height'] / 2 - g['y']) / g['height']

    def near(a, b, by=.012):
        assert abs(a[0] - b[0]) < by and abs(a[1] - b[1]) < by, (a, b)

    def sideways(n=0):
        b = box('.rdpg', n)
        return b['width'] > b['height']

    def rotate():
        p.click('[data-r=ro]')
        p.wait_for_timeout(500)

    def download(name):
        with p.expect_download() as got:
            p.click('[data-r=dl]')
        data = open(got.value.path(), 'rb').read()
        if SHOTS:
            open(f'{SHOTS}/{name}.pdf', 'wb').write(data)
        return PdfReader(io.BytesIO(data))

    def annotate(kind):
        p.click('[data-r=an]')
        p.click(f'[data-an={kind}]')

    def write(kind, x, y, t):
        g = box('.rdpg')
        annotate(kind)
        p.mouse.click(g['x'] + x * g['width'], g['y'] + y * g['height'])
        p.wait_for_selector('.pmk.ed textarea')
        p.keyboard.type(t)
        p.keyboard.press('Escape')
        p.keyboard.press('Escape')

    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        p.keyboard.type(reply)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')

    pick('letters.pdf', made(['Alpha', 'Bravo', 'Charlie']))
    write('tx', .2, .3, 'Some words on it')
    write('nt', .5, .4, 'A note')
    write('cm', .8, .1, 'A comment')
    annotate('hl')
    w = box('#rd .textLayer span')
    p.mouse.move(w['x'] + 3, w['y'] + w['height'] / 2)
    p.mouse.down()
    p.mouse.move(w['x'] + w['width'] - 3, w['y'] + w['height'] / 2, steps=5)
    p.mouse.up()
    p.keyboard.press('Escape')
    T, N, C, H = '.pmk.tx:not(.nt)', '.pmk.nt', '.pmk.cm', '.rdh i'
    at = {k: frac(k) for k in (T, N, C, H)}
    words = frac('#rd .textLayer span')
    wide = box('.rdpg', 1)['width']
    shot('0')

    # each click a quarter to the right: everything goes round with the paper, and the other pages stay
    for turn in range(1, 5):
        rotate()
        assert sideways() == bool(turn % 2) and not sideways(1) and abs(box('.rdpg', 1)['width'] - wide) < wide * .03, (turn, box('.rdpg'), box('.rdpg', 1), wide)
        at = {k: (1 - y, x) for k, (x, y) in at.items()}
        words = (1 - words[1], words[0])
        for k in at:
            near(frac(k), at[k])
        near(frac('#rd .textLayer span'), words)
        near(frac(H), frac('#rd .textLayer span'), .03)
        shot(str(turn))
    p.keyboard.press('Control+z')
    p.wait_for_function("document.querySelector('.rdpg').offsetWidth > 0")
    p.wait_for_timeout(400)
    assert sideways()
    for _ in range(3):
        p.keyboard.press('Control+z')
        p.wait_for_timeout(200)
    assert not sideways()
    rotate()

    # text that is turned: dragged, made bigger at a corner, and written in
    a = box(T)
    p.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2)
    p.mouse.down()
    p.mouse.move(a['x'] + a['width'] / 2 - 150, a['y'] + a['height'] / 2 + 60, steps=6)
    p.mouse.up()
    p.wait_for_timeout(200)
    b = box(T)
    assert abs(b['x'] - a['x'] + 150) < 3 and abs(b['y'] - a['y'] - 60) < 3 and b['height'] > b['width'], (a, b)
    c = box(T + ' i[data-c="2"]')
    p.mouse.move(c['x'] + 5, c['y'] + 5)
    p.mouse.down()
    p.mouse.move(c['x'] + 15, c['y'] + 65, steps=6)
    p.mouse.up()
    p.wait_for_timeout(200)
    a, b = b, box(T)
    assert b['height'] > a['height'] * 1.2 and abs(b['x'] - a['x']) < 3 and abs(b['y'] - a['y']) < 3, (a, b)
    shot('picked')
    p.keyboard.press('Enter')
    p.keyboard.type(' and more')
    shot('writing')
    p.keyboard.press('Escape')
    p.keyboard.press('Escape')
    assert box(T)['height'] > b['height'] * 1.2 and abs(box(T)['y'] - b['y']) < 3
    # new text stands upright on the turned page
    write('tx', .15, .6, 'Written after')
    last = p.locator(T, has_text='Written after').bounding_box()
    assert last['width'] > last['height']
    shot('mixed')

    # words that run down the page are highlighted line by line
    annotate('hl')
    lines = [box('#rd .textLayer span', i) for i in range(2)]
    p.mouse.move(lines[0]['x'] + lines[0]['width'] / 2, lines[0]['y'] + 4)
    p.mouse.down()
    p.mouse.move(lines[1]['x'] + lines[1]['width'] / 2, lines[1]['y'] + lines[1]['height'] - 4, steps=6)
    p.mouse.up()
    p.keyboard.press('Escape')
    assert p.locator(H).count() == 3, p.locator(H).count()
    p.keyboard.press('Control+z')

    # in the PDF: this page turned, the others not, and the words and marks there
    r = download('turned')
    assert [x.rotation for x in r.pages] == [90, 0, 0] and 'Alpha first line' in r.pages[0].extract_text()
    assert len(r.pages[0]['/Annots']) >= 5

    # two pages away: the page asked for is the one that turns, also when it is low
    p.fill('[data-r=no]', '3')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    rotate()
    rotate()
    assert p.input_value('[data-r=no]') == '3'
    # kept after a reload; find still works on it
    p.wait_for_timeout(1500)
    p.click('#hmb')
    p.wait_for_selector('.hnew')
    p.reload()
    p.wait_for_selector('.hnew')
    p.locator('#home .hr[data-src=pdf]', has_text='letters').click()
    p.wait_for_selector('#rd .textLayer span', state='attached')
    p.wait_for_timeout(500)
    assert sideways() and not sideways(1)
    assert [x.rotation for x in download('kept').pages] == [90, 0, 180]
    p.keyboard.press('Control+f')
    p.keyboard.type('Charlie')
    p.wait_for_function("document.querySelector('[data-r=fc]').textContent === '1 of 2'")
    p.keyboard.press('Escape')

    # removing a page before it: the turn goes with its page
    p.click('[data-r=ed]')
    p.click('[data-ed=rm]')
    p.locator('.rdpn input[data-first]').fill('2')
    p.keyboard.press('Enter')
    p.wait_for_function("document.querySelectorAll('.rdpg').length === 2")
    p.wait_for_timeout(500)
    assert [x.rotation for x in download('removed').pages] == [90, 180]

    # printing makes its pictures from the turned pages
    p.evaluate('window.print = () => {}')
    p.click('#rd .rdp', position={'x': 5, 'y': 300})
    p.keyboard.press('Control+p')
    p.wait_for_function("document.querySelectorAll('#printv img').length === 2")
    assert p.evaluate("[...document.querySelectorAll('#printv img')].map(i => i.naturalWidth > i.naturalHeight)") == [True, False]

    # a PDF that has a turn of its own; the menu; a locked page
    p.wait_for_timeout(1200)
    p.click('#hmb')
    p.wait_for_selector('.hnew')
    pick('side.pdf', made(['Kilo'], 270))
    assert sideways()
    x0 = frac('#rd .textLayer span')
    p.locator('#mbar .mt', has_text='Edit').click()
    p.locator('#mbar .ml:text-is("Rotate PDF page")').click()
    p.wait_for_timeout(500)
    assert not sideways()
    near(frac('#rd .textLayer span'), (1 - x0[1], x0[0]))
    shot('upright')
    assert download('upright').pages[0].rotation == 0
    p.click('#lkb')
    p.wait_for_timeout(300)
    rotate()
    assert not sideways()
    p.click('#lkb')

    # phone: a turned page fits the screen, and quick clicks all count
    p.set_viewport_size({'width': 390, 'height': 800})
    p.wait_for_timeout(500)
    for _ in range(5):
        p.click('[data-r=ro]')
    p.wait_for_timeout(800)
    b = box('.rdpg')
    assert b['width'] > b['height'] and b['x'] >= 0 and b['x'] + b['width'] <= 390, b
    shot('phone')
    b = box('.rdb')
    assert b['x'] >= 0 and b['x'] + b['width'] <= 390

    assert not errors, errors
    browser.close()
