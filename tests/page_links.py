"""Link to page: the Scratch tree comes first, with blank pages, the open page and folders. Run like demo.py."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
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

    def create(action, title):
        p.click('.hnew [data-a=' + action + ']')
        p.wait_for_timeout(150)
        p.keyboard.type(title)
        p.keyboard.press('Enter')
        p.wait_for_timeout(400)

    def rows():
        return p.locator('#lnp .li .nm').all_inner_texts()

    def hot():
        return p.locator('#lnp .li.hot .nm').inner_text()

    def link():
        p.keyboard.type('[[')
        p.wait_for_selector('#lnp:not([hidden])')
        p.wait_for_timeout(500)

    create('NF', 'Empty')
    create('NF', 'Work')
    for title in ['general', 'Island']:
        create('NX', title)

    # a blank page is open
    p.click('#home [data-p=X] .hr[data-k]:has-text("general")')
    p.wait_for_selector('#inkSwitch')
    p.wait_for_timeout(600)
    link()
    assert rows() == ['/Empty/', '/Work/', '/general', '/Island'], rows()
    assert p.locator('#lnp .li', has_text='general').locator('.ky').inner_text() == 'this page'
    assert hot() == '/Island'  # never a folder or the open page itself

    # an empty folder says so; a name typed after it makes a page there
    p.click('#lnp .li:has-text("/Work/")')
    assert p.input_value('#lnp input') == '/Work/'
    assert rows() == [] and 'Nothing in here yet' in p.inner_text('#lnp .ll')
    p.keyboard.type('notes')
    p.keyboard.press('Enter')
    p.wait_for_selector('#lnp', state='hidden')
    p.wait_for_timeout(600)

    # the blank page made in the folder is listed under it
    p.keyboard.type(' ')
    link()
    assert rows()[:3] == ['/Empty/', '/Work/', '/Work/notes'], rows()
    assert sorted(rows()[3:]) == ['/Island', '/general'], rows()
    assert hot() == '/Work/notes'
    p.keyboard.press('ArrowUp')
    p.keyboard.press('Enter')
    assert rows() == ['/Work/notes'] and hot() == '/Work/notes', rows()
    p.fill('#lnp input', 'isl')
    assert rows()[0] == '/Island' and hot() == '/Island', rows()
    p.keyboard.press('Enter')
    p.wait_for_selector('#lnp', state='hidden')
    p.wait_for_timeout(300)
    assert p.locator('.lnk', has_text='Island').count()
    assert not errors, errors
    browser.close()
