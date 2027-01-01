"""Add page and Remove page on an opened PDF: which ones, where, what is on them moves along, Ctrl+Z, kept, and in the PDF that is downloaded.
Run like palette.py (needs pypdf too). SHOTS=<folder> saves pictures."""
import io
import os
from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter

URL = 'http://127.0.0.1:3000/'
SHOTS = os.environ.get('SHOTS')
FILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')


def made(words, size=(595, 842), password=None):
    """A PDF with one page for each word."""
    n = len(words)
    objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Count %d/Kids[%s]>>' % (n, ' '.join(f'{4 + i * 2} 0 R' for i in range(n))),
            '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
    for i, w in enumerate(words):
        body = f'BT /F 40 Tf 60 {size[1] - 120} Td ({w}) Tj ET'
        objs += [f'<</Type/Page/Parent 2 0 R/MediaBox[0 0 {size[0]} {size[1]}]/Resources<</Font<</F 3 0 R>>>>/Contents {5 + i * 2} 0 R>>',
                 f'<</Length {len(body)}>>\nstream\n{body}\nendstream']
    out, at = '%PDF-1.4\n', []
    for i, o in enumerate(objs, 1):
        at.append(len(out))
        out += f'{i} 0 obj\n{o}\nendobj\n'
    x = len(out)
    out += f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n' + ''.join(f'{a:010d} 00000 n \n' for a in at) + f'trailer\n<</Size {len(objs) + 1}/Root 1 0 R>>\nstartxref\n{x}\n%%EOF\n'
    if not password:
        return out.encode()
    w, b = PdfWriter(clone_from=io.BytesIO(out.encode())), io.BytesIO()
    w.encrypt(password, algorithm='RC4-128')
    w.write(b)
    return b.getvalue()


