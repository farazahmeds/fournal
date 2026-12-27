"""Browser checks for personal page ink. Serve Fournal at 127.0.0.1:3000."""
import json
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium')
    p = browser.new_page(service_workers='block', viewport={'width': 1440, 'height': 900})
    p.set_default_timeout(15000)
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto('http://127.0.0.1:3000')

    def answer(label, value, selector='#pl'):
        p.wait_for_function("([s,t]) => document.querySelector(s).textContent.trim()===t", arg=[selector, label])
        p.keyboard.type(value)
        p.keyboard.press('Enter')

    def command(text):
        p.keyboard.press('Escape')
        p.wait_for_function("document.activeElement.id==='ki'")
        p.keyboard.type(text)
        p.keyboard.press('Enter')
        p.wait_for_selector('#inkSwitch')
        p.wait_for_timeout(500)
        p.focus("#ta")

    def stroke(x, y):
        p.mouse.move(x, y)
        p.mouse.down()
        p.mouse.move(x+320, y+50, steps=12)
        p.mouse.up()

    def check(n):
        p.wait_for_function("n=>document.querySelectorAll('#inkPaths path').length===n", arg=n)

    def upload(file, locked=False):
        with p.expect_file_chooser() as fc:
            p.keyboard.type('/upload')
            p.keyboard.press('Enter')
        fc.value.set_files({'name': 'ink.fpage', 'mimeType': 'application/json', 'buffer': file})
        if locked:
            answer('FILE PASSWORD>', 'ink-test-password', '#cpr')
        check(1)

    for label, value in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'),
                         ('NAME:', 'Test'), ('NEW PASSWORD:', 'testing123'),
                         ('CONFIRM PASSWORD:', 'testing123')]:
        answer(label, value)
    p.wait_for_selector('.hnew')
    p.keyboard.press('1')
    p.wait_for_selector('#inkSwitch')
    p.keyboard.type('Hello Journal')
    p.mouse.move(0, 0)
    p.keyboard.down('ShiftLeft')
    stroke(12, 330)
    p.keyboard.up('ShiftLeft')
    check(1)
    assert not p.is_visible('#inkTools')
    command('SCRATCH')
    check(0)
    p.keyboard.press('ShiftLeft')
    p.keyboard.press('ShiftLeft')
    p.click('#inkPens button[title=Orange]')
    stroke(180, 210)
    check(1)
    p.click('#inkTools [data-act=undo]')
    check(0)
    p.click('#inkTools [data-act=redo]')
    check(1)
    p.keyboard.press('Escape')
    assert not p.input_value('#ta')
    with p.expect_download() as locked:
        p.keyboard.type('/export locked')
        p.keyboard.press('Enter')
        answer('FILE PASSWORD>', 'ink-test-password', '#cpr')
        answer('AGAIN>', 'ink-test-password', '#cpr')
    data = locked.value.path().read_bytes()
    assert 'enc' in json.loads(data) and b'orange' not in data
    p.keyboard.press('Escape')
    p.wait_for_selector('#inkSwitch')
    command('SCRATCH')
    check(0)
    upload(data, True)
    assert p.get_attribute('#inkPaths path','stroke') == 'var(--orange)'
    command('TODAY')
    check(1)
    assert p.get_attribute('#inkPaths path','stroke') == 'var(--fg)'
    p.reload()
    p.wait_for_timeout(800)
    if p.is_visible('#boot'):
        answer('PASSWORD:', 'testing123')
    p.wait_for_selector('.hnew:visible,#inkSwitch:visible')
    if p.is_visible('.hnew'):
        p.keyboard.press('1')
    p.wait_for_selector('#inkSwitch')
    check(1)
    assert p.input_value('#ta').endswith('Hello Journal')
    p.keyboard.press('Enter')
    with p.expect_download() as plain:
        p.keyboard.type('/export fpage')
        p.keyboard.press('Enter')
    data = plain.value.path().read_bytes()
    doc = json.loads(data)
    assert len(doc['ink']['paths']) == 1 and doc['text'].rstrip().endswith('Hello Journal')
    command('SCRATCH')
    check(0)
    upload(data)
    assert 'Hello Journal' in p.input_value('#ta')
    assert not errors, errors
    browser.close()
print('drawing tests passed')
