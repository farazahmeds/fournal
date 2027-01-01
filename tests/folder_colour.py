"""A scratch folder's own colour: picked on home, beside a page and on the folder's page, in every look. Uses the demo's folders. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

SHOTS = os.environ.get('SHOTS')
CONTRAST = """s => { const c = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  const rgb = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const lum = v => { const [r, g, b] = v.map(x => (x /= 255) <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const e = document.querySelector(s), a = lum(rgb(getComputedStyle(e).color)), b = lum(rgb(getComputedStyle(document.body).backgroundColor));
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    errors = []

    def start(**more):
        page = browser.new_context(service_workers='block', color_scheme='dark', **more).new_page()
        page.set_default_timeout(8000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto('http://127.0.0.1:3000/?demo')
        page.wait_for_selector('#home [data-f=Fcafe]')
        page.wait_for_timeout(1500)
        return page

    def shot(page, name):
        if SHOTS:
            page.screenshot(path=f'{SHOTS}/{name}.png')

    def pick(page, text):
        page.locator('#ctx .mi', has_text=text).filter(has=page.locator(f'.ml:text-is("{text}")')).first.click()

    p = start(viewport={'width': 1440, 'height': 900}, device_scale_factor=2)
    fill = lambda s: p.evaluate("s => getComputedStyle(document.querySelector(s + ' .fcol svg')).fill", s)
    CODE = '#home [data-f=Fcode]'

    # the demo's folders: icon only, icon and name, none
    assert fill('#home [data-f=Fcafe]') == 'rgb(58, 169, 163)' and p.locator('#home [data-f=Fcafe] .fcn').count() == 1
    assert fill('#home [data-f=Ftrips]') == 'rgb(217, 128, 58)' and p.locator('#home [data-f=Ftrips] .fcn').count() == 0
    assert p.locator(CODE + ' .fcol').count() == 0

    # right-click > Colour: a swatch takes at once, the window stays; then the name too
    p.locator(CODE).click(button='right')
    pick(p, 'Colour')
    assert p.locator('#bpp [data-fcn]').is_disabled()
    p.locator('#bpp [title=Red]').click()
    assert fill(CODE) == 'rgb(208, 80, 74)' and p.is_visible('#bpp') and not p.locator(CODE + ' .fcn').count()
    p.locator('#bpp [data-fcn]').check()
    assert p.locator(CODE + ' .fcn').inner_text() == 'Code'
    shot(p, 'picker')

    # any colour of one's own, kept when the window closes at once
    p.locator('#bpp [data-anyc]').fill('#12ab34')
    p.keyboard.press('Escape')
    assert not p.is_visible('#bpp') and p.is_visible('#home')
    assert fill(CODE) == 'rgb(18, 171, 52)'
    p.wait_for_timeout(1500)
    assert fill(CODE) == 'rgb(18, 171, 52)'

    # every colour offered is readable as a name, in every look; the icon is the colour picked
    for look in ['DARK', 'LIGHT', 'OFFWHITE']:
        if look != 'DARK':
            p.evaluate("l => { localStorage.setItem('fournal:daylook', l); if (document.documentElement.classList.contains('light')) document.querySelector('#lmb').click(); document.querySelector('#lmb').click(); }", look)
        assert p.evaluate("document.documentElement.classList.contains('offwhite')") == (look == 'OFFWHITE')
        p.locator(CODE).click(button='right')
        pick(p, 'Colour')
        for i in range(20):
            b = p.locator('#bpp .bsws [data-col]').nth(i)
            b.click()
            ratio = p.evaluate(CONTRAST, CODE + ' .fcn')
            assert ratio >= 4.5, (look, b.get_attribute('title'), ratio)
            h = b.get_attribute('data-col')
            assert fill(CODE) == 'rgb(%d, %d, %d)' % tuple(int(h[j:j + 2], 16) for j in (1, 3, 5)), (look, h)
        for c in ['#ffff66', '#ffffff', '#000000', '#00ff00', '#0000aa']:  # and whatever one picks oneself
            p.locator('#bpp [data-anyc]').fill(c)
            assert p.evaluate(CONTRAST, CODE + ' .fcn') >= 4.5, (look, c)
        p.locator('#bpp [title=Red]').click()
        p.keyboard.press('Escape')
        shot(p, 'home-' + look.lower())
    p.locator('#lmb').click()

    # the folder's own page, from its menu
    p.locator('#home [data-f=Ftrips]').click(button='right')
    pick(p, 'Open')
    p.wait_for_selector('#fld .fnm')
    assert fill('#fld .fic') == 'rgb(217, 128, 58)'
    p.locator('#fld .fdt').click()
    p.wait_for_timeout(300)
    pick(p, 'Colour')
    p.locator('#bpp [title=Pink]').click()
    p.locator('#bpp [data-fcn]').check()
    assert fill('#fld .fic') == 'rgb(200, 106, 159)' and p.locator('#fld .fnm .fcn').inner_text() == 'Trips'
    shot(p, 'folder')
    p.keyboard.press('Escape')
    assert p.is_visible('#fld')
    p.keyboard.press('Escape')

    # the list beside a page, and taking the colour off there
    p.wait_for_selector('#home [data-f=Ftrips] .fcn')
    p.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
    p.wait_for_timeout(800)
    TRIPS = '#xside [data-f=trips]'
    if not p.locator(TRIPS).count():
        p.locator('#xstrip [data-p=tree]').click()
    assert fill(TRIPS) == 'rgb(200, 106, 159)'
    p.locator(TRIPS).click(button='right')
    pick(p, 'Colour')
    shot(p, 'panel')
    p.locator('#bpp').get_by_text('No colour').click()
    assert not p.locator(TRIPS + ' .fcol').count() and not p.locator(TRIPS + ' .fcn').count()
    p.keyboard.press('Escape')
    assert not p.is_visible('#bpp')

    # DIR
    p.locator('#ta').focus()
    p.keyboard.press('Escape')
    p.wait_for_timeout(400)
    p.keyboard.type('DIR')
    p.keyboard.press('Enter')
    p.wait_for_selector('#out .tree .fcol')
    assert p.locator('#out .fcn').first.inner_text() == 'Low Tide Café'
    p.locator('#out .tr', has_text='Reading').click(button='right')
    pick(p, 'Colour')
    p.locator('#bpp [title=Yellow]').click()
    assert p.evaluate("getComputedStyle([...document.querySelectorAll('#out .tr')].find(x => x.textContent.includes('Reading')).querySelector('.fcol svg')).fill") == 'rgb(201, 162, 39)'
    assert all(b['height'] < 40 for b in (x.bounding_box() for x in p.locator('#out .tr svg').all()))
    shot(p, 'dir')

    # a phone: hold, then Colour; the window is on the screen
    q = start(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, device_scale_factor=3)
    q.locator(CODE).scroll_into_view_if_needed()
    b = q.locator(CODE).bounding_box()
    cdp = q.context.new_cdp_session(q)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': b['x'] + 80, 'y': b['y'] + b['height'] / 2}]})
    q.wait_for_timeout(800)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    q.wait_for_selector('#ctx .mi')
    q.wait_for_timeout(300)
    q.locator('#ctx .ml:text-is("Colour")').tap()
    q.locator('#bpp [title=Plum]').tap()
    w = q.locator('#bpp').bounding_box()
    assert w['x'] >= 0 and w['x'] + w['width'] <= 390 and w['y'] >= 0 and w['y'] + w['height'] <= 844
    assert q.locator(CODE + ' .fcol').count() == 1
    shot(q, 'phone')

    assert not errors, errors
    browser.close()
    print('folder colour: ok')
