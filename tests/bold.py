"""Bold, italic, underline, strike through: no signs around the words, the keys, old pages, Markdown, tables, lists, copy and paste. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1280, 'height': 800}, device_scale_factor=2 if SHOTS else 1,
                                  accept_downloads=True, permissions=['clipboard-read', 'clipboard-write'])
    context.route('**/*', lambda r: r.continue_() if '127.0.0.1' in r.request.url else r.abort())
    p = context.new_page()
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000')
    for prompt, answer in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                           ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("prompt => document.querySelector('#pl').textContent.trim() === prompt", arg=prompt)
        p.keyboard.type(answer)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')
    press, write = p.keyboard.press, p.keyboard.type

    def raw():  # the page, its marks written out as {b} and {/b}
        p.wait_for_timeout(60)
        return p.evaluate(r"""document.querySelector('#ta').value.replace(/\u{F0100}/gu, '')
            .replace(/[\u{E0020}-\u{E007E}]/gu, c => String.fromCharCode(c.codePointAt(0) - 0xE0000))""")

    def is_(want):
        got = raw()
        assert got == want, (got, want)

    def drawn(k):
        return p.evaluate("k => [...document.querySelectorAll('#mir .' + k)].map(e => e.textContent).join('')", k)

    def clear():
        press('Control+a')
        press('Delete')
        is_('')

    def put(text):  # as another app would: pasted
        p.evaluate('t => navigator.clipboard.writeText(t)', text)
        press('Control+v')
        p.wait_for_timeout(150)

    p.click('.hnew [data-a=NX]')
    p.wait_for_timeout(150)
    write('Styles')
    press('Enter')
    p.wait_for_timeout(400)
    p.click('#home [data-p=X] .hr[data-k]:has-text("Styles")')
    p.wait_for_function("document.activeElement.id === 'ta'")
    p.wait_for_timeout(300)
    clear()

    # typed: on, off with the same key, off again with nothing written
    write('a ')
    press('Control+b')
    write('bold')
    press('Control+b')
    write(' and ')
    press('Control+i')
    write('slanted')
    press('Control+i')
    write(' ')
    press('Control+u')
    write('under')
    press('Control+u')
    write(' ')
    press('Control+Shift+x')
    write('gone')
    press('Control+Shift+x')
    write(' end')
    is_('a {b}bold{/b} and {i}slanted{/i} {u}under{/u} {s}gone{/s} end')
    assert [drawn(k) for k in 'bius'] == ['bold', 'slanted', 'under', 'gone']
    press('Control+b')
    press('Control+b')
    is_('a {b}bold{/b} and {i}slanted{/i} {u}under{/u} {s}gone{/s} end')
    clear()

    # selected words: on, a second style, off
    write('one two three')
    for _ in range(5):
        press('Shift+ArrowLeft')
    press('Control+b')
    is_('one two {b}three{/b}')
    press('Control+i')
    is_('one two {b}{i}three{/b}{/i}')
    press('Control+b')
    is_('one two {i}three{/i}')
    press('Control+z')
    is_('one two {b}{i}three{/b}{/i}')
    press('Control+z')
    is_('one two {b}three{/b}')
    clear()

    # Enter ends a style, in the middle of it both lines keep it; Space then Backspace ends it
    press('Control+b')
    write('top')
    press('Enter')
    write('plain')
    is_('{b}top{/b}\nplain')
    clear()
    press('Control+b')
    write('ab')
    press('ArrowLeft')
    press('Enter')
    is_('{b}a{/b}\n{b}b{/b}')
    clear()
    press('Control+b')
    write('ab ')
    press('Backspace')
    write(' c')
    is_('{b}ab{/b} c')
    clear()

    # everything selected: a title, a list, a #label, code and a picture's line stay what they are
    put('# Title\n• point\n1. first\nword #label more\n```py\nx = 1\n```\nend')
    press('Control+a')
    press('Control+b')
    is_('# {b}Title{/b}\n• {b}point{/b}\n1. {b}first{/b}\n{b}word{/b} #label{b} more{/b}\n```py\nx = 1\n```\n{b}end{/b}')
    assert p.locator('#mir .tag').inner_text() == '#label'
    press('Control+a')
    press('Control+b')
    assert '{b}' not in raw()
    clear()

    # Markdown, typed; Ctrl+Z gives the signs back
    write('so **very** good and *fine* and __low__ and ~~no~~.')
    is_('so {b}very{/b} good and {i}fine{/i} and {u}low{/u} and {s}no{/s}.')
    clear()
    write('a **b**')
    is_('a {b}b{/b}')
    press('Control+z')
    is_('a **b**')
    clear()
    write('***both***')
    assert '*' not in raw() and drawn('b') == 'both' and drawn('i') == 'both', raw()
    clear()
    plain = 'x**2 + y**2, 2 * 3 * 4, 2 ** 3 ** 4, __init__.py, a__b__c, `**kw**`, https://a.b/c__d__e, $a*b*c$, 5* or 6*'
    put(plain)
    is_(plain)
    clear()
    put('```py\ndef f(*a, **k): return a**2*b**2\n```\n**out**')
    is_('```py\ndef f(*a, **k): return a**2*b**2\n```\n{b}out{/b}')
    clear()

    # a table keeps straight, with styles typed in it and with signs taken out of it
    write('/table(2,2)')
    press('Enter')
    press('Control+b')
    write('Name')
    press('Tab')
    write('x')
    press('Tab')
    write('a longer one')
    lines = p.evaluate(r"document.querySelector('#ta').value.replace(/[\u{E0020}-\u{E007F}\u{F0100}]/gu, '')").strip().split('\n')
    assert len({len(x) for x in lines}) == 1 and '{b}Name{/b}' in raw(), raw()
    assert lines[1] == '│ Name         │ x   │', lines
    press('Control+a')
    press('Delete')
    clear()
    put('┌──────┬─────┐\n│ **A** │ b   │\n└───────┴─────┘')
    assert '│ {b}A{/b}   │ b   │' in raw(), raw()
    clear()

    # the other keys
    write('words')
    press('Control+Alt+Digit2')
    is_('{h:2}words')
    press('Control+Alt+Digit0')
    is_('words')
    press('Control+a')
    press('Control+Shift+h')
    is_('{g:yellow}words{/g}')
    press('Control+e')
    is_('{g:yellow}{k}words{/g}{/k}')
    press('Control+\\')
    is_('words')
    press('End')
    press('Enter')
    write('more')
    press('Control+a')
    press('Control+Shift+Digit8')
    is_('• words\n• more')
    press('Control+Shift+Digit7')
    is_('1. words\n2. more')
    press('Control+Shift+Digit7')
    is_('words\nmore')
    press('Control+End')
    press('Control+Shift+Digit8')
    write('!')
    is_('words\n• more!')
    clear()

    # copied: plain words for other apps, bold for those that take it, and bold again in here
    write('see **this** now')
    is_('see {b}this{/b} now')
    press('Control+a')
    press('Control+c')
    clip = p.evaluate("""async () => { const [i] = await navigator.clipboard.read(), get = async t => (await i.getType(t)).text();
        return [await get('text/plain'), await get('text/html')]; }""")
    assert clip[0] == 'see this now' and '<b>this</b>' in clip[1], clip
    clear()
    press('Control+v')
    is_('see {b}this{/b} now')
    with p.expect_download() as got:
        write('\n/export txt')
        press('Enter')
    assert open(got.value.path(), encoding='utf-8').read().strip().startswith('see this now')
    clear()

    # a page kept from before, with its signs: clean when it opens, and its name and first line too
    p.evaluate("""() => { const ta = document.querySelector('#ta');
        ta.value = '# The **big** day\\n\\nIt was ** really ** *good*, __yes__ and ~~not~~ bad.\\n\\n┌────────┬─────┐\\n│ **Ab** │ c   │\\n└────────┴─────┘\\n'; ta.dispatchEvent(new Event('input')); }""")
    p.wait_for_timeout(1800)
    assert '**' in raw()
    press('Escape')
    write('HOME')
    press('Enter')
    p.wait_for_timeout(600)
    p.reload()
    p.wait_for_selector('.hnew')
    p.wait_for_timeout(600)
    names = p.locator('#home .hr').all_inner_texts()
    assert not any('*' in n for n in names), names
    if SHOTS:
        p.screenshot(path=f'{SHOTS}/home.png')
    p.click('#home [data-p=X] .hr[data-k]:has-text("Styles")')
    p.wait_for_function("document.querySelector('#ta').value.includes('really')")
    is_('# The {b}big{/b} day\n\nIt was {b} really {/b} {i}good{/i}, {u}yes{/u} and {s}not{/s} bad.\n\n┌────────┬─────┐\n│ {b}Ab{/b}     │ c   │\n└────────┴─────┘\n')
    if SHOTS:
        p.screenshot(path=f'{SHOTS}/page.png')

    # a PDF of it is made
    with p.expect_download() as got:
        write('/export pdf')
        press('Enter')
    if SHOTS:
        got.value.save_as(f'{SHOTS}/page.pdf')

    # a code page is left as it is, also when it is the first page opened after a start
    code = 'def f(*a, **k):\n    return a *b* 2 **c** 3, "__x y__"\n'
    p.click('#hmb')
    p.wait_for_timeout(400)
    p.click('.hnew [data-a=NX]')
    p.wait_for_timeout(150)
    write('sum.py')
    press('Enter')
    p.wait_for_timeout(400)
    p.click('#home [data-p=X] .hr[data-k]:has-text("sum.py")')
    p.wait_for_function("document.activeElement.id === 'ta'")
    p.wait_for_timeout(300)
    p.evaluate("t => { const ta = document.querySelector('#ta'); ta.value = t; ta.dispatchEvent(new Event('input')); }", code)
    press('Control+Home')
    press('Control+b')
    is_(code)
    p.wait_for_timeout(1700)
    p.reload()
    p.wait_for_timeout(1500)
    if p.locator('.hnew').is_visible():
        p.click('#home [data-p=X] .hr[data-k]:has-text("sum.py")')
    p.wait_for_function("document.querySelector('#ta').value.includes('def f')")
    p.wait_for_timeout(600)
    is_(code)

    # a phone: the / menu's styles, no signs
    p.set_viewport_size({'width': 390, 'height': 800})
    p.click('#hmb')
    p.wait_for_timeout(400)
    p.click('#home [data-p=X] .hr[data-k]:has-text("Styles")')
    p.wait_for_function("document.querySelector('#ta').value.includes('really')")
    write('/bold')
    press('Enter')
    write('from a phone')
    assert raw().endswith('{b}from a phone{/b}')
    if SHOTS:
        p.screenshot(path=f'{SHOTS}/phone.png')
    assert not errors, errors
    browser.close()
    print('bold: ok')
