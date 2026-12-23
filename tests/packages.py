"""Run with Python Playwright and Chromium against a local Fournal server."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root / 'packages/alarm-clock/fournal.json').read_text())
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
    p.click('.pkgLaunch')
    p.wait_for_selector('#pkgList article')
    p.keyboard.type("zzz")
    assert not p.locator('article').count()
    p.fill('#pkgSearch','clock')
    p.get_by_role('button',name='Install',exact=True).click()
    assert not p.locator('#packages input[type=time]').count()
    p.click('#pkgClose')
    p.click('.hside [data-a=X]')
    p.fill('#ta','Scratch test')
    p.locator('#ta').press('ArrowLeft')
    p.click('#pkgLauncher')
    p.locator('#pkgBody').get_by_role('button',name='Alarm Clock').click()
    assert not p.locator('#packages').is_visible()
    p.fill('#pkgRunner input[type=time]', '23:59')
    p.get_by_role('button',name='Set alarm').click()
    assert 'Next alarm' in p.inner_text('#pkgBody')
    p.evaluate("window.realNow = Date.now; Date.now = () => window.realNow() + 86400000")
    p.click('.pkgRing button')
    p.evaluate('Date.now = window.realNow')
    p.click('#pkgDone')
    assert p.input_value('#ta') == 'Scratch test'
    assert p.eval_on_selector('#ta','el => el.selectionStart') == 11
    p.locator('#mbar .mt').filter(has_text='Tools').first.click()
    p.locator('#mbar').get_by_text('Installed Plugins',exact=True).hover()
    p.locator('#mbar').get_by_text('Alarm Clock',exact=True).click()
    p.wait_for_selector('#pkgRunner input[type=time]')
    assert not p.locator('#packages').is_visible()
    p.click('#pkgDone')
    assert p.input_value('#ta') == 'Scratch test'
    p.keyboard.press('Escape')
    p.keyboard.type('HOME')
    p.keyboard.press('Enter')
    p.click('.pkgLaunch')
    p.select_option('#pkgFilter','Installed')
    p.get_by_role('button',name='Remove',exact=True).click()
    p.click('#pkgBuild summary')
    with p.expect_download() as dl: p.click('#pkgExport')
    assert dl.value.suggested_filename=='fournal.json'
    p.click('#pkgReview')
    p.locator('article').first.get_by_text('Install',exact=True).click()
    p.select_option('#pkgFilter','Installed')
    assert 'PERSONAL' in p.inner_text('#pkgList').upper()
    p.select_option('#pkgFilter','Community')
    assert 'No community' in p.inner_text('#pkgList')
    p.keyboard.press('Escape')
    p.wait_for_selector('#packages',state='hidden')
    p.set_viewport_size({'width':390,'height':800})
    p.click('.pkgLaunch')
    p.click('#pkgImport summary')
    p.fill('#pkgUrl','https://github.com/example/tools/tree/main/clock')
    data = dict(manifest, id='clock', source='Official')
    p.route('https://raw.githubusercontent.com/example/tools/main/clock/fournal.json',
            lambda route: route.fulfill(json=data))
    p.click('#pkgFetch')
    p.get_by_text('Invalid package.', exact=False).wait_for()
    del data['source']
    p.click('#pkgFetch')
    p.get_by_text('Review this personal package before installing.').wait_for()
    card = p.locator('article').first
    assert card.locator('b').text_content() == 'Personal'
    card.get_by_text('Install',exact=True).click()
    p.select_option('#pkgFilter','Installed')
    assert p.locator('article').count() == 2
    assert p.eval_on_selector('#packages','el => el.scrollWidth <= el.clientWidth')
    p.select_option('#pkgFilter','All')
    p.select_option('#pkgType','prompt')
    p.get_by_role('button',name='Install',exact=True).click()
    p.get_by_role('button',name='Open',exact=True).click()
    prompt = p.locator('#pkgRunner textarea')
    first = prompt.input_value()
    p.get_by_role('button',name='Another prompt').click()
    assert prompt.input_value() != first
    p.click('#pkgDone')
    p.select_option('#pkgType','template')
    p.get_by_role('button',name='Install',exact=True).click()
    p.get_by_role('button',name='Open',exact=True).click()
    assert '{{date}}' not in prompt.input_value()
    p.click('#pkgDone')
    p.click('#pkgSites summary')
    p.fill('#pkgSiteUrl','https://github.com/example/tools')
    remote = dict(manifest, id='study', name='Study', version='1.9.0')
    site = {'format':1,'packages':[remote,dict(manifest,version='9.0.0')]}
    p.route('https://raw.githubusercontent.com/example/tools/HEAD/fournal-site.json',
            lambda route: route.fulfill(json=site))
    p.click('#pkgFollow')
    study = p.locator('article').filter(has_text='Study')
    study.get_by_text('Install',exact=True).click()
    remote['version'] = '1.10.0'
    p.get_by_role('button',name='Check for updates',exact=True).click()
    study.locator('summary').wait_for()
    p.select_option('#pkgFilter','Updates')
    assert p.locator('article').count() == 1
    study.locator('summary').click()
    study.get_by_text('Apply update').click()
    assert not p.locator('article').count()
    site['packages'].append(remote)
    p.get_by_role('button',name='Check for updates',exact=True).click()
    p.get_by_text('Duplicate package IDs',exact=False).wait_for()
    site['packages'] = [remote] + [dict(manifest,id=f'tool-{i}', name=f'Tool {i}') for i in range(25)]
    p.get_by_role('button',name='Check for updates',exact=True).click()
    p.get_by_role('button',name='Next',exact=True).click()
    assert p.locator('article').count() == 12
    p.fill('#pkgSearch','tool-24')
    assert p.locator('article').count() == 1
    p.get_by_role('button',name='Unfollow',exact=True).click()
    assert '1.10.0' in study.inner_text()
    p.click('#pkgClose')
    p.set_viewport_size({'width':1440,'height':900})
    p.locator('#mbar .mt').filter(has_text='Tools').first.click()
    p.locator('#mbar').get_by_text('Installed Plugins',exact=True).hover()
    p.locator('#mbar').get_by_text('Study',exact=True).first.click(timeout=1500)
    p.wait_for_selector('#pkgRunner input[type=time]')
    assert p.inner_text('#pkgHeading') == 'Study'
    assert not p.locator('#packages').is_visible()
    p.click('#pkgBack')
    p.locator('#pkgBody').get_by_text('Package Manager',exact=True).click()
    p.click('#pkgBuild summary')
    p.fill('#pkgCode', 'unfinished draft')
    p.click('#pkgHelp')
    p.keyboard.press('ArrowLeft')
    assert p.input_value('#pkgCode') == 'unfinished draft'
    p.keyboard.press('ArrowRight')
    p.click('#pkgToEditor')
    assert p.input_value('#pkgCode') == 'unfinished draft'
    p.set_viewport_size({'width':360,'height':740})
    p.click('#pkgDocsTab')
    p.get_by_text('3. Working examples',exact=False).click()
    assert p.eval_on_selector('#packages','el => el.scrollWidth <= el.clientWidth')
    examples = p.locator('#pkgGuide pre[data-example]').all_text_contents()
    assert len(examples) == 3
    p.context.grant_permissions(['clipboard-read','clipboard-write'])
    p.get_by_text('Copy example',exact=True).first.click()
    p.get_by_text('Copied',exact=True).wait_for()
    assert p.evaluate('navigator.clipboard.readText()') == examples[0]
    p.click('#pkgBrowseTab')
    for example in examples:
        if not p.locator('#pkgCode').is_visible():
            p.click('#pkgBuild summary')
        p.fill('#pkgCode', example)
        p.click('#pkgReview')
        example_card = p.locator('article').filter(has_text=json.loads(example)['id'])
        example_card.get_by_text('Install',exact=True).click()
        example_card.get_by_text('Remove',exact=True).click()
    assert not errors, errors
    browser.close()
