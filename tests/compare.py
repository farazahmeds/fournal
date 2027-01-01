"""Comparing pages side by side: picking them, what belongs together, the report.
Run like demo.py (served on port 3000, CHROMIUM=path): it works in the demo's pages. SHOTS=folder keeps pictures."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900}, device_scale_factor=2 if SHOTS else 1)
    p.set_default_timeout(6000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000/?demo')
    p.wait_for_selector('#home .pgr.now')
    text = lambda: p.evaluate("document.querySelector('#ta').value.replace(/[\\u{E0020}-\\u{E007F}\\u{F0100}]/gu, '')")

    def shot(name):
        if SHOTS:
            p.evaluate("document.querySelector('#toast') && document.querySelector('#toast').classList.remove('on')")
            p.mouse.move(5, 895)
            p.wait_for_timeout(500)
            p.screenshot(path=f'{SHOTS}/{name}.png')

    def home():
        p.click('#cmp [data-a=home]' if p.locator('#cmp').is_visible() else '#hmb')
        p.wait_for_selector('#home .pgr.now')

    def row(name):
        return p.locator('#home .hr[data-k]').filter(has=p.get_by_text(name, exact=True)).first

    def compare(*names):
        """on home, as a person does it"""
        for name in names:
            row(name).click(modifiers=['ControlOrMeta'])
        row(names[-1]).click(button='right')
        if names[0] == 'Lease, first draft' and len(names) == 3:
            shot('menu')
        p.locator('#ctx').get_by_text(f'Compare {len(names)} pages', exact=True).click()
        p.wait_for_selector('#cmp .kr')

    heads = lambda: p.locator('#cmp .knm b').all_inner_texts()
    sums = lambda: [x for x in p.locator('#cmp .ks').all_inner_texts()]
    marks = lambda kind: p.locator(f'#cmp .krs mark.{kind}').all_inner_texts()

    # two drafts: the one picked first is the base, whatever the order on home is
    compare('Lease, first draft', 'Lease, second draft')
    assert heads() == ['Lease, first draft', 'Lease, second draft'], heads()
    assert 'five' in marks('o') and 'three' in marks('n') and '840' in marks('o') and '800' in marks('n'), (marks('o'), marks('n'))
    assert p.locator('#cmp .kr', has_text='Harbour fee').locator('.kc').count() == 2
    assert '1 added' in sums()[1] and '%' in sums()[1], sums()
    assert '#/robin/compare/lease-first-draft/lease-second-draft' in p.url, p.url
    # next and previous
    n = int(p.locator('#cmp .kat').inner_text().split()[0])
    p.keyboard.press('n')
    assert p.locator('#cmp .kat').inner_text() == f'1 of {n}'
    p.keyboard.press('p')
    assert p.locator('#cmp .kat').inner_text() == f'{n} of {n}'
    p.click('#cmp [data-a=only]')
    assert p.locator('#cmp .kf').count() and not p.locator('#cmp .krs', has_text='three keys').count()
    p.click('#cmp [data-a=only]')
    p.keyboard.press('Escape')
    p.wait_for_selector('#home .pgr.now')

    # three, from the menu; what moved is said to have moved
    compare('Lease, first draft', 'Lease, second draft', 'Lease, as signed')
    assert len(heads()) == 3 and '1 moved' in sums()[2], sums()
    tables = p.locator('#cmp .kr', has_text='Four tables may').first.inner_text()
    assert 'Two tables may' in tables, tables  # beside each other, though the base has no such line
    shot('three')
    # every row is level: the cells of one row start at the same height
    assert p.evaluate("[...document.querySelectorAll('#cmp .kr')].every(r => new Set([...r.children].map(c => c.getBoundingClientRect().top)).size === 1)")
    # and stand one under another, never over each other
    assert p.evaluate("[...document.querySelectorAll('#cmp .kr')].every((r, i, L) => !i || r.getBoundingClientRect().top >= L[i-1].getBoundingClientRect().bottom - 1)")
    # another base, then one taken out
    p.locator('#cmp [data-base="2"]').click()
    assert p.locator('#cmp .kco.base b').inner_text() == 'Lease, as signed'
    assert '780' in marks('o')
    p.locator('#cmp [data-out="0"]').click()
    assert heads() == ['Lease, second draft', 'Lease, as signed']
    # the report: a page of its own, beside the others, and the drafts are as they were
    p.click('#cmp [data-a=save]')
    p.wait_for_selector('#cmp [data-a=save] >> text=Open report')
    p.click('#cmp [data-a=save]')
    p.wait_for_function("document.querySelector('#ta').value.includes('In short')")
    t = text()
    assert 'Base: Lease, as signed' in t and 'Compared with: Lease, second draft' in t and '% of the words are the same' in t and '1. ' in t and 'undefined' not in t, t
    shot('report')
    home()
    assert p.locator('#home .hr[data-k]', has_text='compared').count() == 1

    # Tools > Compare documents asks which, with the open page picked already
    row('Lemon tart').click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    before = text()
    p.locator('#mbar').get_by_text('Tools', exact=True).click()
    p.locator('#mbar .mi').get_by_text('Compare documents', exact=True).click()
    p.wait_for_selector('#cmp.pick input')
    assert p.locator('#cmp .kch button').all_inner_texts()[0].startswith('Lemon tart') and p.locator('#cmp .kfo .go').is_disabled()
    p.keyboard.type('oven man')
    shot('pick')
    p.keyboard.press('Enter')
    p.keyboard.press('ControlOrMeta+Enter')
    p.wait_for_selector('#cmp .kr')
    assert heads() == ['Lemon tart', 'Oven manual']
    # one more, and back out of it
    p.click('#cmp [data-a=add]')
    p.keyboard.press('Escape')
    assert heads() == ['Lemon tart', 'Oven manual']
    p.locator('#cmp [data-open]').first.click()
    p.wait_for_function("!document.documentElement.classList.contains('homeon')")
    assert text() == before  # nothing was changed
    home()

    # the same words
    row('Loose ideas').click(button='right')
    p.locator('#ctx').get_by_text('Duplicate', exact=True).click()
    row('Loose ideas copy').wait_for()
    compare('Loose ideas', 'Loose ideas copy')
    assert p.locator('#cmp .ksame').is_visible() and not p.locator('#cmp .krs mark').count() and not p.locator('#cmp [data-d]').count()
    home()

    # code keeps its spaces; five are too many
    for name in ('prices.py', 'rota.py', 'Lemon tart', 'Handbook', 'Menu ideas'):
        row(name).click(modifiers=['ControlOrMeta'])
    row('Handbook').click(button='right')
    assert p.locator('#ctx .mi.dis', has_text='Compare (up to 4 pages)').count() == 1
    p.keyboard.press('Escape')
    p.keyboard.press('Escape')
    compare('prices.py', 'rota.py')
    assert p.locator('#cmp .kc.k-code').count()
    shot('code')

    # a phone: under each other, the same words once
    home()
    compare('Lease, first draft', 'Lease, second draft', 'Lease, as signed')
    p.set_viewport_size({'width': 390, 'height': 844})
    p.wait_for_timeout(300)
    assert p.evaluate("document.querySelector('#cmp .kbd').scrollWidth <= document.querySelector('#cmp .kbd').clientWidth")
    assert p.evaluate("[...document.querySelectorAll('#cmp .kr.k-eq')].every(r => [...r.children].filter(c => c.offsetParent).length === 1)")
    shot('phone')
    assert not errors, errors
    browser.close()
