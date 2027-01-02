"""Page breaks: Ctrl+Enter starts a new page on the sheets, in PDFs, on paper and in PowerPoint; Backspace takes it away.
Serve Fournal at 127.0.0.1:3000. CHROMIUM=path picks a browser, SHOTS=folder keeps pictures. Needs python-pptx, pypdf."""
import io, os
from playwright.sync_api import sync_playwright
from pptx import Presentation
from pypdf import PdfReader

URL, SHOTS = 'http://127.0.0.1:3000/', os.environ.get('SHOTS')
BRK = ''.join([chr(0xF0100)] + [chr(0xE0000 + ord(c)) for c in '{p}'])

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))
    p = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}).new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.add_init_script('window.print = () => {}')
    p.goto(URL + '?demo')
    p.wait_for_selector('#home .pgr.now')
    p.locator('#home .hr[data-k*="loose-ideas"]').first.click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    p.wait_for_timeout(500)

    def item(name):
        return p.locator('.mi:visible', has=p.locator(f':scope > .ml:text-is("{name}")')).last
    def menu(*names):
        p.locator('#mbar').get_by_text(names[0], exact=True).click()
        for n in names[1:-1]:
            item(n).hover(position={'x': 40, 'y': 9})
            p.wait_for_timeout(350)
        item(names[-1]).click()
        p.wait_for_timeout(300)
    def write(t, at):
        p.evaluate("([t, a]) => { const e = document.querySelector('#ta'); e.focus(); e.value = t; e.setSelectionRange(a, a); e.dispatchEvent(new Event('input')); }", [t, at])
        p.wait_for_timeout(300)
    def text(): return p.evaluate("document.querySelector('#ta').value").replace(BRK, '¶')
    def caret(): # in characters as above
        return len(p.evaluate("(e => e.value.slice(0, e.selectionStart))(document.querySelector('#ta'))").replace(BRK, '¶'))
    def key(k):
        p.keyboard.press(k)
        p.wait_for_timeout(200)
    def sheets(): return p.evaluate("document.querySelectorAll('#mir .pgb').length") + 1
    def shot(n):
        if SHOTS: p.screenshot(path=os.path.join(SHOTS, n + '.png'))
    def save(kind):
        with p.expect_download() as got:
            menu('File', 'Export', kind)
        return io.BytesIO(open(got.value.path(), 'rb').read())

    # where the mark goes, where the cursor goes, and that one Backspace undoes it; (text, place, after, cursor)
    for t, a, want, c in [('one\ntwo', 3, 'one¶\ntwo', 5), ('one\ntwo', 4, 'one¶\ntwo', 5), ('one\n\ntwo', 4, 'one¶\n\ntwo', 5), ('onetwo', 3, 'one¶\ntwo', 5), ('one', 3, 'one¶\n', 5), ('', 0, '¶\n', 2),
                          ('┌─────┐\n│ a   │\n└─────┘\ntwo', 11, '┌─────┐\n│ a   │\n└─────┘\n¶\ntwo', 26), ('```\nx\n```\ntwo', 5, '```\nx\n```\n¶\ntwo', 12), ('one\n```\nx\n```', 4, 'one¶\n```\nx\n```', 5)]:
        write(t, a)
        key('Control+Enter')
        assert (text(), caret(), sheets()) == (want, c, 2), (t, a, text(), caret(), sheets())
        p.keyboard.type('Z')
        p.wait_for_timeout(150)
        assert text() == want[:c] + 'Z' + want[c:] and sheets() == 2, (want, text())
        key('Backspace')
        key('Backspace')
        assert text() == want.replace('¶', '') and caret() == c - 1 and sheets() == 1, (want, text(), caret())
    key('Control+z')
    assert '¶' in text() and sheets() == 2

    # Delete at the end of a page; Enter and a style above leave the break where it is
    write(f'one{BRK}\ntwo', 3)
    key('Delete')
    assert text() == 'one\ntwo' and sheets() == 1
    write(f'one{BRK}\ntwo', 2)
    key('Enter')
    assert text() == 'on\ne¶\ntwo' and sheets() == 2
    write(f'one{BRK}\ntwo', 0)
    p.keyboard.press('Shift+End')
    key('Control+b')
    assert text().count('¶') == 1 and text().endswith('¶\ntwo') and sheets() == 2, text()

    # full pages around breaks, and a break right at the end of a full page: no empty sheet
    k = 0
    for n in range(40, 70):
        write('\n'.join(['x'] * n), 0)
        if sheets() == 2:
            k = n - 1
            break
    write('\n'.join(['x'] * k) + BRK + '\nlast', 0)
    assert k and sheets() == 2, (k, sheets())
    write('\n'.join(['x'] * (k + 3)) + BRK + '\n' + '\n'.join(['y'] * (k + 1)) + BRK + '\nend', 0)
    assert sheets() == 5, sheets()
    write('a\n' + BRK + '\n' + BRK + '\nb', 0)
    assert sheets() == 3
    menu('File', 'This scratch', 'Details')
    assert '3' in p.locator('text=/^Pages/').first.locator('xpath=..').inner_text()
    p.keyboard.press('Escape')

    # everywhere the page goes
    first = 'First page\n\nSome words here'
    write(first, len(first))
    menu('Insert', 'Page break, divider', 'Page break')
    p.keyboard.type('Second page')
    key('Enter')
    p.keyboard.type('/pagebreak')
    key('Enter')
    p.keyboard.type('Third page')
    p.wait_for_timeout(900)
    assert sheets() == 3, (text(), sheets())
    shot('sheets')
    want = ['First page', 'Second page', 'Third page']
    pdf = [x.extract_text().strip().split('\n')[0].strip() for x in PdfReader(save('PDF')).pages]
    assert pdf == want, pdf
    deck = [s.shapes[0].text_frame.text.split('\n')[0] for s in Presentation(save('PowerPoint (.pptx)')).slides]
    assert deck == want, deck
    menu('File', 'Print')
    p.wait_for_timeout(500)
    paper = [x.extract_text().strip().split('\n')[0].strip() for x in PdfReader(io.BytesIO(p.pdf(prefer_css_page_size=True))).pages]
    assert paper == want, paper

    # one long sheet: a dashed line, and wide slides that still follow the breaks
    menu('Edit', 'Page format', 'Page size', 'Continuous')
    p.wait_for_timeout(500)
    assert sheets() == 1 and p.evaluate("getComputedStyle(document.querySelector('#mir .pbk'), '::after').backgroundImage").startswith('linear')
    shot('continuous')
    deck = [s.shapes[0].text_frame.text.split('\n')[0] for s in Presentation(save('PowerPoint (.pptx)')).slides]
    assert deck == want, deck
    assert not errors, errors
    browser.close()
print('page break: ok')
