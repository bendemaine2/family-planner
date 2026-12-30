"""Runs the real page in a browser against a pretend database (fake.js). Nothing here touches the live app.
   Needs: pip install playwright. Run from anywhere: python3 tests/app.py [--shots FOLDER]"""
import http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else ''
ONLY = [a for a in sys.argv[1:] if a in ('home', 'empty', 'check_screen', 'shops', 'microphone', 'passwords', 'siri', 'children')]  # name one or more to run just those
FAKE = open(ROOT + '/tests/fake.js').read()
HEADERS = {h['key']: h['value'] for h in json.load(open(ROOT + '/vercel.json'))['headers'][0]['headers']}  # so the page's security rules are tested too
TODAY = '2026-12-29'  # a Tuesday

class Site(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        for k, v in HEADERS.items(): self.send_header(k, v)
        super().end_headers()
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Site)
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{server.server_port}/'

BLANK = dict(who='', date='', until='', time='', end='', rep='', first=False, big=False, notes='', check='')
def item(kind, title, **k): return {**BLANK, 'type': kind, 'title': title, **k}
def buy(title, shop='', section='', named=False, amount=''): return dict(type='shopping', title=title, amount=amount, check='', shop=shop, section=section, named=named)
def answers(items, reply=''): return 'self.__fn=()=>({data:%s,error:null});0' % json.dumps(dict(ok=True, items=items, reply=reply))

# a stand-in for the iPhone's speech recogniser: 'dead' never starts, 'late' gives words but never says it has finished
EAR = """class R{start(){const m=self.__ear;if(m==='dead')return;setTimeout(()=>this.onstart?.(),20);if(m==='late')setTimeout(()=>this.onresult({results:[Object.assign([{transcript:'swimming on friday at 4 pm'}],{isFinal:false})]}),100)}stop(){}abort(){}}
self.webkitSpeechRecognition=R;delete self.SpeechRecognition;"""

def open_page(b, w=390, h=844, phone=True, fake=FAKE, before=''):
    c = b.new_context(device_scale_factor=2 if phone else 1, viewport={'width': w, 'height': h}, timezone_id='Australia/Sydney', has_touch=phone, is_mobile=phone)
    g = c.new_page(); g.problems = []
    g.on('pageerror', lambda e: g.problems.append(str(e)))
    g.on('console', lambda m: m.type == 'error' and 'Content Security Policy' in m.text and 'fonts.g' not in m.text and g.problems.append(m.text[:200]))
    g.add_init_script(EAR + before); g.clock.install(time=TODAY + 'T01:00:00Z'); g.clock.resume()
    g.route('**/supabase.js', lambda r: r.fulfill(body=fake, content_type='text/javascript'))
    g.route('**/config.js', lambda r: r.fulfill(body='', content_type='text/javascript'))
    g.route('**/fonts.g*/**', lambda r: r.abort())
    g.goto(URL); return g
def ready(g): g.wait_for_selector('.day'); g.wait_for_timeout(100); return g
def add(g, text): g.fill('#q', text); g.click('#go')
def rows(g, table): return g.evaluate("async t=>(await supabase.createClient().from(t).select().range()).data", table)
def is_open(g, id): return g.evaluate("i=>document.getElementById(i).open", id)
def cursor(g): return g.evaluate("document.activeElement.id")
def fits(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('section.tile,.ahead')].every(t=>t.scrollWidth<=t.clientWidth+1)")

