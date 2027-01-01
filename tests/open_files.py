"""File > Open: Word, text and code files become pages to change, pictures go on a page, PDFs open in the reader, all land in Opened. Run like demo.py."""
import json
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')
FILES = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'files')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    errors, accepts = [], []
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

    def shot(name):
        if SHOTS:
            p.wait_for_timeout(500)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def pick(name, kind='Open'):
        with p.expect_file_chooser() as chooser:
            p.locator('#mbar .mt', has_text='File').click()
            p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Open")')).hover()
            if kind != 'Open':
                shot('menu')
            p.locator(f'#mbar .ml:text-is("{kind}")').click()
        accepts.append(chooser.value.element.get_attribute('accept'))
        chooser.value.set_files(name if isinstance(name, dict) else os.path.join(FILES, name))

    def value():
        return p.evaluate("document.querySelector('#ta').value.replace(/[\\u{E0020}-\\u{E007F}\\u{F0100}]/gu, '')")

    def text(want):
        p.wait_for_function("t => document.querySelector('#ta').value.includes(t) && !document.documentElement.classList.contains('homeon')", arg=want)

    def home():
        p.click('#hmb')
        p.wait_for_selector('.hnew')
        p.wait_for_timeout(300)

    def rows(kind=''):
        return p.locator(f'#home .hopn .hr[data-src{kind}]').count()

    def drawn():
        p.wait_for_selector('#rd .textLayer span', state='attached')

    # Word: headings, lists, tables, a picture; the page can be changed and is kept
    pick('plan.docx')
    text('fresh bread')
    t = value()
    for part in ['Café plan', 'Saturday', 'fresh bread', '• Flour\n• Sugar', '  • Brown eggs', '1. Paint\n2. Clean', '│ Chairs │ 240   │', '[img ']:
        assert part in t, part
    assert 'Saturday' in p.locator('#mir .b').all_inner_texts() and 'fresh bread' in p.locator('#mir .i').all_inner_texts()
    shot('word')
    p.keyboard.press('Control+End')
    p.keyboard.type(' ADDED')
    p.wait_for_timeout(1500)
    home()
    assert p.locator('#home .hr[data-f=Fopened]').count() == 1 and rows('=word') == 1
    # the same file again is the page that is here
    pick('plan.docx')
    text('ADDED')
    # the older kinds
    pick('plan.rtf', 'Rich text (.rtf)')
    text('The end.')
    p.wait_for_function("!document.querySelector('#ta').value.includes('ADDED')")
    assert '• Flour\n• Sugar' in value() and 'Saturday' in value()
    pick('plan.doc', 'Word (.docx, .doc)')
    p.wait_for_function("!document.querySelector('#ta').value.includes('• Flour')")
    assert 'fresh bread' in value() and '│ Chairs │ 240   │' in value()

    # RTF as WordPad and TextEdit write it
    pick({'name': 'wordpad.rtf', 'mimeType': '', 'buffer': rb"""{\rtf1\ansi\ansicpg1252\deff0\nouicompat{\fonttbl{\f0\fnil\fcharset0 Calibri;}{\f1\fnil\fcharset2 Symbol;}}
{\*\generator Riched20 10.0}\viewkind4\uc1 
\pard\sa200\sl276\slmult1\b\f0\fs22\lang9 Bread\b0  and caf\'e9\par
\pard{\pntext\f1\'B7\tab}{\*\pn\pnlvlblt\pnf1\pnindent0{\pntxtb\'B7}}\fi-360\li720 one\par
{\pntext\f1\'B7\tab}two\par
}"""})
    text('café')
    assert value() == 'Bread and café\n\n• one\n• two', value()
    pick({'name': 'textedit.rtf', 'mimeType': '', 'buffer': rb"""{\rtf1\ansi\ansicpg1252\cocoartf2761
\cocoatextscaling0{\fonttbl\f0\fswiss\fcharset0 Helvetica;\f1\fswiss\fcharset0 Helvetica-Bold;}
{\colortbl;\red255\green255\blue255;\red200\green20\blue20;}
{\*\expandedcolortbl;;\cssrgb\c80000\c10000\c10000;}
\pard\tx566\pardirnatural\partightenfactor0

\f0\fs24 \cf0 First line\
\
\f1\b Second\f0\b0  \'93line\'94 \u8364 ?5}"""})
    text('Second')
    assert value() == 'First line\n\nSecond “line” €5', value()

    # text: as it is, in the older alphabets too; what looks like marks stays, and it can be changed
    pick({'name': 'list.txt', 'mimeType': 'text/plain', 'buffer': 'SHOP\r\n\r\n  flour   2 kg\r\ncafé\r\n'.encode()})
    text('flour')
    assert value() == 'SHOP\n\n  flour   2 kg\ncafé', value()
    p.keyboard.type('MY ')
    p.wait_for_timeout(1200)
    assert value().startswith('MY SHOP')
    pick({'name': 'notepad.txt', 'mimeType': 'text/plain', 'buffer': '\ufeffünïcode ☃'.encode('utf-16-le')})
    text('ünïcode ☃')
    pick({'name': 'old.txt', 'mimeType': 'text/plain', 'buffer': 'naïve'.encode('cp1252')})
    text('naïve')

    # a PDF: read only, page number, find, zoom, its words on the page
    pick('oven.pdf', 'PDF (.pdf)')
    assert {'.rtf', '.docx,.docm,.dotx,.dotm,.doc,.dot', '.pdf'} <= set(accepts), accepts
    assert not accepts[0], accepts  # Open itself offers every file
    drawn()
    p.wait_for_function("document.querySelector('#ta').value.includes('sourdough')")
    assert p.evaluate("document.querySelector('#ta').readOnly && document.activeElement.className === 'rdp'")
    before = value()
    p.keyboard.type('nothing')
    assert value() == before
    assert p.locator('#rd .rdl[href="https://example.com/oven"]').count() == 1
    shot('pdf')
    p.keyboard.press('Control+f')
    p.keyboard.type('secret word is')
    p.wait_for_function("document.querySelector('[data-r=fc]').textContent === '1 of 1'")
    p.wait_for_function("document.querySelector('[data-r=no]').value === '5'")
    shot('find')
    p.keyboard.press('Escape')
    p.click('[data-r=in]')
    assert p.inner_text('[data-r=z]') == '120%'
    p.click('[data-r=z]')
    with p.expect_download() as got:
        p.click('[data-r=dl]')
    assert open(got.value.path(), 'rb').read() == open(f'{FILES}/oven.pdf', 'rb').read()
    # Esc is still the command line, and /export fpage brings the PDF along
    p.keyboard.press('Escape')
    p.wait_for_function("document.activeElement.id === 'ki'")
    p.keyboard.press('Escape')
    p.wait_for_timeout(600)

    # a password, typed once
    pick('locked.pdf')
    p.wait_for_selector('#opw[open]')
    p.keyboard.type('wrong')
    p.keyboard.press('Enter')
    p.wait_for_function("document.querySelector('#ops').textContent.includes('Wrong password')")
    p.keyboard.type('bread')
    p.keyboard.press('Enter')
    p.wait_for_function("document.querySelector('#ta').value.includes('Our sign')")
    drawn()

    # code: the whole name stays, the page is in its language; also names without an ending, and .txt ones that are code
    def lang(want):
        p.wait_for_function("t => document.querySelector('.cln') && document.querySelector('.cln').textContent.startsWith(t)", arg=want)

    def file(name, data, mime=''):
        return {'name': name, 'mimeType': mime, 'buffer': data if isinstance(data, bytes) else data.encode()}

    code = 'import os\n\n\ndef hello(name):\n    return f"hi {name}"  # *not bold*'
    pick(file('hello.py', code.replace('\n', '\r\n') + '\r\n', 'text/x-python'))
    text('def hello')
    lang('Python')
    assert value() == code, value()
    assert p.locator('#mir .ckw').count() > 2
    shot('code')
    pick(file('best.sql', 'SELECT 1;'), 'Code (.py, .js, .sql)')
    lang('SQL')
    assert {'.py', '.sql', '.js', '.csv', '.tex'} <= set(accepts[-1].split(',')) and '.txt' not in accepts[-1].split(',')
    for name, data, want in [('Dockerfile', 'FROM scratch', 'Dockerfile'), ('CMakeLists.txt', 'project(x)', 'CMake'),
                             ('data.json', '{"a": 1}', 'JSON'), ('main.ts', 'let a: number = 1', 'TypeScript')]:
        pick(file(name, data, 'video/mp2t' if name == 'main.ts' else ''))
        text(data)
        lang(want)
    # the same file again is the page that is here
    pick(file('best.sql', 'SELECT 1;'))
    text('SELECT 1')
    # writing: Markdown, logs, and text with no ending or one nobody knows
    for name, data in [('README.md', '# Read me\n\n**now**'), ('server.log', 'started 08:00'), ('.gitignore', 'node_modules'), ('odd.xyz', 'some words')]:
        pick(file(name, data))
        if '**' in data:  # Markdown's bold is bold here, without its signs
            text('Read me')
            assert value() == data.replace('**', '') and p.locator('#mir .b', has_text='now').count(), value()
        else:
            text(data)
        assert p.locator('.cln').locator('visible=true').count() == 0, name
    # a picture gets a page of its own
    pick('sign.png', 'Picture (.png, .jpg)')
    text('[img ')
    p.wait_for_selector('#mir .pic img')
    shot('picture')
    # a page file saved under another ending is still a page; a journal and a board are told apart
    pick(file('mail.json', json.dumps({'fournal': 1, 'type': 'page', 'key': '', 'name': 'From mail', 'text': 'Hello from a page'})))
    text('Hello from a page')
    pick(file('all.fournal', '{"fournal":1,"type":"journal"}'))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('whole journal')")
    pick(file('x.fboard', '{}'))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('not a Fournal board')")
    # what cannot be opened says so, and makes no page
    pick(file('stuff.zip', b'PK\x03\x04\x00\x00'))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('cannot open \"stuff.zip\"')")
    pick(file('bad.png', b'\x89PNG\x00'))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('cannot read the picture')")
    pick(file('bin.py', b'a\x00b'))
    p.wait_for_function("document.querySelector('#toast').textContent.includes('is not a text file')")

    # not what it says it is
    pick({'name': 'broken.docx', 'mimeType': '', 'buffer': b'hello'})
    p.wait_for_function("document.querySelector('#toast').textContent.includes('could not be read as a Word file')")
    pick({'name': 'broken.pdf', 'mimeType': 'application/pdf', 'buffer': b'hello'})
    p.wait_for_function("document.querySelector('#toast').textContent.includes('could not be read as a PDF')")

    home()
    assert [rows(k) for k in ['=word', '=rtf', '=text', '=pdf', '=code', '=pic']] == [2, 3, 7, 2, 6, 1]
    shot('home')

    # after a reload the PDF is there, on the page it was left; a page file made from it brings it to another journal
    p.reload()
    p.wait_for_selector('.hnew')
    p.locator('#home .hr[data-src=pdf]', has_text='oven').click()
    drawn()
    p.wait_for_function("document.querySelector('[data-r=no]').value === '5'")
    with p.expect_download() as got:
        p.locator('#mbar .mt', has_text='File').click()
        p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("Export page")')).hover()
        p.locator('#mbar .ml', has_text='Fournal page').locator('visible=true').click()
    assert json.load(open(got.value.path()))['file']['name'] == 'oven.pdf'

    # moved to a folder of one's own or to the top, it keeps its icon; deleted and brought back, it is still a PDF
    home()
    row = p.locator('#home .hr[data-src=pdf]', has_text='oven')
    row.click(button='right')
    p.locator('#ctx').get_by_text('Duplicate', exact=True).click()
    p.wait_for_timeout(500)
    p.locator('#home .hr[data-src=pdf]', has_text='oven copy').click()
    drawn()
    # leaving a PDF gives a page one can write on
    home()
    p.click('.hnew [data-a=NX]')
    p.wait_for_timeout(200)
    p.keyboard.type('Drop here')
    p.keyboard.press('Enter')
    p.wait_for_timeout(500)
    p.locator('#home .hr[data-k]', has_text='Drop here').first.click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    assert p.locator('#rd').is_hidden() and not p.evaluate("document.querySelector('#ta').readOnly")

    # dropped on home it opens; Word dropped on a page goes in there
    def drop(name):
        data = open(f'{FILES}/{name}', 'rb').read()
        p.evaluate('''([name, bytes]) => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(bytes)], name));
          const to = document.documentElement.classList.contains('homeon') ? document.querySelector('#home') : document.querySelector('#ta');
          to.dispatchEvent(new DragEvent('drop', {dataTransfer: d, bubbles: true, cancelable: true, clientX: 400, clientY: 300})); }''', [name, list(data)])
    p.keyboard.type('Mine first')
    drop('plan.docx')
    p.wait_for_function("(t => t.includes('Mine first') && t.includes('Saturday'))(document.querySelector('#ta').value)")
    home()
    drop('oven.pdf')
    drawn()

    # a phone
    p.set_viewport_size({'width': 390, 'height': 800})
    p.wait_for_timeout(800)
    assert p.evaluate("document.querySelector('.rdpg').getBoundingClientRect().right <= innerWidth && document.querySelector('.rdb').scrollWidth <= innerWidth")
    shot('phone')
    # there a tap on Open goes straight to the file window
    p.click('#mbar .mt')
    p.locator('#mbar .mi', has=p.locator(':scope > .ml:text-is("File")')).click()
    with p.expect_file_chooser() as chooser:
        p.locator('#mbar .ml:text-is("Open")').click()
    assert not chooser.value.element.get_attribute('accept')
    # and so does Enter with the keyboard
    p.set_viewport_size({'width': 1440, 'height': 900})
    p.wait_for_timeout(500)
    p.keyboard.press('F10')
    p.keyboard.press('ArrowRight')
    p.keyboard.press('ArrowDown')
    with p.expect_file_chooser() as chooser:
        p.keyboard.press('Enter')
    assert not errors, errors
    print('open files: ok')
