"""The Opened tab beside a page: opened files have a tab of their own, Scratch lists only scratch pages. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900}, device_scale_factor=2)
    p.set_default_timeout(8000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    shot = lambda name: os.environ.get('SHOT') and p.screenshot(path=os.environ['SHOT'] + '-' + name + '.png')
    row = lambda name: p.locator('#xpin .xr', has=p.get_by_text(name, exact=True)).first
    names = lambda: p.locator('#xpin .xr .nm').all_inner_texts()
    shown = lambda: p.evaluate("document.querySelector('#xstrip .on')?.dataset.p || ''")
    title = lambda: p.locator('#xpin .xpt').inner_text()
    tab = lambda name: p.locator('#xtabs .xt', has_text=name).click()

    def ctx(at, name):
        at.click(button='right')
        p.locator('#ctx .mi', has_text=name).first.click()
        p.wait_for_timeout(400)

    p.goto('http://127.0.0.1:3000/?demo')
    p.wait_for_selector('#home .pgr.now')
    p.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
    p.wait_for_selector('#xstrip .tree')
    p.wait_for_timeout(800)
    if not shown():
        p.click('#xstrip .tree')
    p.wait_for_timeout(800)

    # Scratch has no Opened in it; Opened has the files, at once, with no folder around them
    assert shown() == 'tree' and 'Opened' not in names() and 'Lease notes' not in names(), names()
    shot('scratch')
    p.click('#xstrip .open')
    files = names()
    assert shown() == 'open' and title() == 'Opened' and 'Lease notes' in files and len(files) == 8, files
    assert 'Loose ideas' not in files

    # the tab follows the page; the other one can be looked at, and the star tab is left alone
    row('Lease notes').click()
    p.wait_for_selector('#xpin .xc')
    p.wait_for_timeout(500)
    shot('opened')
    assert shown() == 'open' and row('Lease notes').evaluate("e => e.classList.contains('xc')")
    p.click('#xstrip .tree')
    p.wait_for_timeout(600)
    assert shown() == 'tree'
    tab('Loose ideas')
    p.wait_for_timeout(500)
    assert shown() == 'tree'
    tab('Lease notes')
    p.wait_for_timeout(500)
    assert shown() == 'open'
    tab('Loose ideas')
    p.wait_for_timeout(500)
    assert shown() == 'tree'
    p.click('#xstrip .star')
    tab('Lease notes')
    p.wait_for_timeout(500)
    assert shown() == 'star'
    p.click('#xstrip .tree')
    p.wait_for_timeout(600)
    assert shown() == 'tree'
    p.click('#xstrip .tree')
    tab('Loose ideas')
    p.wait_for_timeout(300)
    assert shown() == ''                                     # folded away stays so
    p.click('#xstrip .open')

    # dragging: onto the other tab moves the page there; within Opened it stays in Opened
    def drag(a, b):
        a, b = a.bounding_box(), b.bounding_box()
        p.mouse.move(a['x'] + 60, a['y'] + a['height'] / 2)
        p.mouse.down()
        p.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] * .7, steps=10)
        lit = p.locator('#xstrip .dropin').count()
        p.mouse.up()
        p.wait_for_timeout(500)
        return lit
    first, last = row(files[0]), row(files[-1])
    assert not drag(first, last) and len(names()) == 8
    assert drag(row('Shop list'), p.locator('#xstrip .tree')) == 1
    assert 'Shop list' not in names()
    p.click('#xstrip .tree')
    assert 'Shop list' in names()
    assert drag(row('Shop list'), p.locator('#xstrip .open')) == 1
    assert 'Shop list' not in names() and shown() == 'tree'
    p.click('#xstrip .open')
    assert 'Shop list' in names()

    # renamed from the tab's menu, in the heading; a folder inside; a page inside that one
    ctx(p.locator('#xstrip .open'), 'Rename')
    p.keyboard.type('From my computer')
    p.keyboard.press('Enter')
    p.wait_for_timeout(500)
    assert title() == 'From my computer' and p.locator('#xstrip .open').inner_text().strip() == 'From my computer'
    ctx(p.locator('#xstrip .open'), 'New subfolder')
    p.keyboard.type('Papers')
    p.keyboard.press('Enter')
    p.wait_for_timeout(500)
    assert shown() == 'open' and 'Papers' in names()
    drag(row('Lease notes'), row('Papers'))
    tab('Lease notes')
    p.wait_for_timeout(500)
    assert shown() == 'open' and p.locator('#xpin .xk .xc').is_visible()

    # a file opened now shows in its tab
    tab('Loose ideas')
    p.wait_for_timeout(400)
    p.click('#xstrip .open')
    with p.expect_file_chooser() as chooser:
        p.click('#xpin [data-x=file]')
    chooser.value.set_files({'name': 'fresh.py', 'mimeType': 'text/plain', 'buffer': b'print(1)\n'})
    p.wait_for_selector('#xpin .xc:has-text("fresh.py")')
    assert shown() == 'open'

    # inside another folder it is an ordinary folder of Scratch again, with no tab
    ctx(p.locator('#xstrip .open'), 'Colour')
    assert p.locator('#xstrip .open').is_visible()
    shot('colour')
    p.keyboard.press('Escape')
    p.click('#hmb')
    p.locator('.hopn [data-f=Fopened]').click(button='right')
    p.locator('#ctx .mi', has_text='Move to folder').click()
    p.wait_for_timeout(300)
    p.locator('#ctx').get_by_text('Trips', exact=True).click()
    p.wait_for_timeout(600)
    p.locator('#home .hr', has_text='Loose ideas').first.click()
    p.wait_for_timeout(600)
    tab('fresh.py')
    p.wait_for_timeout(600)
    assert shown() == 'tree' and not p.is_visible('#xstrip .open')
    assert 'From my computer' in names() and row('fresh.py').is_visible()

    # a phone: the panel lies over the page, and goes when a file is opened
    p.goto('http://127.0.0.1:3000/?demo&again')
    p.wait_for_selector('#home .pgr.now')
    p.wait_for_timeout(800)
    p.set_viewport_size({'width': 390, 'height': 800})
    p.locator('#home').get_by_text('Loose ideas', exact=True).first.click()
    p.wait_for_selector('#xstrip .tree')
    p.wait_for_timeout(800)
    if shown() != 'open':
        p.click('#xstrip .open')
    p.wait_for_timeout(600)
    shot('phone')
    row('Lease notes').click()
    p.wait_for_timeout(800)
    assert shown() == ''
    assert not errors, errors
    browser.close()
    print('ok')