def home(b):
    for name, w, h, phone in [('phone', 390, 844, True), ('wall', 1366, 1024, False), ('big', 1920, 1080, False)]:
        g = ready(open_page(b, w, h, phone)); assert fits(g), name
        assert g.locator('.p-home .day:visible').count() == 7
        assert [t.split('\n')[0] for t in g.locator('section[aria-label="Coming up"] h3').all_inner_texts()] == ['On the way', 'To think about']
        if SHOTS: g.screenshot(path=f'{SHOTS}/{name}.png', full_page=True)
        for p in ['looking', 'goals', 'jobs', 'shopping', 'calendar', 'money', 'children']:
            g.locator(f'[data-a=page][data-d={p}]').first.click(); g.wait_for_timeout(60); assert fits(g), (name, p)
            if SHOTS: g.screenshot(path=f'{SHOTS}/{name}-{p}.png', full_page=True)
            g.click('#home')
        assert not g.problems, g.problems

def empty(b):
    f = FAKE.replace("n==='money_summary'?fin:", "n==='money_summary'?{problem:'off'}:").replace('const ok=data=>', 'for(const k in db)db[k]=[];const ok=data=>', 1)
    g = ready(open_page(b, fake=f)); assert 'PocketSmith isn’t connected' in g.inner_text('body'); assert not g.problems, g.problems

def check_screen(b):
    g = ready(open_page(b))
    g.evaluate(answers([buy('Halva', 'Woolworths', 'Pantry'), item('job', 'Remember the recorder', who='Bridget', date='2027-01-07'), item('event', 'Dentist', date='2027-02-08', check='Which day that week?'), item('job', 'Not wanted')], 'I can only add things.'))
    add(g, 'lots of things'); g.wait_for_selector('#chk[open]'); assert g.evaluate('__sent.shops') is True
    assert g.inner_text('#c-note') == 'I can only add things.' and 'Which day that week?' in g.inner_text('#c-list')
    g.tap('#c-list [data-a=fix][data-d="2"]'); assert cursor(g) == ''  # nothing focused, so the first tap brings the keyboard up
    g.tap('#e-title'); assert cursor(g) == 'e-title'; g.fill('#e-date', '2027-02-10'); g.tap('#ed .main'); g.wait_for_timeout(60)
    g.tap('[data-a=drop][data-d="3"]'); g.tap('#c-save'); g.wait_for_timeout(150)
    mine = {r['title']: r for r in rows(g, 'items') if r['said'] == 'lots of things'}
    assert set(mine) == {'Remember the recorder', 'Dentist'} and mine['Dentist']['on_date'] == '2027-02-10' and g.input_value('#q') == ''
    g.tap('#toast button'); g.wait_for_timeout(150)
    assert not [r for r in rows(g, 'items') if r['said'] == 'lots of things'] and not [r for r in rows(g, 'shopping') if r['name'] == 'Halva']
    g.evaluate(answers([], 'Tap swimming to move it.')); add(g, 'move swimming'); g.wait_for_timeout(100)
    assert g.inner_text('#read') == 'Tap swimming to move it.' and g.input_value('#q') == 'move swimming'
    for reason, words in [('credit', 'credit has run out'), ('busy', 'couldn’t reach Claude')]:
        g.evaluate("r=>{self.__fn=()=>({data:{ok:false,reason:r}})}", reason); add(g, 'Swimming every Friday at 4pm'); g.wait_for_selector('#chk[open]')
        assert words in g.inner_text('#c-note') and 'then every week · 4 pm' in g.inner_text('#c-list'); g.tap('#c-back')
    assert not g.problems, g.problems

def shops(b):
    g = ready(open_page(b)); shop = lambda n: next((r['shop'], bool(r.get('chosen'))) for r in rows(g, 'shopping') if r['name'] == n)
    g.evaluate("self.__fn=()=>{throw 1};0"); add(g, 'milk, eggs and bread'); g.wait_for_timeout(120)  # known things never go to Claude
    assert g.inner_text('#toast span') == "On the shopping list: Milk (Aldi), Eggs (Panetta's), Bread (Panetta's)"
    g.evaluate(answers([buy('Candles', 'Woolworths'), buy('Milk', 'Harris Farm', named=True), buy('Bread', 'Aldi')])); add(g, 'candles and so on'); g.wait_for_selector('#chk[open]')
    assert [s.input_value() for s in g.locator('#c-list select').all()] == ['Woolworths', 'Harris Farm', "Panetta's"]
    g.select_option('#c-list select >> nth=0', 'Aldi'); g.tap('#c-save'); g.wait_for_timeout(150)
    assert shop('Candles') == ('Aldi', True) and shop('Milk') == ('Harris Farm', True) and shop('Bread')[0] == "Panetta's"

