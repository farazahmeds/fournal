"""Links to websites: on a page (box, paste, click, change, remove, export), on a board card, in a to-do. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'),
                                          args=['--no-proxy-server', '--host-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'])
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}, device_scale_factor=2 if SHOTS else 1,
                                  accept_downloads=True, permissions=['clipboard-read', 'clipboard-write'])
    context.route('**/*', lambda route: route.continue_() if '127.0.0.1' in route.request.url
                  else route.fulfill(status=200, content_type='text/html', body='<title>site</title>'))
    p = context.new_page()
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

    def shot(name):
        if SHOTS:
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def seen():  # the page without its invisible marks
        return p.evaluate("document.querySelector('#ta').value.replace(/[\\u{E0020}-\\u{E007F}\\u{F0100}]/gu, '')")

    def back(n):  # select the last n characters
        for _ in range(n):
            p.keyboard.press('Shift+ArrowLeft')

    def paste(text):
        p.evaluate('t => navigator.clipboard.writeText(t)', text)
        p.keyboard.press('Control+v')
        p.wait_for_timeout(250)

    def links():
        return p.locator('#mir .lnk').all_inner_texts()

    def opens(target):
        with context.expect_page() as tab:
            target.click()
        url = tab.value.url
        tab.value.close()
        return url

    def drawn(text):  # the words are drawn under the textarea, so click where they are
        p.keyboard.press('Control+End')  # the cursor cuts the words it is in
        p.wait_for_timeout(200)
        box = p.locator('#mir .lnk', has_text=text).first.bounding_box()
        class At:
            def click(self, **kw):
                p.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2, **kw)
            def hover(self):
                p.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        return At()

    p.click('.hnew [data-a=NX]')
    p.wait_for_timeout(150)
    p.keyboard.type('Links')
    p.keyboard.press('Enter')
    p.wait_for_timeout(400)
    p.click('#home [data-p=X] .hr[data-k]:has-text("Links")')
    p.wait_for_selector('#inkSwitch')
    p.wait_for_timeout(600)

    # words, Ctrl+K, an address without https
    p.keyboard.type('Read the guide')
    back(5)
    p.keyboard.press('Control+k')
    p.wait_for_selector('#lnp:not([hidden])')
    p.keyboard.type('example.com/guide')
    assert p.locator('#lnp .li').all_inner_texts() == ['example.com/guide\nwebsite'], p.locator('#lnp .li').all_inner_texts()
    shot('box')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    assert links() == ['guide'] and seen() == 'Read the guide', (links(), seen())
    p.keyboard.type(' today.')
    assert seen() == 'Read the guide today.' and links() == ['guide']

    # a click opens it in a new tab, the address shows on hover
    assert opens(drawn('guide')) == 'https://example.com/guide'
    drawn('guide').hover()
    p.mouse.move(700, 600)
    drawn('guide').hover()
    assert p.get_attribute('#ta', 'title') == 'https://example.com/guide'

    # an address pasted over words, and one pasted alone; each is one undo
    p.keyboard.press('Control+End')
    p.keyboard.type(' See maps')
    back(4)
    paste('https://maps.example.org/a_(b)?q=1&r=2#x')
    assert links() == ['guide', 'maps'], links()
    assert opens(drawn('maps')) == 'https://maps.example.org/a_(b)?q=1&r=2#x'
    p.keyboard.press('Control+End')
    p.keyboard.press('Enter')
    paste('https://news.example.org/today')
    assert links()[-1] == 'https://news.example.org/today', links()
    p.keyboard.press('Control+z')
    p.wait_for_timeout(200)
    assert len(links()) == 2 and seen().endswith('See maps\n'), (links(), seen())
    paste('https://news.example.org/today')

    # Backspace after a link with a long address takes one letter
    p.keyboard.press('Enter')
    p.keyboard.type('long')
    back(4)
    paste('https://example.com/' + 'a' * 300)
    p.keyboard.press('Control+End')
    p.keyboard.press('Backspace')
    assert links()[-1] == 'lon' and seen().endswith('\nlon'), (links(), seen()[-20:])

    # not an address that could run something, and code keeps its text
    p.keyboard.press('Control+End')
    p.keyboard.press('Enter')
    p.keyboard.type('bad')
    back(3)
    p.keyboard.press('Control+k')
    p.keyboard.type('javascript:alert(1)')
    assert not p.locator('#lnp .ky', has_text='website').count()
    p.keyboard.press('Escape')
    p.wait_for_timeout(200)
    assert seen().endswith('\nbad') and len(links()) == 4

    # right-click: change, copy the address, remove
    drawn('guide').click(button='right')
    p.wait_for_selector('#sm:not([hidden])')
    shot('menu')
    p.click('#sm .si:has-text("Copy address")')
    p.wait_for_timeout(200)
    assert p.evaluate('navigator.clipboard.readText()') == 'https://example.com/guide'
    drawn('guide').click(button='right')
    p.click('#sm .si:has-text("Change link")')
    p.wait_for_selector('#lnp:not([hidden])')
    assert p.input_value('#lnp input') == 'https://example.com/guide'
    p.keyboard.type('www.example.net')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    assert opens(drawn('guide')) == 'https://www.example.net/'
    drawn('maps').click(button='right')
    p.click('#sm .si:has-text("Remove link")')
    p.wait_for_timeout(300)
    assert 'maps' not in links() and 'See maps' in seen()
    shot('page')

    # out of Fournal: text has the address, a PDF can be clicked
    def export(kind):
        p.click('#ta', position={'x': 600, 'y': 500})
        p.keyboard.press('Control+End')
        p.keyboard.press('Enter')
        p.keyboard.type('/export ' + kind)
        with p.expect_download() as got:
            p.keyboard.press('Enter')
        return open(got.value.path(), 'rb').read()
    text = export('txt').decode()
    assert 'the guide (https://www.example.net/) today' in text and text.count('news.example.org') == 1, text
    pdf = export('pdf')
    assert b'/URI (https://www.example.net/)' in pdf and pdf.count(b'/Subtype /Link') >= 3

    # a to-do: a click on its address opens it, a click beside it edits it
    def command(text):
        for _ in range(4):
            p.keyboard.press('Escape')
            p.wait_for_timeout(300)
            if p.evaluate("document.activeElement.id === 'ki'"):
                break
        p.keyboard.type(text)
        p.keyboard.press('Enter')
        p.wait_for_timeout(600)
    command('T0D0')
    p.keyboard.type('Pay at https://pay.example.com/x, soon')
    p.keyboard.press('Enter')
    p.wait_for_selector('#tdo .trow a.wl')
    assert opens(p.locator('#tdo .trow a.wl')) == 'https://pay.example.com/x'
    assert not p.locator('#tdo .tre').count()

    # a board card: the description and a message
    command('BOARD NEW Plans')
    p.wait_for_selector('#brd .bl')
    p.locator('#brd [data-a=addc]').first.click()
    p.keyboard.type('A card')
    p.keyboard.press('Enter')
    p.wait_for_timeout(500)
    p.locator('#brd .bc', has_text='A card').first.click()
    p.wait_for_selector('#bcdesc')
    p.click('#bcdesc')
    p.keyboard.type('Ask for the form')
    back(4)
    p.click('#bdw [data-a=dlink]')
    p.wait_for_selector('#lnp:not([hidden])')
    p.keyboard.type('forms.example.com')
    shot('card-box')
    p.keyboard.press('Enter')
    p.wait_for_timeout(300)
    assert p.input_value('#bcdesc') == 'Ask for the [form](https://forms.example.com/)', p.input_value('#bcdesc')
    p.click('#bccmt')
    p.wait_for_selector('#bcdv:not([hidden])')
    assert p.inner_text('#bcdv') == 'Ask for the form' and not p.is_visible('#bcdesc')
    assert opens(p.locator('#bcdv a')) == 'https://forms.example.com/'
    p.click('#bccmt')
    p.keyboard.type('@Test see this')
    back(4)
    paste('https://chat.example.com/1')
    assert p.input_value('#bccmt') == '@Test see [this](https://chat.example.com/1)'
    p.keyboard.press('Control+Enter')
    p.wait_for_selector('.bcmb a.wl')
    assert p.inner_text('.bcmb') == '@Test see this' and p.locator('.bcmb .men').count() == 1
    p.wait_for_timeout(1800)
    shot('card')
    p.click('#bcdv', position={'x': 300, 'y': 60})
    assert p.is_visible('#bcdesc') and p.evaluate("document.activeElement.id") == 'bcdesc'
    p.keyboard.press('Home')
    for _ in range(14):
        p.keyboard.press('ArrowRight')
    p.keyboard.press('Shift+ArrowRight')
    p.keyboard.press('Control+k')
    assert p.input_value('#lnp input') == 'https://forms.example.com/'
    p.keyboard.type('new.example.com')
    p.keyboard.press('Enter')
    p.wait_for_timeout(200)
    assert p.input_value('#bcdesc') == 'Ask for the [form](https://new.example.com/)', p.input_value('#bcdesc')
    assert not errors, errors
    browser.close()
