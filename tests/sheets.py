"""Pages you can see: sheets of A4 in Scratch, one long sheet for days, zoom, Page size, the page count.
Serve Fournal at 127.0.0.1:3000. CHROMIUM=path picks a browser, SHOTS=folder keeps pictures."""
import os, random, re
from playwright.sync_api import sync_playwright

URL, SHOTS = 'http://127.0.0.1:3000/', os.environ.get('SHOTS')
random.seed(4)
WORDS = 'bread coffee morning the a of harbour window counter people slowly light and'.split()
LONG = '\n\n'.join(f'{i} ' + ' '.join(random.choice(WORDS) for _ in range(random.randint(1, 130))) for i in range(40))
# where a character of the text is drawn, and the gaps between sheets
TOOLS = r'''() => {
  const ta = document.querySelector('#ta'), mir = document.querySelector('#mir');
  window.at = off => { const w = document.createTreeWalker(mir, 4); let n, o = 0;
    while ((n = w.nextNode())) { if (n.parentNode.closest('.mr,.hr,.pgb') || n.data === '\u00a0' && n.parentNode.classList.contains('cur')) continue;
      if (off < o + n.data.length) { const r = document.createRange(); r.setStart(n, off - o); r.setEnd(n, off - o + 1); const q = [...r.getClientRects()].pop(); return {x:q.left, y:q.top, h:q.height}; } o += n.data.length; } };
  window.show = off => { ta.scrollTop += at(off).y - ta.getBoundingClientRect().top - ta.clientHeight / 2; };
  window.gaps = () => [...document.querySelectorAll('.pgb')].map(e => Math.round(e.getBoundingClientRect().top - mir.getBoundingClientRect().top + mir.scrollTop));
  window.seen = () => { const c = mir.querySelector('.cur').getBoundingClientRect(), m = mir.getBoundingClientRect(); return c.top >= m.top - 1 && c.bottom <= m.bottom + 1; }; }'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'))

    def start(url=URL, **k):
        page = browser.new_context(service_workers='block', color_scheme='dark', **{'viewport': {'width': 1440, 'height': 900}, **k}).new_page()
        page.set_default_timeout(8000)
        page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)))
        page.goto(url)
        return page

    p = start()
    for prompt, answer in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                           ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("t => document.querySelector('#pl').textContent.trim() === t", arg=prompt)
        p.keyboard.type(answer)
        p.keyboard.press('Enter')
    p.wait_for_selector('.hnew')
    p.evaluate(TOOLS)

    def has(c): return p.evaluate("c => document.documentElement.classList.contains(c)", c)
    def caret(): return p.evaluate("document.querySelector('#ta').selectionStart")
    def write(t, at=None):
        p.evaluate("([t, a]) => { const e = document.querySelector('#ta'); e.focus(); e.value = t; e.setSelectionRange(a, a); e.dispatchEvent(new Event('input')); }", [t, len(t) if at is None else at])
        p.wait_for_timeout(800)
    def clicks(text, n=12):
        for off in random.sample([i for i, c in enumerate(text) if c != '\n'], n):
            p.evaluate('o => show(o)', off)
            p.wait_for_timeout(40)
            q = p.evaluate('o => at(o)', off)
            p.mouse.move(q['x'] + 1, q['y'] + q['h'] / 2 - 2)
            p.mouse.click(q['x'] + 2, q['y'] + q['h'] / 2)
            p.wait_for_timeout(30)
            assert caret() == off, (off, caret(), q)
    def menu(*names):
        p.locator('#mbar').get_by_text(names[0], exact=True).click()
        for n in names[1:-1]:
            p.locator('.mi:visible', has=p.locator(f':scope > .ml:text-is("{n}")')).last.hover(position={'x': 40, 'y': 9})
            p.wait_for_timeout(350)
        p.locator('.mi:visible', has=p.locator(f':scope > .ml:text-is("{names[-1]}")')).last.click()
        p.wait_for_timeout(250)
    def panel(*keys):
        p.click('#zmb')
        for k in keys:
            p.click(f'#zmp [data-z="{k}"]')
        p.keyboard.press('Escape')
        p.wait_for_timeout(150)
        assert p.locator('#zmp').is_hidden()
    def pages():
        menu('File', 'This scratch', 'Details')
        p.wait_for_selector('#pop.on .pgd')
        p.wait_for_function("!document.querySelector('#popb').textContent.includes('Looking…')")
        t = p.locator('#popb').inner_text()
        p.keyboard.press('Escape')
        p.wait_for_timeout(150)
        return t

    # a day is one long sheet; a scratch page is A4
    p.locator('#home').get_by_text('Daily', exact=True).first.click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    p.wait_for_timeout(400)
    write(LONG)
    assert has('sheet') and not has('sheets') and p.evaluate('gaps().length') == 0
    clicks(LONG, 5)
    p.click('#hmb')
    p.locator('#home').get_by_text('New Scratch', exact=True).first.click()
    p.wait_for_timeout(600)
    write(LONG)
    assert has('sheets')
    G = p.evaluate('gaps()')
    assert len(G) >= 3
    clicks(LONG)

    # the bottom bar: the page you are on and how many, following the scrolling and the cursor; a day has none
    def bar(): return re.search(r'PAGE (\d+) OF (\d+)', p.locator('#sl').inner_text()).groups()
    total = str(len(G) + 1)
    for top, page in [(0, '1'), (G[0] + 300, '2'), (1e9, total)]:
        p.mouse.move(600, 300)
        p.mouse.wheel(0, 1)
        p.evaluate("t => { document.querySelector('#ta').scrollTop = t; }", top)
        p.wait_for_timeout(200)
        assert bar() == (page, total), (bar(), page, total)
    p.keyboard.press('Control+Home')
    p.wait_for_timeout(100)
    assert bar() == ('1', total), bar()
    p.keyboard.press('Control+End')
    p.keyboard.type('\n' * 60)
    p.wait_for_timeout(200)
    assert int(bar()[0]) > int(total) and bar()[0] == bar()[1], bar()
    menu('Edit', 'Page format', 'Page size', 'Continuous')
    assert 'PAGE ' not in p.locator('#sl').inner_text().replace('PAGE:', '') and 'WORDS' in p.locator('#sl').inner_text()
    menu('Edit', 'Page format', 'Page size', 'A4')
    write(LONG)

    # the cursor stays in sight over a sheet's end, and typing finds the same ends as measuring afresh
    p.evaluate("g => { document.querySelector('#ta').scrollTop = g - 400; }", G[0])
    p.mouse.move(600, 300)
    p.mouse.click(600, 300)
    for _ in range(30):
        p.keyboard.press('ArrowDown')
        p.wait_for_timeout(15)
        assert p.evaluate('seen()')
    p.keyboard.type('some new words here ')
    p.keyboard.press('Enter')
    p.wait_for_timeout(50)
    quick = p.evaluate('gaps()')
    p.wait_for_timeout(850)
    assert quick == p.evaluate('gaps()')
    here = caret()
    p.keyboard.press('PageDown')
    p.wait_for_timeout(50)
    assert caret() > here and p.evaluate('seen()')

    # a selection dragged from one sheet to the next
    p.evaluate("g => { document.querySelector('#ta').scrollTop = g - 400; }", G[0])
    p.mouse.move(400, 300)
    p.mouse.down()
    p.mouse.move(600, 500, steps=5)
    p.mouse.move(700, 800, steps=8)
    p.mouse.up()
    a, b = p.evaluate("[document.querySelector('#ta').selectionStart, document.querySelector('#ta').selectionEnd]")
    q = p.evaluate('([a, b]) => [at(a), at(b)]', [a, b])
    assert abs(q[0]['x'] - 400) < 12 and abs(q[0]['y'] - 300) < 30 and abs(q[1]['x'] - 700) < 12 and abs(q[1]['y'] - 800) < 30, q

    # a table is not cut by a sheet's end
    table = '┌────┐\n' + '│ ab │\n' * 8 + '└────┘'
    write('\n'.join(f'row {i}' for i in range(50)) + '\n' + table + '\nafter', 5)
    assert p.evaluate("document.querySelector('.pgb').nextSibling.textContent").startswith('┌')

    # zoom: the same words on each sheet, and clicks still meet them
    write(LONG, 0)
    n = p.evaluate('gaps().length')
    panel('in', 'in', 'in')
    assert p.evaluate('gaps().length') == n and has('zmd')
    clicks(LONG, 5)
    panel('100', 'out', 'out')
    assert p.evaluate('gaps().length') == n
    clicks(LONG, 5)
    panel('fit')
    panel('fit')
    assert not has('zmd')

    # a pinch: the page follows, and the line under the fingers stays there
    def pinch(dy, times):
        for _ in range(times):
            p.evaluate("d => document.elementFromPoint(700, 500).dispatchEvent(new WheelEvent('wheel', {deltaY:d, ctrlKey:true, bubbles:true, cancelable:true, clientX:700, clientY:500}))", dy)
            p.wait_for_timeout(16)
        p.wait_for_timeout(400)
    def zoom(): return int(re.search(r'(\d+)%', p.get_attribute('#zmb', 'title'))[1])
    def tiles(): return p.locator('.ovt').count()
    off = LONG.index('\n\n20 ') + 2
    p.evaluate('o => show(o)', off)
    p.wait_for_timeout(100)
    p.evaluate("o => { document.querySelector('#ta').scrollTop += at(o).y - 500; }", off)
    p.wait_for_timeout(100)
    for dy, times in [(3, 10), (-3, 22)]:
        before = p.evaluate('o => at(o).y', off)
        pinch(dy, times)
        assert abs(p.evaluate('o => at(o).y', off) - before) < 3, (before, p.evaluate('o => at(o).y', off))
        assert (zoom() < 75) if dy > 0 else zoom() > 140, zoom()
        assert p.evaluate("document.querySelector('.page').style.transform") == ''
    clicks(LONG, 4)
    panel('100')
    # smaller still: all pages side by side, down to thumbnails; a click goes to one, Esc back
    pinch(5, 25)
    assert tiles() == n + 1 and zoom() < 30, (tiles(), zoom())
    pinch(5, 25)
    assert zoom() == 8 and tiles() == n + 1
    p.keyboard.press('Escape')
    p.wait_for_timeout(200)
    assert tiles() == 0 and zoom() == 100 and p.locator('#cl').is_hidden()
    menu('View', 'Zoom', 'All pages')
    assert tiles() == n + 1
    p.locator('.ovt').nth(2).click()
    p.wait_for_timeout(200)
    assert tiles() == 0 and bar() == ('3', str(n + 1)) and zoom() == 100, bar()
    p.keyboard.type('Q')
    assert p.evaluate("document.querySelector('#ta').value.length") == len(LONG) + 1 and p.evaluate('seen()')
    panel('all')
    pinch(-5, 25)
    assert tiles() == 0 and zoom() > 55
    panel('100', 'all')
    p.keyboard.type('w')  # writing goes on where the cursor is
    p.wait_for_timeout(200)
    assert tiles() == 0 and p.evaluate("document.querySelector('#ta').value.includes('Qw')") and p.evaluate('seen()')
    write(LONG, 0)

    # sizes, and how many pages in Details
    assert 'Pages' in pages() and f'{n + 1}' in pages().split('Pages')[1][:12]
    menu('Edit', 'Page format', 'Page size', 'A5')
    assert p.evaluate('gaps().length') > n
    menu('Edit', 'Page format', 'Orientation', 'Landscape')
    small = p.evaluate('gaps().length')
    clicks(LONG, 5)
    with p.expect_download() as got:
        menu('File', 'Export page', 'PDF')
    pdf = open(got.value.path(), 'rb').read()
    box = re.search(rb'/MediaBox ?\[ ?0 0 ([\d.]+) ([\d.]+)', pdf)
    assert [round(float(x)) for x in box.groups()] == [595, 420], box.groups()
    p.keyboard.press('Escape')
    p.wait_for_timeout(300)

    # kept after a restart
    p.wait_for_timeout(1200)
    p.reload()
    p.wait_for_function("document.querySelector('#pl').textContent.trim() === 'PASSWORD:' || !!document.querySelector('.hnew')")
    if p.locator('.hnew').count() == 0 or not p.locator('.hnew').first.is_visible():
        p.keyboard.type('testing123')
        p.keyboard.press('Enter')
    p.evaluate(TOOLS)
    p.wait_for_selector('#home .hr[data-k], #ta')
    p.wait_for_timeout(1200)
    if has('homeon'):
        p.locator('#home [data-p=X] .hr[data-k]').first.click()
        p.wait_for_timeout(900)
    assert p.evaluate('gaps().length') == small, (p.evaluate('gaps().length'), small)
    assert not p.errors, p.errors

    # a phone has no room for sheets
    m = start(URL + '?demo', viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    m.wait_for_selector('#home .pgr.now')
    m.evaluate("[...document.querySelectorAll('#home .hr[data-k]')].find(e => e.textContent.includes('Handbook') || e.textContent.includes('Opening party')).click()")
    m.wait_for_timeout(900)
    assert not m.evaluate("document.documentElement.classList.contains('sheet')") and not m.errors

    # the demo has a page of a few small sheets
    d = start(URL + '?demo')
    d.wait_for_selector('#home .pgr.now')
    d.evaluate("[...document.querySelectorAll('#home .hr[data-k]')].find(e => e.textContent.includes('Handbook')).click()")
    d.wait_for_timeout(900)
    assert d.locator('.pgb').count() >= 3, d.locator('.pgb').count()
    if SHOTS:
        d.evaluate("document.querySelector('#ta').scrollTop = 1100")
        d.wait_for_timeout(300)
        d.screenshot(path=f'{SHOTS}/sheets.png')
    # from left to right: one sheet is the real one, the others are copies that look the same
    d.click('#hmb')
    d.wait_for_timeout(500)
    d.evaluate("[...document.querySelectorAll('#home .hr[data-k]')].find(e => e.textContent.includes('A walk for guests')).click()")
    d.wait_for_timeout(900)
    d.click('#zmb')
    d.click('#zmp [data-z=side]')
    d.keyboard.press('Escape')
    d.wait_for_timeout(400)
    at = lambda: d.evaluate("[...document.querySelectorAll('.sdp')].findIndex(e => e.style.left === document.querySelector('.page').style.left)")
    sheets = d.locator('.sdp').count()
    assert sheets >= 2
    d.evaluate("document.querySelector('#ta').focus()")
    d.keyboard.press('Control+Home')
    d.wait_for_timeout(300)
    assert at() == 0
    d.evaluate("document.querySelector('.pgv').scrollLeft = document.querySelectorAll('.sdp')[1].offsetLeft - 60")
    d.wait_for_timeout(400)
    LOOK = '''live => { const s = live ? document.querySelector('.page') : document.querySelectorAll('.sdp')[1], m = live ? document.querySelector('#mir') : s.querySelector('.mirc');
      const B = s.getBoundingClientRect(), w = document.createTreeWalker(m, 4), O = []; let n;
      while ((n = w.nextNode())) { if (!n.data.trim() || n.parentNode.closest('.cur')) continue; const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) if (q.width && q.top > B.top && q.bottom < B.bottom) O.push([n.data.slice(0, 9), Math.round(q.left - B.left), Math.round(q.top - B.top)]); }
      return O; }'''
    copy = d.evaluate(LOOK, False)
    b = d.locator('.sdp').nth(1).bounding_box()
    d.mouse.move(b['x'] + 120, b['y'] + 200)
    d.mouse.click(b['x'] + 125, b['y'] + 200)
    d.wait_for_timeout(300)
    real = d.evaluate(LOOK, True)
    assert at() == 1 and len(copy) == len(real) > 3, (at(), len(copy), len(real))
    assert all(abs(x[1] - y[1]) < 3 and abs(x[2] - y[2]) < 3 for x, y in zip(copy, real))
    d.keyboard.press('Control+End') # typing past the end of a sheet makes the next one and goes there
    for _ in range(40):
        d.keyboard.press('Enter')
    d.keyboard.type('more')
    d.wait_for_timeout(400)
    assert d.locator('.sdp').count() > sheets and at() == d.locator('.sdp').count() - 1
    c = d.evaluate("(() => { const c = document.querySelector('#mir .cur').getBoundingClientRect(), v = document.querySelector('.pgv').getBoundingClientRect(); return c.left > v.left && c.right < v.right && c.top > v.top && c.bottom < v.bottom; })()")
    assert c
    d.click('#zmb')
    d.click('#zmp button:has-text("Pages")')
    d.keyboard.press('Escape')
    d.wait_for_timeout(300)
    assert not d.evaluate("document.documentElement.classList.contains('sideways')")
    assert not d.errors, d.errors
    print('sheets: ok')
