"""Line numbers: off until asked for on opened files, code and split view; what each switch turns on. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')
FILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}, device_scale_factor=2 if SHOTS else 1)
    context.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
    p = context.new_page()
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000')
    for prompt, answer in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                           ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("t => document.querySelector('#pl').textContent.trim() === t", arg=prompt)
        p.keyboard.type(answer)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')

    def pick(name, want):
        with p.expect_file_chooser() as chooser:
            p.locator('#mbar .mt', has_text='File').click()
            p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Open")')).click()
        chooser.value.set_files(name if isinstance(name, dict) else os.path.join(FILES, name))
        p.wait_for_function("t => document.querySelector('#ta').value.includes(t) && !document.documentElement.classList.contains('homeon')", arg=want)
        p.wait_for_timeout(300)

    def shot(name):
        if SHOTS:
            p.wait_for_timeout(500)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def numbers():
        return p.locator('#lnum').is_visible()

    def view():
        """View > Line numbers; says if it was ticked"""
        p.locator('#mbar .mt', has_text='View').click()
        row = p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Line numbers")'))
        ticked = bool(row.locator('.mc').first.inner_text().strip())
        row.click()
        p.wait_for_timeout(300)
        return ticked

    py = {'name': 'hello.py', 'mimeType': '', 'buffer': b'import os\nprint(1)\n'}
    pick('plan.docx', 'fresh bread')
    assert not numbers()
    shot('word')
    pick(py, 'import os')
    assert not numbers()
    shot('code')

    # asked for on a code page: for code pages only
    assert not view() and numbers()
    pick('plan.docx', 'fresh bread')
    assert not numbers()
    # asked for on a page of writing: everywhere; turned off again on a code page: gone everywhere
    assert not view() and numbers()
    pick(py, 'import os')
    assert numbers() and view() and not numbers()
    pick('plan.docx', 'fresh bread')
    assert not numbers()

    # two pages side by side: none in either pane, until asked for
    p.locator('#xtabs .xt.act').click(button='right')
    p.locator('text="Split right"').first.click()
    p.wait_for_selector('.xpane .xl')
    side = p.locator('.xpane .xn').first
    assert not numbers() and not side.is_visible()
    shot('split')
    assert not view() and numbers() and side.is_visible()
    assert view() and not numbers() and not side.is_visible()

    # an ON kept from before is off after the next start; one picked now stays
    def kept():
        return p.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /:prefs$/.test(k))))")
    view()
    assert kept()['LINENUMBERS'] == 'ON'
    p.reload()  # back on the page it was on (Addr)
    p.wait_for_function("() => document.getElementById('ed').checkVisibility() && document.querySelector('#xtabs .xt.act')")
    p.wait_for_timeout(600)
    assert kept()['LINENUMBERS'] == 'ON' and p.evaluate("document.documentElement.classList.contains('lnall')")
    p.evaluate("""() => { const k = Object.keys(localStorage).find(k => /:prefs$/.test(k)), v = JSON.parse(localStorage.getItem(k));
      v.at.LINENUMBERS = Date.UTC(2026, 11, 20); localStorage.setItem(k, JSON.stringify(v)); localStorage.setItem('fournal:lnum', '1'); localStorage.removeItem('fournal:lines'); }""")
    p.reload()  # back on the page it was on (Addr)
    p.wait_for_function("() => document.getElementById('ed').checkVisibility() && document.querySelector('#xtabs .xt.act')")
    p.wait_for_timeout(600)
    assert kept()['LINENUMBERS'] == 'OFF' and not p.evaluate("document.documentElement.classList.contains('lnum')")
    assert not errors, errors
    print('line numbers: ok')
