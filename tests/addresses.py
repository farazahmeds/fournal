"""Addresses: whatever is on the screen has a link of its own in the address bar, and the link leads back to it.
Run like demo.py. With SHOT=/tmp/x it saves pictures."""
import os
from urllib.parse import unquote
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3000/'

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/opt/pw-browsers/chromium'))
    errors = []

    def watch(p):
        p.set_default_timeout(8000)
        p.on('pageerror', lambda error: errors.append(str(error)))
        return p

    def at(p, want):
        for _ in range(60):
            got = unquote(p.evaluate('location.hash'))
            if got == want:
                return
            p.wait_for_timeout(100)
        raise AssertionError(f'address is {got}, not {want}')

    def shown(p):
        return p.evaluate("['fld','atl','brd','tdo','cpg','gol','home'].find(id => { const e = document.getElementById(id); return e && !e.hidden; }) || 'page'")

    def go(p, link):
        p.evaluate('h => { location.hash = h; }', link)

    def typing(p, text):
        p.keyboard.type(text)
        p.keyboard.press('Enter')

    # ---- the demo: one of everything ----
    d = watch(browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}).new_page())
    d.goto(URL + '?demo')
    d.wait_for_selector('#home .pgr.now')
    at(d, '#/robin')
    d.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
    at(d, '#/robin/scratch/loose-ideas')
    d.go_back()
    at(d, '#/robin')
    assert shown(d) == 'home'
    d.go_forward()
    at(d, '#/robin/scratch/loose-ideas')
    assert shown(d) == 'page'
    for link, screen in [('todo', 'tdo'), ('calendar', 'cpg'), ('board/street-fair', 'brd'), ('journal', 'page'),
                         ('opened/lease-notes', 'page'), ('goals/' + d.evaluate('String(new Date().getFullYear())'), 'gol'),
                         ('board/street-fair/1', 'brd'), ('scratch/loose-ideas', 'page')]:
        go(d, '#/robin/' + link)
        at(d, '#/robin/' + (link if link != 'journal' else 'journal/' + d.evaluate("new Date().toLocaleDateString('en-CA')")))
        d.wait_for_timeout(300)
        assert shown(d) == screen, (link, shown(d))
        assert d.locator('#bdo').is_visible() == link.endswith('/1'), link
        # one step, as before: Back is home, Forward is where you were
        d.go_back()
        at(d, '#/robin')
        assert shown(d) == 'home', (link, shown(d))
        d.go_forward()
        d.wait_for_timeout(500)
        assert shown(d) == screen, ('forward', link, shown(d))
    # an atlas, and a folder with a board in it, from home
    names = d.evaluate("[...document.querySelectorAll('#home [data-b]')].map(e => e.innerText)")
    d.go_back()
    at(d, '#/robin')
    d.locator('#home').get_by_text('Open the café', exact=True).first.click()
    d.wait_for_timeout(800)
    link = unquote(d.evaluate('location.hash'))
    assert shown(d) == 'atl' and link == '#/robin/atlas/open-the-café', (link, shown(d), names)
    # a link to nothing stays where it was and says so; so does a link to somebody else's
    go(d, '#/robin/scratch/no-such-page')
    d.wait_for_selector('#toast.on >> text=It may have been deleted')
    at(d, link)
    go(d, '#/mia/scratch/loose-ideas')
    d.wait_for_selector('#toast.on >> text=only they can open it')
    at(d, link)

    # ---- a journal of one's own, kept on the device: reload, rename, two of a name, lock ----
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900})
    p = watch(context.new_page())
    p.goto(URL)
    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Ann Lee'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        p.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)
        typing(p, reply)
    p.wait_for_selector('.hnew')
    at(p, '#/ann-lee')

    def new(name, text):
        p.locator('#home [data-a="NX"]').click()
        p.wait_for_timeout(300)
        typing(p, name)
        p.wait_for_timeout(600)
        p.locator('#home .pgr', has_text=name).first.click()
        p.wait_for_function("() => document.getElementById('home').hidden")
        p.wait_for_timeout(300)
        p.keyboard.type(text)
        p.wait_for_timeout(300)

    words = lambda q=None: (q or p).evaluate("document.querySelector('#ta').value")
    new('test', 'the first one')
    at(p, '#/ann-lee/scratch/test')
    p.reload()
    p.wait_for_function("() => document.querySelector('#ta').value === 'the first one'")
    at(p, '#/ann-lee/scratch/test')
    assert shown(p) == 'page'
    p.go_back()
    at(p, '#/ann-lee')
    assert shown(p) == 'home'
    new('test', 'the second one')
    at(p, '#/ann-lee/scratch/test-2')

    # renamed: a new address, and the old one still leads there
    p.locator('#xtabs .xt.act').dblclick()
    p.wait_for_selector('#xtabs input')
    p.keyboard.press('Control+A')
    typing(p, 'Plan: für 2027?')
    at(p, '#/ann-lee/scratch/plan-für-2027')
    go(p, '#/ann-lee/scratch/test')
    p.wait_for_function("() => document.querySelector('#ta').value === 'the first one'")
    go(p, '#/ann-lee/scratch/test-2')
    p.wait_for_function("() => document.querySelector('#ta').value === 'the second one'")
    at(p, '#/ann-lee/scratch/plan-für-2027')

    # in a new tab: straight to the page, with home one step back, and nothing else on the way
    q = watch(context.new_page())
    q.add_init_script("""window.SEEN = []; const look = () => { const r = document.documentElement, e = document.getElementById('ed'), h = document.getElementById('home');
      if (e && !e.hidden && getComputedStyle(e).opacity !== '0') SEEN.push(h.hidden ? document.getElementById('ta').value : 'HOME'); requestAnimationFrame(look); }; look();""")
    q.goto(URL + '#/ann-lee/scratch/test')
    q.wait_for_function("() => document.querySelector('#ta').value === 'the first one'")
    q.wait_for_timeout(500)
    assert set(q.evaluate('SEEN')) == {'the first one'}, set(q.evaluate('SEEN'))
    q.go_back()
    at(q, '#/ann-lee')
    assert shown(q) == 'home'
    q.close()

    # locked: no name in the address bar; a link opened then waits for the password
    p.keyboard.press('Escape')
    p.wait_for_timeout(500)
    for _ in range(3):
        if p.evaluate("document.activeElement.id === 'ki'"):
            break
        p.keyboard.press('Escape')
        p.wait_for_timeout(300)
    typing(p, 'LOCK')
    p.wait_for_selector('#boot:not([hidden])')
    at(p, '')
    go(p, '#/ann-lee/scratch/test')
    p.keyboard.press('Shift')
    p.wait_for_timeout(500)
    typing(p, 'testing123')
    p.wait_for_function("() => document.querySelector('#ta').value === 'the first one'", timeout=20000)
    at(p, '#/ann-lee/scratch/test')
    assert shown(p) == 'page'
    p.go_back()
    at(p, '#/ann-lee')
    assert shown(p) == 'home'
    assert not errors, errors
    browser.close()
print('addresses: ok')
