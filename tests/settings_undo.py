"""Settings: Done, Undo changes, and clicks beside the window. Run like palette.py."""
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
    undo = p.locator('#setw .un')
    size = lambda: p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--fs').trim()")
    section = lambda name: p.click(f'#setw [data-s="{name}"]')
    before = size()

    p.click('#home .hset')
    assert undo.is_disabled()
    p.mouse.click(5, 450)
    assert p.is_visible('#setw')

    section('Fonts')
    p.click('#setw [data-id="SIZE+"]')
    p.wait_for_function("!document.querySelector('#setw .un').disabled")
    section('Auto-lock')
    p.click('#setw [data-id=AUTOLOCK15]')
    section('General')
    p.fill('#setw [data-id=NAME]', 'Someone')
    assert size() != before
    undo.click()
    p.wait_for_function("document.querySelector('#setw .un').disabled")
    assert size() == before
    assert p.input_value('#setw [data-id=NAME]') == 'Test'
    section('Auto-lock')
    assert p.get_attribute('#setw [data-id=AUTOLOCKOFF]', 'aria-pressed') == 'true'

    section('Fonts')
    p.click('#setw [data-id="SIZE+"]')
    p.click('#setw .dn')
    assert p.is_hidden('#setw')
    assert size() != before
    assert not errors, errors
    browser.close()
    print('settings undo: ok')
