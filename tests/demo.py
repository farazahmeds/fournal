"""The demo (/?demo): it opens, has something of everything, and never touches the journal in this browser.
Run like palette.py. A new feature fails this until it has sample content: see the top of demo.js."""
import os
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3000/'
KEPT = '''async () => {
  const dbs = {};
  for (const { name } of await indexedDB.databases()) dbs[name] = await new Promise(done => {
    const open = indexedDB.open(name);
    open.onsuccess = async () => {
      const db = open.result, all = {};
      for (const store of db.objectStoreNames) all[store] = await new Promise(got => {
        const keys = db.transaction(store).objectStore(store).getAllKeys(); keys.onsuccess = () => got(keys.result.map(String)); });
      db.close(); done(all);
    };
  });
  /* fournal:time: counts the seconds this tab itself is open */
  return JSON.stringify([Object.entries(localStorage).filter(([k]) => !k.startsWith('fournal:time:')).sort(), dbs]);
}'''

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM', '/usr/bin/chromium'))
    context = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900})
    context.set_default_timeout(8000)
    errors, outside = [], []
    context.on('request', lambda r: outside.append(r.url) if not r.url.startswith((URL, 'data:', 'blob:')) else None)

    def watch(page):
        page.on('pageerror', lambda error: errors.append(str(error)))
        return page

    def prompt(page, text):
        page.wait_for_function("text => document.querySelector('#pl').textContent.trim() === text", arg=text)

    def answer(page, text, reply):
        prompt(page, text)
        page.keyboard.type(reply)
        page.keyboard.press('Enter')

    def opened(page):
        page.wait_for_selector('#home .pgr.now')

    def command(page, text):
        for _ in range(4):  # Esc leaves a board first, then opens the command line
            page.keyboard.press('Escape')
            page.wait_for_timeout(300)
            if page.evaluate("document.activeElement.id === 'ki'"):
                break
        page.keyboard.type(text)
        page.keyboard.press('Enter')

    # a journal of one's own first
    own = watch(context.new_page())
    own.goto(URL)
    for text, reply in [('EMAIL:', 'OFFLINE'), ('OFFLINE EMAIL:', 'test@example.com'), ('NAME:', 'Test'),
                        ('NEW PASSWORD:', 'testing123'), ('CONFIRM PASSWORD:', 'testing123')]:
        answer(own, text, reply)
    own.wait_for_selector('.hnew')
    own.wait_for_timeout(1500)
    before = own.evaluate(KEPT)

    # DEMO opens the demo in a tab of its own
    with context.expect_page() as tab:
        command(own, 'DEMO')
    demo = watch(tab.value)
    opened(demo)
    assert demo.evaluate('Demo.failed') == [], demo.evaluate('Demo.failed')

    # every feature in What's new has its part in the demo
    newest, covered = demo.evaluate('[Demo.news, Demo.UPTO]')
    assert newest == covered, (f'NEWS is at {newest}, the demo covers up to {covered}. '
                               'Give the new feature sample content in demo.js, then raise UPTO there.')

    home = demo.locator('#home')
    for text in ['A good start', 'Opening week', 'Street fair', 'Open the café', 'To-dos']:
        assert home.get_by_text(text, exact=True).count(), text
    command(demo, 'BOARD Street fair')
    demo.wait_for_selector('#brd >> text=Borrow twelve tables')
    command(demo, 'BOARD Open the café')
    demo.wait_for_selector('#atl >> text=Kitchen')
    command(demo, 'T0D0')
    demo.wait_for_selector('#tdo >> text=Ring the sign painter')

    # a year's goals: added at the bottom, struck through and kept when done, there again on return
    year = demo.evaluate('new Date().getFullYear()')
    command(demo, 'HOME')
    home.get_by_text(f'{year} Goals', exact=True).click()
    demo.wait_for_selector('#gol >> text=Six days in Lisbon with no laptop')
    demo.keyboard.type('Learn to whistle')
    demo.keyboard.press('Enter')
    goal = demo.locator('#gol .glist .trow').last
    goal.get_by_role('checkbox').click()
    demo.wait_for_timeout(900)
    command(demo, 'HOME')
    home.get_by_text(f'{year} Goals', exact=True).click()
    demo.wait_for_timeout(500)
    assert goal.locator('.tt').inner_text().strip() == 'Learn to whistle' and 'done' in goal.get_attribute('class')
    # its categories, a goal half done, subgoals, and the world tour
    demo.wait_for_selector('#gol .wmk.been')
    assert 'km away' in demo.locator('#gol .wft').inner_text() and demo.locator('#gol .gfl small').count() >= 4
    demo.locator('#gol .gcat', has_text='café').click()
    demo.wait_for_timeout(200)
    assert demo.locator('#gol .grow').count() == 2 and demo.locator('#gol .srow').count() == 4
    demo.locator('#gol .gcat', has_text='All goals').click()
    demo.wait_for_timeout(200)
    assert demo.locator('#gol .gpc.set').all_inner_texts() == ['2/4', '60%']

    # changes are gone when it is opened again, and it locks and opens like any journal
    command(demo, 'HOME')
    home.get_by_text('Loose ideas', exact=True).click()
    demo.wait_for_function("document.querySelector('#ta').value.includes('Doughlores')")
    demo.keyboard.type('CHANGED')
    demo.wait_for_timeout(1500)
    command(demo, 'LOCK')
    demo.wait_for_timeout(500)
    demo.keyboard.press('Space')  # the screen saver takes the first key
    prompt(demo, 'PASSWORD:')
    demo.wait_for_timeout(300)
    answer(demo, 'PASSWORD:', 'password')
    opened(demo)
    demo.reload()
    opened(demo)
    home.get_by_text('Loose ideas', exact=True).click()
    demo.wait_for_function("document.querySelector('#ta').value.includes('Doughlores')")
    assert 'CHANGED' not in demo.input_value('#ta')

    # one's own journal is as it was
    assert own.evaluate(KEPT) == before
    demo.close()
    own.reload()
    opened(own)
    assert own.get_by_text('Street fair', exact=True).count() == 0

    # DEMO at the first screen, for someone with no journal here
    visitor = browser.new_context(service_workers='block')
    page = watch(visitor.new_page())
    page.goto(URL)
    answer(page, 'EMAIL:', 'demo')
    opened(page)
    assert page.url.split('#')[0] == URL + '?demo'

    assert not errors, errors
    assert not outside, outside
    browser.close()
    print('demo: ok')
