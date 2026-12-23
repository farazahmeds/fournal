"""Run with Python Playwright and Chromium against a local Fournal server."""
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(service_workers='block')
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
    def order():
        return p.locator('.hcol[data-p]').evaluate_all(
            "els => els.sort((a,b)=>a.style.order-b.style.order).map(el=>el.dataset.p).join('')")
    def toggle(name):
        p.click('.hcustom')
        p.locator('#ctx .ml').get_by_text(name, exact=True).click()
    def swap(a,b):
        p.locator(f'[data-p="{a}"] .hmove').drag_to(p.locator(f'[data-p="{b}"] .hmove'))
    assert order() == 'JX'
    swap('X','J')
    assert order() == 'XJ',order()
    p.locator('[data-p=J] .hmove').hover()
    p.click('[data-p=J] .hremove')
    assert order() == 'X'
    toggle('T0D0')
    toggle('Boards')
    assert order() == 'XTB',order()
    p.fill('#htn','Keep this draft')
    p.click('[data-p=T] .hremove')
    assert order() == 'XTB'
    swap('B','X')
    assert order() == 'BTX',order()
    assert p.input_value('#htn') == 'Keep this draft'
    p.fill('#htn','')
    toggle('Time capsule')
    toggle('Journal')
    assert order() == 'BTXCJ'
    p.locator('[data-p=J] .hmove').click()
    p.locator('#ctx').get_by_text('Swap with Scratch').click()
    assert order() == 'BTJCX'
    p.reload()
    p.wait_for_selector('.hcustom')
    assert order() == 'BTJCX',order()
    p.set_viewport_size({'width':390,'height':820})
    for c in 'BTJCX':
        p.click(f'[data-p="{c}"] .hremove')
    assert order() == ''
    toggle('Journal')
    toggle('Scratch')
    assert order() == 'JX'
    assert not errors,errors
    browser.close()
