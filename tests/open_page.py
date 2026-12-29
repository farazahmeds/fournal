"""File > Open: a .fpage file, plain or encrypted, opens as the day or scratch page it was and never writes over anything. Run like demo.py."""
import json
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    errors = []

    def journal():
        context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900},
                                      device_scale_factor=2 if SHOTS else 1, accept_downloads=True)
        context.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
        p = context.new_page()
        p.set_default_timeout(8000)
        p.on('pageerror', lambda error: errors.append(str(error)))
        p.goto('http://127.0.0.1:3000')
        for prompt, answer in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                               ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
            p.wait_for_function("t => document.querySelector('#pl').textContent.trim() === t", arg=prompt)
            p.keyboard.type(answer)
            p.keyboard.press('Enter')
        p.wait_for_selector('.hnew')
        return p

    def shot(p, name):
        if SHOTS:
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def menu(p, *path):
        p.locator('#mbar .mt', has_text='File').click()
        for name in path[:-1]:
            p.locator('#mbar .mi', has=p.locator(f':scope > .ml:text-is("{name}")')).hover()
        p.locator(f'#mbar .ml:text-is("{path[-1]}")').locator('visible=true').click()

    def choose(p, name, body):
        with p.expect_file_chooser() as chooser:
            menu(p, 'Open', 'Any of these')
        chooser.value.set_files({'name': name, 'mimeType': 'application/json',
                                 'buffer': body if isinstance(body, bytes) else json.dumps(body).encode()})

    def text(p, want):
        p.wait_for_function("t => document.querySelector('#ta').value.includes(t) && !document.documentElement.classList.contains('homeon')", arg=want)

    def home(p):
        p.click('#hmb')
        p.wait_for_selector('.hnew')
        p.wait_for_timeout(300)

    def rows(p, name):
        return p.locator('#home [data-p=X] .hr[data-k]', has_text=name).count()

    def scratch(p, name, words):
        p.click('.hnew [data-a=NX]')
        p.wait_for_timeout(150)
        p.keyboard.type(name)
        p.keyboard.press('Enter')
        p.wait_for_timeout(400)
        p.locator('#home [data-p=X] .hr[data-k]', has_text=name).click()
        p.wait_for_selector('#inkSwitch')
        p.keyboard.type(words)

    def export(p, kind):
        with p.expect_download() as download:
            menu(p, 'Export page', kind)
            if kind.startswith('Encrypted'):
                for prompt in ['FILE PASSWORD>', 'AGAIN>']:
                    p.wait_for_function("t => document.querySelector('#cpr').textContent.trim() === t", arg=prompt)
                    p.keyboard.type('page-password')
                    p.keyboard.press('Enter')
        p.keyboard.press('Escape')
        with open(download.value.path(), 'rb') as f:
            return f.read()

    # one journal makes the files
    a = journal()
    scratch(a, 'Tide table', 'High water at noon')
    plain, sealed = export(a, 'Fournal page (.fpage)'), export(a, 'Encrypted (.fpage)')
    assert b'High water' not in sealed
    home(a)

    # another one opens them. Plain scratch page: under its own name, once however often it is opened
    b = journal()
    b.locator('#mbar .mt', has_text='File').click()
    shot(b, 'menu')
    b.keyboard.press('Escape')
    choose(b, 'tide-table.fpage', plain)
    text(b, 'High water at noon')
    home(b)
    assert rows(b, 'Tide table') == 1
    choose(b, 'tide-table.fpage', plain)
    text(b, 'High water at noon')
    # encrypted: a wrong password, then the right one, and it is the same page again
    home(b)
    choose(b, 'tide-table.fpage', sealed)
    b.wait_for_selector('#opw[open]')
    b.keyboard.type('nonsense')
    b.keyboard.press('Enter')
    b.wait_for_selector('#ops:has-text("Wrong password")')
    shot(b, 'password')
    b.keyboard.type('page-password')
    b.keyboard.press('Enter')
    text(b, 'High water at noon')
    assert not b.locator('#opw').is_visible()
    # changed here since: the file opens beside it, and only one such page is made
    b.keyboard.type(' CHANGED')
    b.wait_for_timeout(300)
    for _ in range(2):
        choose(b, 'tide-table.fpage', plain)
        b.wait_for_function("document.querySelector('#ta').value === 'High water at noon'")
    home(b)
    assert rows(b, 'Tide table') == 2
    # Esc on the password: still at home, nothing added
    choose(b, 'tide-table.fpage', sealed)
    b.wait_for_selector('#opw[open]')
    b.keyboard.press('Escape')
    b.wait_for_selector('#opw', state='hidden')
    assert b.locator('.hnew').is_visible() and rows(b, 'Tide table') == 2

    # an encrypted page into a journal that has never seen it, name and all
    c = journal()
    choose(c, 'tide-table.fpage', sealed)
    c.wait_for_selector('#opw[open]')
    c.keyboard.type('page-password')
    c.keyboard.press('Enter')
    text(c, 'High water at noon')
    home(c)
    assert rows(c, 'Tide table') == 1

    # days, with a drawing
    def day(words, **more):
        return {'fournal': 1, 'type': 'page', 'kind': 'day', 'key': '2026-03-05', 'name': '', 'title': '',
                'exported': '2026-04-01T10:00:00.000Z', 'text': words, **more}
    choose(b, 'day.fpage', day('Snow in March', ink={'v': 1, 'paths': [['fg', 3, 'M40 90 L200 140']]}))
    text(b, 'Snow in March')
    assert '5 Mar' in b.inner_text('#day').title(), b.inner_text('#day')
    b.wait_for_function("document.querySelectorAll('#inkPaths path').length === 1")
    b.wait_for_timeout(300)
    # that day has writing now, and it is before today, so read only: only a page of its own
    choose(b, 'day.fpage', day('Third version'))
    b.wait_for_selector('#opw[open]')
    assert not b.locator('#opalt').is_visible()
    b.keyboard.press('Enter')
    b.wait_for_function("document.querySelector('#ta').value === 'Third version'")
    home(b)
    assert rows(b, '5 March 2026') == 1

    # today: cancel, then below what is there
    today = b.evaluate("new Date().toLocaleDateString('sv')")
    choose(b, 'today.fpage', {**day('Sun all day'), 'key': today})
    b.wait_for_function("document.querySelector('#ta').value === 'Sun all day'")
    for button, want in [('Cancel', 'Sun all day'), ('Add below', 'Sun all day\n\n── imported ──\nRain instead')]:
        choose(b, 'today.fpage', {**day('Rain instead'), 'key': today})
        b.wait_for_selector('#opw[open]')
        shot(b, 'day')
        b.click(f'#opw button:text-is("{button}")')
        b.wait_for_timeout(500)
        assert b.input_value('#ta') == want, b.input_value('#ta')
    home(b)

    # not a page
    for body, words in [(b'hello', 'not a Fournal page'), ({'fournal': 1, 'type': 'board'}, 'is a board'), (day(''), 'empty')]:
        choose(b, 'x.fpage', body)
        b.wait_for_function("t => document.querySelector('#toast').textContent.includes(t)", arg=words)
        assert b.locator('.hnew').is_visible()

    # dropped on home it opens too
    b.evaluate('''body => { const d = new DataTransfer(); d.items.add(new File([body], 'drop.fpage'));
      document.querySelector('#home').dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: d})); }''',
               json.dumps({**day('Dropped here'), 'key': '2026-03-06'}))
    text(b, 'Dropped here')
    b.wait_for_timeout(1500)

    # a phone: the box fits
    home(b)
    choose(b, 'tide-table.fpage', sealed)
    b.wait_for_selector('#opw[open]')
    b.set_viewport_size({'width': 390, 'height': 780})
    b.wait_for_timeout(300)
    box = b.locator('#opw').bounding_box()
    assert box['x'] >= 0 and box['x'] + box['width'] <= 390, box
    shot(b, 'phone')

    assert not errors, errors
    browser.close()
    print('open page: ok')