def pdf(name, *a, **k):
    return {'name': name, 'mimeType': 'application/pdf', 'buffer': made(*a, **k)}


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

    def edit(what):
        p.click('[data-r=ed]')
        p.click(f'[data-ed={what}]')

    def shot(name):
        if SHOTS:
            p.wait_for_timeout(500)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def pick(file):
        with p.expect_file_chooser() as chooser:
            p.locator('#mbar .mt', has_text='File').click()
            p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Open")')).hover()
            p.locator('#mbar .ml:text-is("Open")').click()
        chooser.value.set_files(file if isinstance(file, dict) else os.path.join(FILES, file))

    def add(file):
        with p.expect_file_chooser() as chooser:
            edit('ad')
        chooser.value.set_files(file if isinstance(file, dict) else os.path.join(FILES, file))

    def pages(n):
        p.wait_for_function("n => document.querySelector('[data-r=of]').textContent === '/ ' + n && document.querySelectorAll('.rdpg').length === n", arg=n)
        p.wait_for_selector('#rd .textLayer span', state='attached')
        p.wait_for_timeout(300)

    def words(*want):
        """The words of each page, in the PDF one downloads."""
        with p.expect_download() as got:
            p.click('[data-r=dl]')
        data = open(got.value.path(), 'rb').read()
        r = PdfReader(io.BytesIO(data))
        assert [x.extract_text().split('\n')[0].strip() for x in r.pages] == list(want), [x.extract_text() for x in r.pages]
        return data, got.value.suggested_filename

    def value():
        return p.evaluate("document.querySelector('#ta').value")

    def first():
        return p.locator('.rdpn input[data-first]')

    def err(t):
        assert t in p.inner_text('.rdpe') and p.locator('.rdpn .def').is_disabled(), p.inner_text('.rdpe')

    def home():
        p.wait_for_timeout(1500)
        p.click('#hmb')
        p.wait_for_selector('.hnew')

    def mark_on(n, t):
        """The text t sits on page n."""
        m, g = p.locator('.pmk', has_text=t).bounding_box(), p.locator('.rdpg').nth(n - 1).bounding_box()
        assert g['y'] <= m['y'] and m['y'] + m['height'] <= g['y'] + g['height'], (m, g)

    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        p.keyboard.type(reply)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')

    pick(pdf('letters.pdf', ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo']))
    pages(5)
    # a text on page 1 and one on page 3
    for n, t in [(1, 'one'), (3, 'three')]:
        p.fill('[data-r=no]', str(n))
        p.keyboard.press('Enter')
        p.wait_for_timeout(300)
        b = p.locator('.rdpg').nth(n - 1).bounding_box()
        annotate('tx')
        p.mouse.click(b['x'] + 300, b['y'] + 300)
        p.wait_for_selector('.pmk.ed textarea')
        p.keyboard.type(t)
        p.mouse.click(b['x'] + 600, b['y'] + 500)
        mark_on(n, t)

    # Edit: one row with both; a click on the other menu swaps them, Esc closes it, and the keys work
    p.click('[data-r=an]')
    p.click('[data-r=ed]')
    row = p.locator('.rdan button')
    assert row.all_inner_texts() == ['Add page', 'Remove page'] and row.nth(0).bounding_box()['y'] == row.nth(1).bounding_box()['y']
    assert p.get_attribute('[data-r=an]', 'aria-expanded') == 'false' and p.get_attribute('[data-r=ed]', 'aria-expanded') == 'true'
    shot('edit')
    p.click('[data-r=ed]')
    assert not p.locator('.rdan').count() and p.get_attribute('[data-r=ed]', 'aria-expanded') == 'false'
    p.focus('[data-r=ed]')
    p.keyboard.press('Enter')
    p.keyboard.press('ArrowRight')
    assert p.evaluate('document.activeElement.dataset.ed') == 'rm'
    p.keyboard.press('Escape')
    assert not p.locator('.rdan').count() and p.evaluate('document.activeElement.dataset.r') == 'ed'

    # Print: the button opens the print window once, however often it is clicked, with every page and what is on it
    p.evaluate("window.prints = 0; window.print = () => { window.prints++ }; 0")
    p.evaluate("for (let i = 0; i < 3; i++) document.querySelector('[data-r=pr]').click()")
    p.wait_for_function('window.prints > 0')
    p.wait_for_timeout(500)
    assert p.evaluate('window.prints') == 1 and p.locator('#printv img').count() == 5
    paper = p.pdf(prefer_css_page_size=True)
    assert len(PdfReader(io.BytesIO(paper)).pages) == 5, len(PdfReader(io.BytesIO(paper)).pages)
    if SHOTS:
        open(f'{SHOTS}/paper.pdf', 'wb').write(paper)

    # Remove page: starts at the page on screen, says what is wrong, marks the pages meant
    edit('rm')
    assert first().input_value() == '3' and p.inner_text('.rdpn .def') == 'Remove page 3'
    for bad, say in [('9', 'from 1 to 5'), ('', 'Type a page'), ('x', 'like 2 or 5-7'), ('0', 'from 1 to 5'), ('1-5', 'at least one page')]:
        first().fill(bad)
        err(say)
    first().fill('2, 4 - 5')
    assert p.inner_text('.rdpn .def') == 'Remove 3 pages' and p.locator('.rdgo').count() == 3
    first().fill('2')
    shot('remove')
    p.keyboard.press('Escape')
    assert not p.locator('.rdpn').count() and not p.locator('.rdgo').count()
    edit('rm')
    first().fill('2')
    p.keyboard.press('Enter')
    pages(4)
    mark_on(1, 'one')
    mark_on(2, 'three')
    data, name = words('Alpha', 'Charlie', 'Delta', 'Echo')
    assert name == 'letters edited.pdf' and b'Bravo' not in data
    p.wait_for_function("!document.querySelector('#ta').value.includes('Bravo') && document.querySelector('#ta').value.includes('Echo')")

    # a page that has something on it, then everything back and forth
    edit('rm')
    first().fill('2')
    p.keyboard.press('Enter')
    pages(3)
    assert p.locator('.pmk').count() == 1
    p.keyboard.press('Control+z')
    pages(4)
    mark_on(2, 'three')
    p.keyboard.press('Control+z')
    pages(5)
    mark_on(3, 'three')
    words('Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo')
    p.keyboard.press('Control+y')
    pages(4)
    mark_on(2, 'three')
    p.click('[data-r=un]')
    pages(5)
    p.wait_for_function("document.querySelector('#ta').value.includes('Bravo')")

    # Add page: one page, another size, after page 1
    add(pdf('x.pdf', ['Xray'], (842, 595)))
    p.wait_for_selector('.rdpn')
    assert p.locator('.rdpn input').count() == 1
    first().fill('1')
    assert p.locator('.rdpg.rdia').get_attribute('data-n') == '1'
    shot('add-one')
    p.keyboard.press('Enter')
    pages(6)
    mark_on(1, 'one')
    mark_on(4, 'three')
    words('Alpha', 'Xray', 'Bravo', 'Charlie', 'Delta', 'Echo')
    # some pages of a PDF with a password, before the first
    add(pdf('secret.pdf', ['Papa', 'Quebec', 'Romeo'], password='bread'))
    p.wait_for_selector('#opw[open]')
    p.keyboard.type('bread')
    p.keyboard.press('Enter')
    p.wait_for_selector('.rdpn')
    p.locator('.rdpn input.wide').fill('1, 3')
    p.select_option('.rdpn select', 'b')
    first().fill('1')
    assert p.inner_text('.rdpn .def') == 'Add 2 pages'
    shot('add')
    p.click('.rdpn .def')
    pages(8)
    mark_on(3, 'one')
    data, _ = words('Papa', 'Romeo', 'Alpha', 'Xray', 'Bravo', 'Charlie', 'Delta', 'Echo')
    assert b'/Encrypt' not in data
    p.wait_for_function("document.querySelector('#ta').value.includes('Romeo')")

    # kept: away and back, and after a reload; search inside finds the new page
    home()
    p.reload()
    p.wait_for_selector('.hnew')
    p.locator('#home .hr[data-src=pdf]', has_text='letters').click()
    pages(8)
    mark_on(6, 'three')
    p.keyboard.press('Control+f')
    p.keyboard.type('Xray')
    p.wait_for_function("document.querySelector('[data-r=fc]').textContent === '1 of 1'")
    p.keyboard.press('Escape')

    # not a PDF
    add({'name': 'note.pdf', 'mimeType': '', 'buffer': b'hello'})
    p.wait_for_function("document.querySelector('#toast').textContent.includes('could not be read as a PDF')")

    # a PDF with a password keeps it when pages go, and loses it with pages of another file (the window says so)
    home()
    pick(pdf('mine.pdf', ['Kilo', 'Lima', 'Mike'], password='bread'))
    p.wait_for_selector('#opw[open]')
    p.keyboard.type('bread')
    p.keyboard.press('Enter')
    pages(3)
    edit('rm')
    first().fill('1')
    p.keyboard.press('Enter')
    pages(2)
    with p.expect_download() as got:
        p.click('[data-r=dl]')
    r = PdfReader(got.value.path())
    assert r.is_encrypted and r.decrypt('bread') and [x.extract_text().strip() for x in r.pages] == ['Lima', 'Mike']
    add(pdf('x.pdf', ['Xray']))
    p.wait_for_selector('.rdpn .quiet')
    p.click('.rdpn .def')
    pages(3)
    words('Lima', 'Xray', 'Mike')
    p.keyboard.press('Control+z')
    pages(2)

    # the last page stays; a locked page does not change; the menus have both
    home()
    pick(pdf('single.pdf', ['Solo']))
    pages(1)
    edit('rm')
    p.wait_for_function("document.querySelector('#toast').textContent.includes('only one page')")
    assert not p.locator('.rdan').count()
    add('oven.pdf')
    p.wait_for_selector('.rdpn')
    p.click('.rdpn .def')
    n = 1 + len(PdfReader(os.path.join(FILES, 'oven.pdf')).pages)
    pages(n)
    p.locator('#mbar .mt', has_text='Edit').click()
    shot('menu')
    p.locator('#mbar .ml:text-is("Remove PDF page")').click()
    first().fill('1')
    p.keyboard.press('Enter')
    pages(n - 1)
    p.click('#lkb')
    p.wait_for_timeout(300)
    edit('rm')
    assert not p.locator('.rdpn').count()
    p.click('#lkb')
    p.wait_for_timeout(300)

    # phone
    p.set_viewport_size({'width': 390, 'height': 800})
    p.wait_for_timeout(500)
    p.click('[data-r=ed]')
    b = p.locator('.rdan').bounding_box()
    assert b['x'] >= 0 and b['x'] + b['width'] <= 390, b
    shot('phone-edit')
    p.click('[data-ed=rm]')
    b = p.locator('.rdpn').bounding_box()
    assert b['x'] >= 0 and b['x'] + b['width'] <= 390, b
    shot('phone')

    # the PDFs from before a change are cleared away after a day; the ones in use stay
    p.set_viewport_size({'width': 1440, 'height': 900})
    p.keyboard.press('Escape')
    kept = """async () => { let n = 0; for (const { name } of await indexedDB.databases()) n += await new Promise(done => { const o = indexedDB.open(name);
      o.onsuccess = async () => { let c = 0; for (const s of o.result.objectStoreNames) c += await new Promise(r => { const q = o.result.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => r(q.result.filter(k => String(k).startsWith('f:')).length); }); o.result.close(); done(c); }; }); return n; }"""
    assert p.evaluate(kept) > 4
    p.evaluate("""() => { const k = Object.keys(localStorage).find(k => k.includes('fgone')), g = JSON.parse(localStorage[k]); for (const h in g) g[h].at -= 9e7; localStorage[k] = JSON.stringify(g); }""")
    edit('rm')
    first().fill('1')
    p.keyboard.press('Enter')
    pages(n - 2)
    p.wait_for_timeout(800)
    assert p.evaluate(kept) == 4, p.evaluate(kept)  # three open PDFs, and the one Ctrl+Z goes back to
    p.keyboard.press('Control+z')
    pages(n - 1)
    for name, count in [('letters', 8), ('mine', 2)]:
        home()
        p.locator('#home .hr[data-src=pdf]', has_text=name).click()
        pages(count)

    assert not errors, errors
    browser.close()
