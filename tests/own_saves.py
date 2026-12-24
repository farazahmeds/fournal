"""Typing while a save is on its way must not make "Other version of ..." pages; a real
change of a day on two devices keeps the other version in that day's History. Runs its own server with a small in-memory Supabase.
Run: python tests/own_saves.py (Python Playwright and Chromium). CHROMIUM=path picks a browser."""
import base64, json, os, threading, time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qsl, urlsplit
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
USER = {'id': '11111111-1111-1111-1111-111111111111', 'aud': 'authenticated', 'role': 'authenticated',
        'email': 'ann@x.test', 'user_metadata': {}, 'app_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
TABLES = {'entries': {}, 'shorts': {}, 'settings': {}}
KEY = {'entries': 'day', 'shorts': 'id', 'settings': 'user_id'}
net = {'delay': 0, 'lose': 0}  # seconds before a save is answered; saves whose answer never arrives


class Server(SimpleHTTPRequestHandler):
    def __init__(self, *a):
        super().__init__(*a, directory=ROOT)

    def log_message(self, *a):
        pass

    def send(self, code, data=None):
        body = b'' if data is None else json.dumps(data).encode()
        self.send_response(code)
        self.send_header('content-type', 'application/json')
        self.send_header('content-length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def handle_any(self):
        u = urlsplit(self.path)
        if u.path == '/config.js':
            body = ("window.FOURNAL_CONFIG={supabaseUrl:'http://127.0.0.1:%d/sb',supabaseKey:'anon'}" % PORT).encode()
            self.send_response(200)
            self.send_header('content-type', 'text/javascript')
            self.send_header('content-length', str(len(body)))
            self.end_headers()
            return self.wfile.write(body)
        if not u.path.startswith('/sb/'):
            return super().do_GET() if self.command == 'GET' else super().do_HEAD()
        raw = self.rfile.read(int(self.headers.get('content-length') or 0))
        data = json.loads(raw) if raw else {}
        if u.path == '/sb/auth/v1/token':
            part = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
            exp = int(time.time()) + 3600
            token = part({'alg': 'HS256', 'typ': 'JWT'}) + '.' + part({'sub': USER['id'], 'exp': exp}) + '.sig'
            return self.send(200, {'access_token': token, 'token_type': 'bearer', 'expires_in': 3600,
                                   'expires_at': exp, 'refresh_token': 'r', 'user': USER})
        if u.path == '/sb/auth/v1/user':
            USER['user_metadata'].update(data.get('data') or {})
            return self.send(200, USER)
        name = u.path.rsplit('/', 1)[-1]
        if name not in TABLES:
            return self.send(404, {'code': 'PGRST205', 'message': 'does not exist'})
        table, key = TABLES[name], KEY[name]
        if self.command == 'POST':
            for row in data if isinstance(data, list) else [data]:
                table[row[key]] = {**table.get(row[key], {}), **row}
            if name == 'entries':
                if net['lose']:
                    net['lose'] -= 1
                    self.close_connection = True
                    return self.connection.close()
                time.sleep(net['delay'])
            return self.send(201)
        rows = list(table.values())
        for k, v in parse_qsl(u.query):
            if v.startswith('eq.'):
                rows = [r for r in rows if str(r.get(k)) == v[3:]]
            elif v.startswith('not.like.'):
                rows = [r for r in rows if not str(r.get(k)).startswith(v[9:].rstrip('*%'))]
        if self.command == 'DELETE':
            for r in rows:
                table.pop(r[key], None)
            return self.send(204)
        if 'pgrst.object' in (self.headers.get('accept') or ''):
            return self.send(200, rows[0]) if rows else self.send(406, {'code': 'PGRST116', 'message': 'no rows'})
        return self.send(200, rows)

    do_GET = do_POST = do_PATCH = do_PUT = do_DELETE = do_HEAD = handle_any


server = ThreadingHTTPServer(('127.0.0.1', 0), Server)
server.daemon_threads = True
PORT = server.server_port
threading.Thread(target=server.serve_forever, daemon=True).start()
errors = []


def copies():
    return [k for k in TABLES['shorts'] if 'other-version' in k]


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM'))

    def device():
        page = browser.new_context(service_workers='block', viewport={'width': 1440, 'height': 900}).new_page()
        page.set_default_timeout(8000)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{PORT}/')
        for prompt, answer in [('EMAIL:', USER['email']), ('PASSWORD:', 'correct horse 1')]:
            page.wait_for_function("p => document.querySelector('#pl').textContent.trim() === p", arg=prompt)
            page.keyboard.type(answer)
            page.keyboard.press('Enter')
        page.wait_for_selector('.hnew')
        page.wait_for_timeout(1500)
        page.keyboard.press('1')  # today
        page.wait_for_timeout(700)
        return page

    # what the app does by itself every minute, and when you come back to its tab
    sync = lambda page: page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    text = lambda page: page.evaluate("document.querySelector('#ta').value")

    def typing(page, words, every=4):
        for n, word in enumerate(words.split()):
            page.keyboard.type(word + ' ', delay=35)
            if n % every == every - 1:
                sync(page)

    a = device()
    a.keyboard.type('Start. ')
    a.wait_for_timeout(2000)
    net['delay'] = .6
    typing(a, 'met a friend for dinner and it was good to talk about the year and what comes next ' * 2)
    a.wait_for_timeout(3000)
    assert not copies(), f'typing during a save made {len(copies())} copies'

    net.update(delay=0, lose=1)  # the save arrives, its answer does not
    a.keyboard.type('Lost answer. ')
    a.wait_for_timeout(1600)
    a.keyboard.type('Typed on. ')
    for _ in range(3):
        a.evaluate("dispatchEvent(new Event('online'))")
        a.wait_for_timeout(1200)
    assert net['lose'] == 0
    assert not copies(), 'a lost answer made a copy'

    b = device()
    assert text(b).rstrip().endswith('Typed on.') and text(b) == text(a), 'the other device has all of it'

    a.context.set_offline(True)
    a.keyboard.type('Written on A. ')
    a.wait_for_timeout(1500)
    b.keyboard.type('Written on B. ')
    b.wait_for_timeout(2000)
    a.context.set_offline(False)
    a.wait_for_timeout(3000)
    assert not copies(), "a journal day's other version stays out of Scratch"
    assert 'Written on B.' in text(a), 'the newer one stays'
    for page in (a, b):  # the other one is in the day's History, on both devices
        page.keyboard.press('Escape')
        page.keyboard.type('HISTORY LABELS')
        page.keyboard.press('Enter')
        page.wait_for_selector('#hlist .lb')
        assert [t.rstrip('×').strip() for t in page.locator('#hlist .lb').all_inner_texts()] == ['other version']
        assert 'Written on A.' in page.inner_text('#htext')
    if os.environ.get('SHOT'):
        a.screenshot(path=os.environ['SHOT'])
    assert not errors, errors
    browser.close()
print('own saves: all passed')
