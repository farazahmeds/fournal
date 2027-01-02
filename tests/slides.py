"""File > Export > PowerPoint: a page's pages become slides one can edit, an opened PDF's pages become pictures.
Serve Fournal at 127.0.0.1:3000. CHROMIUM=path picks a browser, SHOTS=folder keeps the files. Needs python-pptx."""
import io, os
from playwright.sync_api import sync_playwright
from pptx import Presentation
from pptx.util import Pt

URL, KEEP = 'http://127.0.0.1:3000/', os.environ.get('SHOTS')
HERE = os.path.dirname(os.path.abspath(__file__))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}).new_page()
    p.set_default_timeout(10000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(URL + '?demo')
    p.wait_for_selector('#home .pgr.now')

    def item(name):
        return p.locator('.mi:visible', has=p.locator(f':scope > .ml:text-is("{name}")')).last
    def menu(*names):
        p.locator('#mbar').get_by_text(names[0], exact=True).click()
        for n in names[1:-1]:
            item(n).hover(position={'x': 40, 'y': 9})
            p.wait_for_timeout(350)
        item(names[-1]).click()
    def deck(got, name):
        data = open(got.value.path(), 'rb').read()
        if KEEP:
            open(os.path.join(KEEP, name + '.pptx'), 'wb').write(data)
        return Presentation(io.BytesIO(data))
    def export(name):
        with p.expect_download() as got:
            menu('File', 'Export', 'PowerPoint (.pptx)')
        d = deck(got, name)
        p.wait_for_timeout(300)
        return d, got.value.suggested_filename
    def home():
        menu('File', 'Go to', 'Home')
        p.wait_for_timeout(500)
    def new(text, fmt=None):
        home()
        p.locator('#home .hr[data-k*="loose-ideas"]').first.click()
        p.wait_for_function("!document.documentElement.classList.contains('homeon')")
        p.wait_for_timeout(500)
        if fmt:
            menu('Edit', 'Page format', *fmt)
        p.evaluate("t => { const e = document.querySelector('#ta'); e.focus(); e.value = t; e.setSelectionRange(0, 0); e.dispatchEvent(new Event('input')); }", text)
        p.wait_for_timeout(900)
    def words(s):
        return '\n'.join(t for x in s.shapes for t in ([x.text_frame.text] if x.has_text_frame else ['\t'.join(c.text for c in r.cells) for r in x.table.rows] if x.has_table else []))
    def inside(d):
        for s in d.slides:
            for x in s.shapes:
                assert x.left >= 0 and x.top >= 0 and x.left + x.width <= d.slide_width + 9 and x.top + x.height <= d.slide_height + 9, (x.name, x.top + x.height, d.slide_height)

    # the demo's talk, from home's right-click menu (not open) and from File: the same four slides
    row = p.locator('#home .hr[data-k*="talk-at"]').first
    if not row.is_visible():
        p.locator('#home [data-p=X] .hr', has_text='Café').first.click()
        p.wait_for_timeout(300)
    row.click(button='right')
    p.locator('#ctx').get_by_text('Export', exact=True).hover()
    p.wait_for_timeout(350)
    with p.expect_download() as got:
        p.get_by_text('PowerPoint (.pptx)', exact=True).locator('visible=true').click()
    a = deck(got, 'talk-closed')
    row.click()
    p.wait_for_timeout(1200)
    b, name = export('talk')
    assert name == 'talk-at-the-harbour-hall.pptx', name
    assert [words(s) for s in a.slides] == [words(s) for s in b.slides]
    assert [s.shapes.title.text_frame.text for s in b.slides] == ['A café on the old quay', 'Why here', 'What it costs', 'What we ask of you']
    assert [round(x / 12700) for x in (b.slide_width, b.slide_height)] == [595, 420]
    assert 'Rent\t840' in words(b.slides[2]) and '•' not in words(b.slides[1])
    inside(b)

    # every page on screen is a slide, and no word is lost
    for key in ['handbook', 'a-walk-for-guests']:
        home()
        p.locator(f'#home .hr[data-k*="{key}"]').first.click()
        p.wait_for_timeout(1200)
        d, _ = export(key)
        pages = p.evaluate("document.querySelectorAll('.pgb').length || document.querySelectorAll('#sdw > *').length - 1") + 1
        assert len(d.slides) == pages > 1, (key, len(d.slides), pages)
        inside(d)

    # a long page: all kinds of things, every word once and in order
    table = '┌──────┬──────┐\n│ a<b  │ c&d  │\n├──────┼──────┤\n│ one  │ two  │\n└──────┴──────┘'
    long = '# Tea & "toast"\n\n' + '\n\n'.join(f'w{i} ' + 'word ' * (i % 90) for i in range(70)) + '\n\n' + table + '\n\n```python\nx = 1\n\nprint(x < 2)\n```\n\nسلام 日本 🎉 last'
    new(long, ('Page size', 'A4'))
    d, _ = export('long')
    text = '\n'.join(words(s) for s in d.slides)
    assert [w for w in text.split() if w[0] == 'w' and w[1:].isdigit()] == [f'w{i}' for i in range(70)]
    assert text.split().count('word') == sum(i % 90 for i in range(70))
    assert text.startswith('Tea & "toast"') and 'a<b\tc&d\none\ttwo' in text and 'print(x < 2)' in text and '```' not in text and text.endswith('سلام 日本 🎉 last'), text[-200:]
    assert len(d.slides) == p.evaluate("document.querySelectorAll('.pgb').length") + 1
    inside(d)

    # without a paper size: ordinary wide slides
    menu('Edit', 'Page format', 'Page size', 'Continuous')
    p.wait_for_timeout(600)
    d, _ = export('wide')
    assert (d.slide_width, d.slide_height) == (Pt(720), Pt(405)) and '\n'.join(words(s) for s in d.slides).split().count('word') == text.split().count('word')
    inside(d)

    # a picture beside the writing
    with p.expect_file_chooser() as fc:
        p.evaluate("() => { const e = document.querySelector('#ta'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); }")
        p.keyboard.type('\n/image')
        p.keyboard.press('Enter')
    fc.value.set_files(os.path.join(HERE, 'files', 'sign.png'))
    p.wait_for_function("/\\[img /.test(document.querySelector('#ta').value)")
    p.wait_for_timeout(800)
    d, _ = export('picture')
    assert sum(x.shape_type == 13 for s in d.slides for x in s.shapes) == 1 and '[img' not in '\n'.join(words(s) for s in d.slides)
    inside(d)

    # the demo's PDF with things put on it, while it is not open: a download from home's menu
    home()
    p.locator('#home .hr[data-src=pdf]', has_text='Oven manual').first.click(button='right')
    p.locator('#ctx').get_by_text('Export', exact=True).hover()
    p.wait_for_timeout(350)
    with p.expect_download() as got:
        p.locator('.mi:visible .ml', has_text='PowerPoint').first.click()
    assert len(deck(got, 'marked').slides) > 0 and got.value.suggested_filename.startswith('Oven manual ')

    # an opened PDF: a picture of each page
    home()
    with p.expect_file_chooser() as fc:
        menu('File', 'Open')
    fc.value.set_files(os.path.join(HERE, 'files', 'oven.pdf'))
    p.wait_for_selector('#rd .rdp canvas')
    p.wait_for_timeout(800)
    n = 6
    d, name = export('pdf')
    assert name == 'oven.pptx' and len(d.slides) == n, (name, len(d.slides), n)
    assert all(len(s.shapes) == 1 and s.shapes[0].image.size[0] > 1000 for s in d.slides)
    inside(d)

    assert p.locator('#mbar').get_by_text('Export page').count() == 0
    assert not errors, errors
    browser.close()