def microphone(b):
    g = ready(open_page(b)); g.evaluate("__ear='dead'"); g.tap('#mic'); g.wait_for_timeout(3800); assert 'keyboard' in g.inner_text('#read')
    g.evaluate('document.activeElement.blur()'); g.tap('#mic'); assert cursor(g) == 'q' and g.get_attribute('#mic', 'aria-pressed') == 'false'
    g = ready(open_page(b)); g.evaluate("__ear='late'"); g.tap('#mic'); g.wait_for_timeout(300); g.tap('#mic'); g.wait_for_selector('#chk[open]', timeout=5000)
    assert 'Swimming' in g.inner_text('#c-list')

def passwords(b):
    g = ready(open_page(b)); g.click('#newpass'); g.wait_for_selector('#passd[open]'); g.evaluate("self.__pwError={code:'same_password'}"); g.fill('#w-new', 'longenough1'); g.click('#w-save'); g.wait_for_timeout(60)
    assert 'already your password' in g.inner_text('#w-bad'); g.evaluate('self.__pwError=null'); g.click('#w-save'); g.wait_for_timeout(60); assert not is_open(g, 'passd')
    g = open_page(b, before='self.__auth=null;'); g.wait_for_selector('#login:not([hidden])'); g.fill('#pass', 'x'); g.check('#see'); assert g.get_attribute('#pass', 'type') == 'text'; assert not g.locator('#app').is_visible()

def siri(b):
    g = ready(open_page(b)); g.evaluate("CONFIG.url='https://example.test'"); g.click('#siri'); g.wait_for_selector('#sirid[open]'); assert not g.locator('#y-key').is_visible()
    g.evaluate('self.__noKey=1'); g.click('#y-make'); g.wait_for_timeout(60); assert 'try again' in g.inner_text('#y-bad'); g.evaluate('self.__noKey=0')
    g.click('#y-make'); g.wait_for_timeout(60); assert g.inner_text('#y-key') == 'week_madeupkey' and g.inner_text('#y-url') == 'https://example.test/functions/v1/siri'
    assert g.evaluate("(d=>d.scrollWidth<=d.clientWidth)(document.getElementById('sirid'))")
    if SHOTS: g.evaluate("document.getElementById('sirid').style.maxHeight='none'"); g.set_viewport_size({'width': 390, 'height': 1500}); g.screenshot(path=f'{SHOTS}/siri.png'); g.set_viewport_size({'width': 390, 'height': 844}); g.evaluate("document.getElementById('sirid').style.maxHeight=''")
    g.click('#y-close'); assert not is_open(g, 'sirid'); g.wait_for_timeout(60); assert g.evaluate("document.getElementById('y-key').textContent") == ''; assert not g.problems, g.problems

