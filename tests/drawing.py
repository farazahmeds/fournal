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
    p.click('#inkSwitch')
    for style in ['lined','wide','dots','blank','grid']:
        p.select_option('#paperStyle',style)
        assert p.get_attribute('#mir','data-paper') == (None if style=='blank' else style)
    p.click('#inkSwitch')
    p.focus('#ta')
    p.mouse.move(0, 0)
    p.keyboard.down('ShiftLeft')
    # A previous stroke schedules autosave 1.2s later. Keep the next
    # stroke down across that deadline and check both arms of a K survive.
    p.mouse.move(110, 320)
    p.mouse.down()
    p.mouse.move(110, 440)
    p.mouse.up()
    p.mouse.move(180, 320)
    p.mouse.down()
    p.mouse.move(110, 380)
    p.wait_for_timeout(1500)
    p.mouse.move(180, 440)
    p.mouse.up()
    check(2)
    assert p.locator('#inkPaths path').last.evaluate('p=>p.getBBox().height') == 120
    p.keyboard.up('ShiftLeft')
    p.click('#inkSwitch')
    p.click('#inkTools [data-act=undo]')
    check(1)
    p.click('#inkTools [data-act=undo]')
    check(0)
    p.click('#inkSwitch')
    p.keyboard.down('ShiftLeft')
    stroke(12, 330)
    p.keyboard.up('ShiftLeft')
    check(1)
    assert not p.is_visible('#inkTools')
    # Ctrl+Z takes back the latest step, writing or drawing, and Ctrl+Y brings them back in order.
    def state(text, n):
        check(n)
        p.wait_for_function("t=>document.querySelector('#ta').value.endsWith(t)", arg=text)
        p.wait_for_timeout(50)
    p.keyboard.type(' one')
    p.keyboard.down('ShiftLeft')
    stroke(12, 430)
    p.keyboard.up('ShiftLeft')
    p.keyboard.type(' two')
    state('Journal one two', 2)
    for key, text, n in [('z', 'Journal one', 2), ('z', 'Journal one', 1), ('z', 'Journal', 1),
                         ('y', 'Journal one', 1), ('y', 'Journal one', 2), ('y', 'Journal one two', 2),
                         ('z', 'Journal one', 2), ('z', 'Journal one', 1)]:
        p.keyboard.press('Control+' + key)
        state(text, n)
    # New writing leaves nothing to redo.
    p.keyboard.type('!')
    p.keyboard.press('Control+y')
    state('Journal one!', 1)
    # Shift is still down from drawing.
    p.keyboard.down('ShiftLeft')
    stroke(12, 430)
    check(2)
    p.keyboard.press('Control+Z')
    p.keyboard.up('ShiftLeft')
    state('Journal one!', 1)
    # The history of a drawing is still there after a visit to another page.
    p.keyboard.down('ShiftLeft')
    stroke(12, 430)
    p.keyboard.up('ShiftLeft')
    check(2)
    command('SCRATCH')
    check(0)
    command('TODAY')
    check(2)
    for text, n in [('Journal one!', 1), ('Journal one', 1), ('Journal', 1)]:
        p.keyboard.press('Control+z')
        state(text, n)
    command('SCRATCH')
    check(0)
    p.keyboard.press('ShiftLeft')
    p.keyboard.press('ShiftLeft')
    assert not p.get_attribute('#mir','data-paper')
    p.select_option('#paperStyle','lined')
    for content in ['┌───┐', '```python\nprint(1)\n```']:
        p.fill('#ta',content)
        p.wait_for_selector('#mir:not([data-paper])')
        p.fill('#ta','')
        p.wait_for_selector('#mir[data-paper=lined]')
    p.click('#inkPens button[title=Orange]')
    # Android can deliver palm contact before the pen, then batch a curve into one move.
    p.evaluate("""() => {
      const s=document.querySelector('#inkSurface'), svg=s.querySelector('svg');
      const {left,top}=svg.getBoundingClientRect();
      const point=(x,y)=>({clientX:left+x,clientY:top+y});
      function send(type,id,x,y,batch=[]){
        const e=new PointerEvent(type,{pointerType:id===1?'pen':'touch',pointerId:id,...point(x,y)});
        e.getCoalescedEvents=()=>batch;
        s.dispatchEvent(e);
      }
      // Synthetic events have no native capture target.
      s.setPointerCapture=()=>{};
      try {
        send('pointerdown',2,90,90);
        send('pointerdown',1,10,10);
        send('pointercancel',2,0,0);
        send('pointermove',1,40,10,[point(20,30),point(30,30),point(40,10)]);
        send('pointerup',1,50,20);
      } finally { delete s.setPointerCapture; }
    }""")
    assert p.get_attribute('#inkPaths path','d') == 'M10 10l.01 0 L20 30 L30 30 L40 10 L50 20'
    p.click('#inkTools [data-act=undo]')
    check(0)
    stroke(180, 210)
    check(1)
    p.click('#inkTools [data-act=undo]')
    check(0)
    p.click('#inkTools [data-act=redo]')
    check(1)
    def drag(x,y,end_x,end_y):
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(end_x,end_y,steps=6)
        p.mouse.up()

    stroke(180, 285)
    p.click('#inkSelect')
    drag(150,180,540,365)
    box=p.locator('.inkSelection rect')
    start=box.bounding_box()
    assert start['height']>125
    drag(300,260,350,310)
    moved=box.bounding_box()
    assert moved['x']==start['x']+50 and moved['y']==start['y']+50
    handle=p.locator('.inkSelection circle').nth(2).bounding_box()
    x,y=handle['x']+6,handle['y']+6
    drag(x,y,x+160,y+70)
    assert box.bounding_box()['width']>moved['width']+100
    def rotate():
        r=box.bounding_box()
        knob=p.locator('.inkRotate circle').bounding_box()
        x,y=knob['x']+knob['width']/2,knob['y']+knob['height']/2
        cx,cy=r['x']+r['width']/2,r['y']+r['height']/2
        drag(round(x),round(y),cx+300,round(cy))
        after=box.bounding_box()
        assert abs(after['height']-r['width'])<7
        assert abs(after['width']-r['height'])<7
    rotate()
    for count in (2,2,2,1):
        p.click('#inkTools [data-act=undo]')
        check(count)
    drag(180,210,225,250)
    rotate()
    transformed=p.get_attribute('#inkPaths path','d')
    p.click('#inkTools [data-act=undo]')
    assert p.get_attribute('#inkPaths path','d')!=transformed
    p.click('#inkTools [data-act=redo]')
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
    assert p.get_attribute("#inkPaths path","d")==transformed
    assert p.get_attribute('#inkPaths path','stroke') == 'var(--orange)'
    command('TODAY')
    check(1)
    assert p.get_attribute('#mir','data-paper') == 'grid'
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
