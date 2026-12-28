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
    def palette(text=''):
        p.keyboard.press('Control+k')
        p.wait_for_selector('#palette[open]')
        p.fill('#paletteQuery',text)
    p.locator('#mbar .mt').first.click()
    p.locator('#mbar .ml').get_by_text('Command palette',exact=True).first.click()
    p.wait_for_selector('#palette[open]')
    p.keyboard.press('Escape')
    palette('>new board')
    p.keyboard.press('Enter')
    p.fill('#bnname','Mountain launch')
    p.click('[data-a=nmake]')
    p.wait_for_selector('#brd .blists')
    palette('>today')
    p.keyboard.press('Enter')
    p.wait_for_selector('#inkSwitch')
    original='Keep this private.\nVisit /museum\nBring lunch\nPrivate footer'
    p.fill('#ta',original)
    def select():
        p.focus('#ta')
        p.eval_on_selector('#ta',"""e=>e.setSelectionRange(e.value.indexOf('Visit'),e.value.indexOf('\\nPrivate'))""")
    def convert():
        select()
        p.keyboard.press('Control+Shift+p')
        p.fill('#paletteQuery','>convert selection')
        p.keyboard.press('Enter')
        p.wait_for_selector('#convert[open]')
    def submit():
        p.click('#convert button[type=submit]')
        p.wait_for_selector('#convert',state='hidden')
        assert p.input_value('#ta')==original
    def context():
        select()
        p.dispatch_event('#ta','contextmenu',dict(clientX=300,clientY=160))
    context()
    p.locator('#mbar .mt').get_by_text('Tools',exact=True).click()
    assert not p.is_visible('#sm')
    p.keyboard.press('Escape')
    p.evaluate("""() => {
        document.documentElement.style.setProperty('--font','system-ui')
        document.documentElement.style.setProperty('--fs','21px')
    }""")
    def check_font(selector):
        assert p.eval_on_selector(selector,'e=>[getComputedStyle(e).fontFamily,getComputedStyle(e).fontSize]')==['system-ui','21px']
    palette()
    check_font('#paletteQuery')
    p.keyboard.press('Escape')
    for label,kind in [('Boards','card'),('Scratch','scratch'),('TODO','task')]:
        context()
        p.locator('#sm').get_by_text('Send to',exact=True).hover()
        p.locator('#sm2').get_by_text(label,exact=True).click()
        assert p.input_value('#cvKind')==kind
        check_font('#cvBoard' if kind=='card' else '#cvText')
        p.keyboard.press('Escape')
        assert p.input_value('#ta')==original
    palette('>settings')
    p.keyboard.press('Enter')
    p.locator('#setw .snl').get_by_text('Shortcuts',exact=True).click()
    p.select_option('[data-id=shortcut-search]','Ctrl+Shift+K')
    assert p.input_value('[data-id=shortcut-link]')=='Ctrl+K'
    p.click('#setw .sxx')
    select()
    p.keyboard.press('Control+k')
    p.wait_for_selector('#lnp')
    p.keyboard.press('Escape')
    p.keyboard.press('Control+Shift+k')
    p.fill('#paletteQuery','>settings')
    p.keyboard.press('Enter')
    p.locator('#setw .snl').get_by_text('Shortcuts',exact=True).click()
    p.get_by_text('Reset defaults',exact=True).click()
    p.click('#setw .sxx')
    convert()
    assert p.input_value('#cvText')=='Visit /museum Bring lunch'
    submit()
    convert()
    p.select_option('#cvKind','card')
    p.wait_for_selector('#cvList option',state='attached')
    assert p.input_value('#cvText')=='Bring lunch'
    submit()
    convert()
    p.select_option('#cvKind','scratch')
    p.fill('#cvName','Weekend plans')
    submit()
    p.keyboard.press('End')
    palette('museum')
    p.wait_for_selector('#paletteList small:text("Task")')
    p.wait_for_selector('#paletteList small:text("Card")')
    p.locator('#paletteList [role=option]').filter(has=p.locator('small:text-is("Scratch")')).first.click()
    p.wait_for_function("document.querySelector('#ta').value==='Visit /museum\\nBring lunch'")
    # Convert from Scratch through Edit, with a selection longer than a task.
    p.fill('#ta','z'*350)
    p.keyboard.press('Control+a')
    p.locator('#mbar .mt').get_by_text('Edit',exact=True).click()
    p.locator('#mbar .ml').get_by_text('Convert selection',exact=True).click()
    p.wait_for_selector('#convert[open]')
    assert p.is_disabled('#convert button[type=submit]')
    p.set_viewport_size(dict(width=375,height=790))
    p.select_option('#cvKind','card')
    p.wait_for_selector('#cvList option',state='attached')
    assert p.eval_on_selector('#convert','e=>e.scrollWidth<=e.clientWidth')
    p.click('#convert button[type=button]')
    assert p.input_value('#ta')=='z'*350
    assert not errors,errors
    browser.close()