def children(b):
    g = ready(open_page(b)); kid = lambda i: next(r for r in rows(g, 'kids') if r['id'] == i); body = lambda: g.inner_text('#main')
    assert g.locator('.kids button').count() == 3 and '3 years, 9 months' in g.inner_text('.kids')
    g.tap('.kids [data-i=c1]'); g.wait_for_timeout(60); assert fits(g) and g.evaluate('location.hash') == '#children/c1' and not g.locator('#people').is_visible()
    for t in ['Turning 7', 'Robin’s dentist', 'Label Rob’s lunchbox', 'Every Friday, 4 pm', 'Still right?']: assert t in body(), t
    assert 'Juno starts preschool' not in body() and 'Nappies' not in body()
    if SHOTS: g.screenshot(path=f'{SHOTS}/child-phone.png', full_page=True)
    g.tap('.pick [data-i=c2]'); g.wait_for_timeout(60); assert 'Juno starts preschool' in body() and 'Every Friday' in body() and 'dentist' not in body()
    # change a size, which also says it was checked today, then undo it
    g.tap('.sizes button'); g.fill('#f-v', '26'); g.tap('#ff .main'); g.wait_for_timeout(100); assert kid('c2')['facts'] == [dict(s='Sizes', k='Shoes', v='26', at=TODAY)]
    g.tap('#toast button'); g.wait_for_timeout(100); assert kid('c2')['facts'][0]['v'] == '24'
    g.tap('[data-a=newfact][data-i=Doctor]'); assert cursor(g) == '' and g.input_value('#f-k') == 'Doctor'; g.fill('#f-v', 'Dr <b>Made Up</b>'); g.tap('#ff .main'); g.wait_for_timeout(100); assert 'Dr <b>Made Up</b>' in body()
    # a birthday to plan, and jobs added from the page belong to the child without naming them
    g.tap('[data-a=bday]'); assert g.input_value('#e-title') == 'Juno’s birthday' and g.is_checked('#e-big'); g.tap('#ed .main'); g.wait_for_timeout(100); assert 'Birthday plans' in body()
    g.tap('[data-a=kidadd]'); g.fill('#e-title', 'Buy a raincoat'); g.tap('#ed .main'); g.wait_for_timeout(100); assert next(r for r in rows(g, 'items') if r['title'] == 'Buy a raincoat')['kids'] == ['c2'] and 'Buy a raincoat' in body()
    g.evaluate(answers([item('job', 'Hem the trousers'), item('job', 'Ring about Robin')])); add(g, 'two things'); g.wait_for_selector('#chk[open]'); assert 'about Juno' in g.inner_text('#c-list'); g.tap('#c-save'); g.wait_for_timeout(120)
    assert {r['title']: r['kids'] for r in rows(g, 'items') if r['said'] == 'two things'} == {'Hem the trousers': ['c2'], 'Ring about Robin': None}
    # a person's ticks beat the name in the title
    g.tap('[data-a=plan][data-i]:has-text("preschool")'); g.tap('#p-edit'); g.tap('#e-kids [data-i=c2]'); g.tap('#e-kids [data-i=c3]'); g.tap('#ed .main'); g.wait_for_timeout(100); assert 'preschool' not in body()
    g.tap('[data-a=kidedit][data-d=new]'); g.fill('#k-name', 'Wren'); g.fill('#k-born', '2026-12-20'); g.tap('#kf .main'); g.wait_for_timeout(100); assert '1 week old' in body() and g.locator('.pick button').count() == 4 and fits(g)
    g.tap('[data-a=kidedit][data-d=""]'); g.tap('#k-del'); g.wait_for_timeout(100); assert len(rows(g, 'kids')) == 3
    g.go_back(); g.wait_for_timeout(60); assert 'Juno' in g.inner_text('.top h2'); g.click('#home')
    # an event needs a day, or it would show nowhere
    g.evaluate("go=>location.hash"); g.tap('.kids [data-i=c3]'); g.tap('[data-a=kidadd]'); g.fill('#e-title', 'Check-up'); g.select_option('#e-kind', 'event'); g.tap('#ed .main'); assert is_open(g, 'dlg')
    assert not g.problems, g.problems

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None); bad = 0
    for t in [home, empty, check_screen, shops, microphone, passwords, siri, children]:
        if ONLY and t.__name__ not in ONLY: continue
        try: t(b); print('ok  ', t.__name__)
        except Exception as e: bad += 1; print('FAIL', t.__name__, '-', type(e).__name__, str(e)[:400], 'line', e.__traceback__.tb_next.tb_lineno)
    b.close()
sys.exit(bool(bad))
