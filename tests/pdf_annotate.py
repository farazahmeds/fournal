"""The Annotate menu of an opened PDF: its row, highlight, comment, note, image and link, undone, kept, locked, in the PDF
that is downloaded (read back with pypdf), and in a page file. Text and signatures: pdf_marks.py.
Run like palette.py; needs pypdf too. SHOTS=<folder> saves pictures and the PDFs."""
import io
import os
import struct
import zlib
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

URL = 'http://127.0.0.1:3000/'
SHOTS = os.environ.get('SHOTS')
FILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')


def png(w, h):
    """A picture: teal, see-through at the left."""
    raw = b''.join(b'\0' + b''.join(bytes((20, 140, 140, 0 if x < w // 4 else 255)) for x in range(w)) for _ in range(h))
    part = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + part(b'IDAT', zlib.compress(raw)) + part(b'IEND', b'')


def notes(data, password=None):
    """The annotations of a PDF by kind: {'/Link': [...]}."""
    r = PdfReader(io.BytesIO(data))
    if password:
        assert r.decrypt(password)
    out = {}
    for page in r.pages:
        for a in page.get('/Annots') or []:
            a = a.get_object()
            out.setdefault(a['/Subtype'], []).append(a)
    return out


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    context.add_init_script('window.open = u => { window.opened = u }')  # no network here
    p = context.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'pdf' in m.text else None)
    p.goto(URL)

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

    def annotate(kind):
        p.click('[data-r=an]')
        p.click(f'[data-an={kind}]')

    def words(n):
        """Where the n-th line of the first page is."""
        return p.evaluate('n => { const r = document.querySelectorAll(".rdpg .textLayer span")[n].getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height} }', n)

    def drag(x0, y0, x1, y1):
        p.mouse.move(x0, y0)
        p.mouse.down()
        p.mouse.move(x1, y1, steps=8)
        p.mouse.up()
        p.wait_for_timeout(100)

    def count(what):
        return p.locator(what).count()

    def download():
        with p.expect_download() as got:
            p.click('[data-r=dl]')
        if SHOTS:
            got.value.save_as(f'{SHOTS}/{got.value.suggested_filename}')
        return got.value.suggested_filename, open(got.value.path(), 'rb').read()

    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        p.keyboard.type(reply)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')
    pick('oven.pdf')
    drawn()

    # one row, everything in it; Esc and a click elsewhere close it
    p.click('[data-r=an]')
    row = p.locator('.rdan button')
    assert row.all_inner_texts() == ['Text', 'Signature', 'Comment', 'Note', 'Highlight', 'Image', 'Link'], row.all_inner_texts()
    assert len({round(row.nth(i).bounding_box()['y']) for i in range(7)}) == 1
    shot('menu')
    p.keyboard.press('Escape')
    assert not count('.rdan')
    p.focus('[data-r=an]')
    p.keyboard.press('Enter')
    p.keyboard.press('ArrowRight')
    assert p.evaluate('document.activeElement.dataset.an') == 'sg'
    p.keyboard.press('Escape')
    assert not count('.rdan')

    # highlight: dragged over, two lines, and it stays ready for the next one until Esc
    a, b = words(3), words(4)
    annotate('hl')
    drag(a['x'] + a['w'] * .5, a['y'] + a['h'] / 2, b['x'] + b['w'] * .3, b['y'] + b['h'] / 2)
    assert count('.rdh i') == 2, count('.rdh i')
    one = p.locator('.rdh i').first.bounding_box()
    assert abs(one['x'] - a['x'] - a['w'] * .5) < 12 and abs(one['x'] + one['width'] - a['x'] - a['w']) < 3, (one, a)
    c = words(6)
    drag(c['x'] + 3, c['y'] + 8, c['x'] + 200, c['y'] + 8)
    assert count('.rdh i') == 3
    p.keyboard.press('Escape')
    # a click picks it; green; Delete and undo
    p.mouse.click(c['x'] + 50, c['y'] + 8)
    p.get_by_role('button', name='Green').click()
    shot('highlight')
    p.keyboard.press('Delete')
    assert count('.rdh i') == 2
    p.keyboard.press('Control+z')
    assert count('.rdh i') == 3
    # words selected first
    d = words(8)
    drag(d['x'] + 2, d['y'] + 8, d['x'] + 150, d['y'] + 8)
    assert p.evaluate('getSelection().toString().length') > 5
    annotate('hl')
    assert count('.rdh i') == 4 and p.evaluate('getSelection().isCollapsed')
    p.keyboard.press('Escape')

    # a comment opens when it is clicked, and is dragged by its mark
    page = p.locator('.rdpg').first.bounding_box()
    annotate('cm')
    p.mouse.click(page['x'] + 850, page['y'] + 300)
    p.keyboard.type('Is this right? žluťoučký')
    shot('comment')
    p.mouse.click(page['x'] + 30, page['y'] + 40)
    cm = p.locator('.pmk.cm')
    assert cm.count() == 1 and not count('.pmkn')
    cm.click()
    assert p.locator('.pmkn textarea').input_value() == 'Is this right? žluťoučký'
    p.keyboard.press('Escape')
    was = cm.bounding_box()
    drag(was['x'] + 10, was['y'] + 10, was['x'] + 30, was['y'] + 90)
    assert abs(cm.bounding_box()['y'] - was['y'] - 80) < 3 and not count('.pmkn')
    annotate('cm')  # an empty one is not kept
    p.mouse.click(page['x'] + 850, page['y'] + 600)
    p.mouse.click(page['x'] + 30, page['y'] + 40)
    assert cm.count() == 1

    # a note
    annotate('nt')
    p.mouse.click(page['x'] + 640, page['y'] + 60)
    p.keyboard.type('Ask Mia about the stone before we buy another one of these')
    p.get_by_role('button', name='Pink').click()
    p.mouse.click(page['x'] + 30, page['y'] + 40)
    note = p.locator('.pmk.nt')
    was = note.bounding_box()
    note.click()
    drag(was['x'] + was['width'] + 6, was['y'] + was['height'] + 6, was['x'] + was['width'] + 46, was['y'] + was['height'] + 30)
    assert note.bounding_box()['width'] > was['width'] + 20
    shot('note')

    # an image
    with p.expect_file_chooser() as chooser:
        annotate('im')
    chooser.value.set_files({'name': 'stamp.png', 'mimeType': 'image/png', 'buffer': png(400, 200)})
    p.wait_for_selector('.pmk.im.on img')
    im = p.locator('.pmk.im')
    was = im.bounding_box()
    assert abs(was['width'] / was['height'] - 2) < .02
    drag(was['x'] + 40, was['y'] + 20, was['x'] + 140, was['y'] + 220)
    p.keyboard.press('Delete')
    assert im.count() == 0
    p.keyboard.press('Control+z')
    assert im.count() == 1

    # a link on words, and one that stands on its own
    e = words(1)
    annotate('ln')
    drag(e['x'] + 2, e['y'] + 8, e['x'] + e['w'] - 2, e['y'] + 8)
    p.keyboard.type('not an address')
    assert p.get_by_role('button', name='Add link').is_disabled()
    p.locator('.rdpn input').fill('example.com/oven_(a)')
    shot('link')
    p.keyboard.press('Enter')
    annotate('ln')
    p.mouse.click(page['x'] + 60, page['y'] + 60)
    p.locator('.rdpn input').first.fill('https://example.com/b')
    p.locator('.rdpn input').nth(1).fill('Where to buy')
    p.keyboard.press('Enter')
    p.keyboard.press('Escape')
    assert p.locator('.pmk.lk').inner_text() == 'Where to buy'
    p.locator('.pmk.ln > b').click()
    p.get_by_role('button', name='Open https://example.com/oven_(a)').click()
    assert p.evaluate('window.opened') == 'https://example.com/oven_(a)'
    p.keyboard.press('Escape')
    shot('all')

    # kept, with letters of every kind, after another page was open and after a reload
    ALL = '[...document.querySelectorAll(".rdm .pmk, .rdh i")].map(e => e.className + e.textContent + e.title).sort()'
    had = p.evaluate(ALL)
    p.wait_for_timeout(1500)
    p.reload()
    p.wait_for_function("document.querySelector('#pl').offsetParent || document.querySelector('.hnew')?.offsetParent || document.querySelector('#rd .textLayer')")
    p.wait_for_timeout(700)
    if p.locator('#pl').is_visible():
        p.keyboard.type('testing123')
        p.keyboard.press('Enter')
        p.wait_for_timeout(1500)
    if not p.locator('#rd .textLayer').count():
        p.locator('#home').get_by_text('oven', exact=True).first.click()
    drawn()
    p.wait_for_selector('.pmk.im:not(.wait) img')
    assert p.evaluate(ALL) == had, (had, p.evaluate(ALL))

    # the PDF has all of it as real annotations
    name, data = download()
    assert name == 'oven edited.pdf', name
    N = notes(data)
    assert len(N['/Highlight']) == 3 and len(N['/Highlight'][0]['/QuadPoints']) == 16, N
    assert {'https://example.com/b', 'https://example.com/oven_(a)'} <= {a['/A'].get('/URI') for a in N['/Link'] if '/A' in a}, N['/Link']
    assert [a['/Contents'] for a in N['/Text']] == ['Is this right? žluťoučký']
    assert len(N['/FreeText']) == 1

    # on paper, without the comment's mark
    p.evaluate('window.print = () => { window.printed = document.querySelectorAll("#printv img").length }')
    p.click('.rdp', position={'x': 5, 'y': 300})
    p.keyboard.press('Control+p')
    p.wait_for_function('window.printed > 0', timeout=30000)

    # a page file brings everything to another journal
    with p.expect_download() as got:
        p.locator('#mbar .mt', has_text='File').click()
        p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-matches("^Export")')).first.hover()
        p.locator('#mbar .ml:text-matches("Fournal page"):visible').first.click()
    page_file = open(got.value.path(), 'rb').read()
    other = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900})
    first, p = p, other.new_page()
    p.set_default_timeout(8000)
    p.goto(URL)
    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'two@example.com'), ('NAME:', 'Two'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        p.keyboard.type(reply)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')
    pick({'name': 'oven.fpage', 'mimeType': 'application/json', 'buffer': page_file})
    drawn()
    p.wait_for_selector('.pmk.im:not(.wait) img')
    assert p.evaluate(ALL) == had, p.evaluate(ALL)
    other.close()
    p = first

    # a locked page: comments can be read and links opened, nothing changed
    p.locator('#mbar .mt', has_text='File').click()
    p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("This scratch")')).hover()
    p.locator('#mbar .ml:text-is("Lock page")').click()
    p.wait_for_selector('.rdm.still', state='attached')
    p.locator('.pmk.cm').click()
    assert p.locator('.pmkn textarea').get_attribute('readonly') is not None and not count('.pmkn button')
    p.keyboard.press('Escape')
    p.locator('.pmk.lk').click()
    assert p.evaluate('window.opened') == 'https://example.com/b'
    annotate('hl')
    assert not count('.rdx')
    p.click('#hmb')
    p.wait_for_selector('.hnew')

    # a PDF with a password: links and comments in the download are encrypted like the rest
    pick('locked.pdf')
    p.wait_for_selector('#opw[open]')
    p.keyboard.type('bread')
    p.keyboard.press('Enter')
    drawn()
    page = p.locator('.rdpg').first.bounding_box()
    annotate('ln')
    p.mouse.click(page['x'] + 60, page['y'] + 60)
    p.keyboard.type('example.com/secret')
    p.keyboard.press('Enter')
    annotate('cm')
    p.mouse.click(page['x'] + 800, page['y'] + 60)
    p.keyboard.type('Sealed too')
    p.mouse.click(page['x'] + 30, page['y'] + 20)
    name, data = download()
    assert b'secret' not in data and b'Sealed' not in data
    N = notes(data, 'bread')
    assert 'https://example.com/secret' in [a['/A'].get('/URI') for a in N['/Link'] if '/A' in a]
    assert N['/Text'][0]['/Contents'] == 'Sealed too'

    # on a phone: still one row, inside the screen, and a finger highlights
    phone = browser.new_context(service_workers='block', **playwright.devices['iPhone 13'])
    p = phone.new_page()
    p.set_default_timeout(8000)
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto(URL + '?demo')
    p.wait_for_selector('.hnew')
    p.locator('#home').get_by_text('Oven manual', exact=True).first.tap()
    drawn()
    p.tap('[data-r=an]')
    boxes = [p.locator('.rdan button').nth(i).bounding_box() for i in range(7)]
    assert len({round(b['y']) for b in boxes}) == 1 and boxes[0]['x'] >= 0 and boxes[6]['x'] + boxes[6]['width'] <= 390, boxes
    shot('phone-menu')
    before = count('.rdh i')
    p.tap('[data-an=hl]')
    a = words(3)
    touch = phone.new_cdp_session(p)
    y = a['y'] + a['h'] / 2
    touch.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': a['x'] + 2, 'y': y}]})
    for n in range(1, 9):
        touch.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': a['x'] + 12 * n, 'y': y}]})
    touch.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    p.wait_for_timeout(200)
    assert count('.rdh i') == before + 1, (before, count('.rdh i'))
    p.wait_for_timeout(1500)  # right after a drag the browser takes no tap
    p.locator('.pmk.cm').first.tap()
    p.wait_for_selector('.pmkn textarea')
    shot('phone-comment')

    assert not errors, errors
    browser.close()
    print('pdf_annotate: ok')
