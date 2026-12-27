"""Run with Python Playwright and Chromium against a local Fournal server."""
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900})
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
    def check(selector):
        r=p.locator(selector).first
        r.click(button="right")
        p.locator('#ctx .mi').first.hover()

        assert r.evaluate("e=>e.classList.contains('ctxTarget') && getComputedStyle(e).boxShadow!='none'")
        p.keyboard.press('Escape')
        assert not p.locator('.ctxTarget').count()
    def create(action,title):
        p.click('.hnew [data-a='+action+']')
        p.wait_for_timeout(150)
        p.keyboard.type(title)
        p.keyboard.press('Enter')
        p.wait_for_timeout(400)
    for name in ['Alpha','Bravo','Charlie']:create('NF',name)
    def reorder(selector,down,adjacent=False):
        rows=p.locator(selector)
        before=rows.all_inner_texts()
        a=rows.first.bounding_box()
        b=rows.nth(1 if adjacent else -1).bounding_box()
        if not down: a,b=b,a
        p.mouse.move(a['x']+50,a['y']+10)
        p.mouse.down()
        p.mouse.move(b['x']+50,b['y']+b['height']*(.45 if down else .55),steps=12)
        p.mouse.up()
        p.wait_for_timeout(500)
        if adjacent:
            assert rows.all_inner_texts()==before[1::-1]+before[2:]
            return
        assert rows.all_inner_texts()==(before[1:]+before[:1] if down else before[-1:]+before[:-1])
    home='#home [data-p=X] .hr[data-f^=F]'
    reorder(home,True,adjacent=True)
    reorder(home,False,adjacent=True)
    reorder(home,True)
    for title in ['First','Second']:
        p.click('.hnew [data-a=NX]')
        p.keyboard.type(title)
        p.keyboard.press('Enter')
        p.wait_for_timeout(350)
    check('#home [data-p=X] .hr[data-k]')
    p.locator('#home [data-p=X] .hr[data-k]').first.click()
    p.wait_for_selector('#inkSwitch')
    p.wait_for_timeout(800)
    if not p.is_visible('#xpin .xr.pg'):p.click('#xstrip .tree')
    check('#xpin .xr.pg:not(.xc)')
    assert not errors,errors
    side='#xpin .xr[data-f]'
    assert p.locator(side).first.inner_text().startswith('Bravo')
    reorder(side,True,adjacent=True)
    reorder(side,False,adjacent=True)
    reorder(side,False)
    p.click('#hmb')
    p.wait_for_selector(home)
    assert p.locator(home).first.inner_text().startswith('Alpha')
    reorder(home,True)
    p.reload()
    p.wait_for_selector(home)
    assert p.locator(home).first.inner_text().startswith('Bravo')
    assert not errors,errors
    browser.close()
