"""Runs the real page in a browser against a pretend database (fake.js). Nothing here touches the live app.
   Needs: pip install playwright. Run from anywhere: python3 tests/app.py [--shots FOLDER]"""
import base64, http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = sys.argv[sys.argv.index('--shots') + 1] if '--shots' in sys.argv else ''
ONLY = [a for a in sys.argv[1:] if a in ('home', 'empty', 'check_screen', 'twice', 'shops', 'order', 'microphone', 'passwords', 'siri', 'meals', 'not_needed', 'usuals', 'children', 'profile', 'coming', 'birthdays', 'events', 'into_job', 'carry', 'private', 'spending', 'receipts')]  # name one or more to run just those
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
def until(g, js):  # the page's own security rules stop playwright's wait_for_function
    for _ in range(60):
        if g.evaluate(js): return
        g.wait_for_timeout(50)
    raise AssertionError('never happened: ' + js)
def fits(g): return g.evaluate("document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('section.tile')].every(t=>t.scrollWidth<=t.clientWidth+1)")

def home(b):
    for name, w, h, phone in [('phone', 390, 844, True), ('wall', 1366, 1024, False), ('big', 1920, 1080, False)]:
        g = ready(open_page(b, w, h, phone)); assert fits(g), name
        assert g.locator('.p-home .day:visible').count() == 7
        if SHOTS: g.screenshot(path=f'{SHOTS}/{name}.png', full_page=True)
        for p in ['coming', 'looking', 'goals', 'jobs', 'shopping', 'meals', 'calendar', 'money', 'children', 'birthdays']:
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

def twice(b):
    # adding something that's already there says so, whichever way it's worded, and saves nothing by itself
    g = ready(open_page(b))
    g.evaluate(answers([item('job', 'Water the ferns', who='Ben', date='2027-01-04', rep='7'), item('job', 'Water the ferns', who='Ben', date='2027-01-06', rep='7')])); add(g, 'ferns'); g.wait_for_selector('#chk[open]')
    assert 'Already' not in g.inner_text('#c-list'); g.tap('#c-save'); g.wait_for_timeout(150)
    g.evaluate(answers([item('event', 'Ben to water his ferns', who='Ben', date='2027-01-04', rep='7'), item('job', 'Water the ferns', date='2027-01-07', rep='7')])); add(g, 'ferns again'); g.wait_for_selector('#chk[open]')
    notes = g.locator('#c-list .ck2').all_inner_texts(); assert notes == ['Already on the jobs list: “Water the ferns”, every Monday. Tap × to leave this one out.'], notes
    if SHOTS: g.screenshot(path=f'{SHOTS}/twice.png')
    g.tap('[data-a=drop][data-d="0"]'); assert 'Already' not in g.inner_text('#c-list'); g.tap('#c-save'); g.wait_for_timeout(150)
    assert len([r for r in rows(g, 'items') if 'ferns' in r['title']]) == 3 and not g.problems, g.problems

def shops(b):
    g = ready(open_page(b)); shop = lambda n: next((r['shop'], bool(r.get('chosen'))) for r in rows(g, 'shopping') if r['name'] == n)
    g.evaluate("self.__fn=()=>{throw 1};0"); add(g, 'milk, eggs and bread'); g.wait_for_timeout(120)  # known things never go to Claude
    assert g.inner_text('#toast span') == "On the shopping list: Milk (Aldi), Eggs (Panetta's), Bread (Panetta's)"
    g.evaluate(answers([buy('Candles', 'Woolworths'), buy('Milk', 'Harris Farm', named=True), buy('Bread', 'Aldi')])); add(g, 'candles and so on'); g.wait_for_selector('#chk[open]')
    assert [s.input_value() for s in g.locator('#c-list select').all()] == ['Woolworths', 'Harris Farm', "Panetta's"]
    g.select_option('#c-list select >> nth=0', 'Aldi'); g.tap('#c-save'); g.wait_for_timeout(150)
    assert shop('Candles') == ('Aldi', True) and shop('Milk') == ('Harris Farm', True) and shop('Bread')[0] == "Panetta's"
    # chemist things go under Chemist Warehouse by themselves, and it's one of the shops to pick from
    g = ready(open_page(b)); g.evaluate("self.__fn=()=>{throw 1};0"); add(g, 'wet wipes, nappy cream, sun lotion and vitamins'); g.wait_for_timeout(150)
    assert all(shop(n) == ('Chemist Warehouse', False) for n in ['Wet wipes', 'Nappy cream', 'Sun lotion', 'Vitamins']); g.click('[data-a=page][data-d=shopping]')
    assert 'Chemist Warehouse' in g.inner_text('.lists') and fits(g) and not g.problems, g.problems
    assert g.evaluate("(()=>{const t=document.querySelector('#toast'),b=t.lastChild.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(t.lastChild);return r.getBoundingClientRect().right<=b.right&&b.right<=t.getBoundingClientRect().right})()"), 'Undo is cut off'
    if SHOTS: g.locator('.lists h3 >> text=Chemist Warehouse').scroll_into_view_if_needed(); g.screenshot(path=f'{SHOTS}/chemist.png')
    g.tap('[data-a=thing] >> text=Milk'); g.wait_for_selector('#shd[open]'); g.select_option('#s-shop', 'Chemist Warehouse')

def order(b):
    # fruit and veg, then bakery, come first: Panetta's leads the list, and they lead inside the other shops too
    g = ready(open_page(b, fake=FAKE.replace("th('Wraps','Woolworths'", "th('Wraps','Aldi'"))); g.evaluate("self.__fn=()=>{throw 1};0"); add(g, 'sourdough, apples and carrots'); g.wait_for_timeout(150)
    assert g.locator('section[aria-label=Shopping] .peek .t').all_inner_texts() == ['Apples', 'Bananas', 'Bread', 'Sourdough']
    g.click('[data-a=page][data-d=shopping]'); assert g.locator('.lists h3').all_inner_texts()[:3] == ["Panetta's", 'Aldi', 'Woolworths']
    assert g.locator('.lists > div >> nth=1 >> h4').all_inner_texts()[:4] == ['Fruit and veg', 'Bakery', 'Meat and fish', 'Dairy'] and fits(g) and not g.problems, g.problems
    if SHOTS: g.evaluate("document.querySelector('#toast').style.display='none'"); g.set_viewport_size(dict(width=390, height=1250)); g.screenshot(path=f'{SHOTS}/order.png')

def microphone(b):
    g = ready(open_page(b)); g.evaluate("__ear='dead'"); g.tap('#mic'); g.wait_for_timeout(3800); assert 'keyboard' in g.inner_text('#read')
    g.evaluate('document.activeElement.blur()'); g.tap('#mic'); assert cursor(g) == 'q' and g.get_attribute('#mic', 'aria-pressed') == 'false'
    g = ready(open_page(b)); g.evaluate("__ear='late'"); g.tap('#mic'); g.wait_for_timeout(300); g.tap('#mic'); g.wait_for_selector('#chk[open]', timeout=5000)
    assert 'Swimming' in g.inner_text('#c-list')

def passwords(b):
    g = ready(open_page(b)); g.click('#newpass'); g.wait_for_selector('#passd[open]'); g.evaluate("self.__pwError={code:'same_password'}"); g.fill('#w-new', 'longenough1'); g.click('#w-save'); g.wait_for_timeout(60)
    assert 'already your password' in g.inner_text('#w-bad'); g.evaluate('self.__pwError=null'); g.click('#w-save'); g.wait_for_timeout(60); assert not is_open(g, 'passd')
    g = open_page(b, before='self.__auth=null;'); g.wait_for_selector('#login:not([hidden])'); g.fill('#pass', 'x'); g.check('#see'); assert g.get_attribute('#pass', 'type') == 'text'; assert not g.locator('#app').is_visible()

def meals(b):
    g = ready(open_page(b)); snap = lambda n: SHOTS and g.screenshot(path=f'{SHOTS}/meals-{n}.png'); amount = lambda n: next((r['amount'], r['shop']) for r in rows(g, 'shopping') if r['name'] == n and r['needed'])
    assert 'Beef tacos' in g.inner_text('section[aria-label=Meals]'); SHOTS and (g.evaluate("document.querySelector('section[aria-label=Meals]').scrollIntoView()"), snap('home')); g.click('[data-a=page][data-d=meals]'); snap('page')
    # shopping for the week: amounts added up, nothing ticked to begin with
    g.click('[data-a=shopweek]'); g.wait_for_selector('#needd[open]'); assert g.is_disabled('#n-save') and g.locator('#n-list .on').count() == 0
    assert '3 · Beef tacos and Lentil soup' in g.inner_text('#n-list') and 'Already on the list (500g)' in g.inner_text('#n-list') and '3 tsp' in g.inner_text('#n-list')
    for n in ['Mince', 'Onions', 'Red lentils']: g.click(f'#n-list .name:has-text("{n}")')
    snap('need'); assert g.inner_text('#n-save') == 'Add 3 to the list'; g.click('#n-save'); g.wait_for_timeout(100)
    assert not is_open(g, 'needd') and amount('Mince') == ('1kg', 'Aldi') and amount('Onions') == ('3', 'Aldi') and amount('Red lentils') == ('300g', 'Woolworths')
    g.click('#toast button'); g.wait_for_timeout(100); assert amount('Mince')[0] == '500g' and not [r for r in rows(g, 'shopping') if r['name'] == 'Red lentils']
    # searching by name or ingredient, while an update arrives mid-word
    found = lambda: g.locator('#found .t').all_inner_texts(); g.fill('#find', 'carr'); assert found() == ['Lentil soup']; g.wait_for_timeout(400); assert g.evaluate("document.getElementById('find').getBoundingClientRect().top") < 60; snap('search')
    g.evaluate("self.__same=document.getElementById('find');dispatchEvent(new Event('online'))"); g.wait_for_timeout(500); assert cursor(g) == 'find' and g.evaluate("__same.isConnected") and g.input_value('#find') == 'carr' and found() == ['Lentil soup']
    g.click('[data-a=pick][data-i=r2]'); assert g.input_value('#find') == 'carr' and 'Shop for Lentil soup' in g.inner_text('#found'); g.click('[data-a=pick][data-i=r2]')
    g.fill('#find', 'zzz'); assert 'No recipes match' in g.inner_text('#found'); g.fill('#find', ''); assert len(found()) == 3
    g.click('[data-a=night] >> nth=1'); g.fill('#m-text', 'taco'); assert g.locator('#m-list .t').all_inner_texts() == ['Beef tacos']; g.click('#m-close')
    # just the recipes they pick
    g.click('[data-a=pick][data-i=r3]'); g.click('[data-a=shoppicked]'); assert g.locator('#n-list .jr').count() == 2; g.click('#n-all'); assert g.inner_text('#n-save') == 'Add 2 to the list'; g.click('#n-close')
    # a dinner for a day, from the list, typed, and from the recipe itself
    g.click('[data-a=night] >> nth=1'); g.click('[data-a=serve][data-i=r3]'); g.wait_for_timeout(80); assert not is_open(g, 'nightd')
    # picking a recipe asks what it needs straight away. "Not now" keeps the dinner
    assert is_open(g, 'needd') and g.inner_text('#n-for') == 'Salmon and greens is on for tomorrow. Tick what to add to the shopping list.' and g.is_disabled('#n-save'); g.click('#n-list .name:has-text("Broccoli")'); snap('picked'); g.click('#n-save'); g.wait_for_timeout(100)
    assert amount('Broccoli') == ('1 head', "Panetta's") and not is_open(g, 'needd')
    g.click('[data-a=night] >> nth=1'); g.click('[data-a=serve][data-i=r3]'); g.wait_for_timeout(80); assert not is_open(g, 'needd')  # the same one again doesn't ask twice
    g.click('[data-a=night] >> nth=4'); g.fill('#m-text', 'Takeaway'); g.click('#mf button'); g.wait_for_timeout(80); assert not is_open(g, 'needd')
    g.click('[data-a=cook][data-i=r2]'); assert g.input_value('#o-day') == '2027-01-01'; g.select_option('#o-day', '2027-01-03'); g.wait_for_timeout(80); assert is_open(g, 'needd') and not is_open(g, 'cookd'); g.click('#n-close'); assert 'Lentil soup' in g.inner_text('#toast')
    assert {r['id']: r['title'] for r in rows(g, 'meals')} == {'2026-12-29': 'Beef tacos', '2026-12-30': 'Salmon and greens', '2026-12-31': 'Leftovers', '2027-01-01': 'Lentil soup', '2027-01-02': 'Takeaway', '2027-01-03': 'Lentil soup'}
    g.click('[data-a=dinner] >> nth=0'); g.wait_for_selector('#cookd[open]'); snap('recipe'); g.click('#o-close')
    # a recipe from screenshots: one ordinary, one very long, which is cut into pieces
    pic = lambda w, h: dict(name='s.png', mimeType='image/png', buffer=base64.b64decode(g.evaluate("([w,h])=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c.toDataURL().split(',')[1]}", [w, h])))
    got = dict(name='Pea risotto', serves='4', method='Fry the onion.\nStir in the rice.', note='', ingredients=[dict(name='Arborio rice', amount='300g', shop='Harris Farm', section='Pantry', staple=False), dict(name='Salt', amount='', shop='Woolworths', section='Pantry', staple=True)])
    g.click('[data-a=newrec]'); g.evaluate('self.__fn=()=>({data:%s,error:null});0' % json.dumps(dict(ok=True, recipe=got))); g.set_input_files('#r-file', [pic(1179, 2556), pic(1179, 5000)]); until(g, "document.getElementById('r-name').value")
    assert g.evaluate("[__to,__sent.images.length,__sent.images.every(i=>i.startsWith('/9j/'))]") == ['recipe', 4, True] and g.input_value('#r-ing') == 'Arborio rice, 300g\nSalt'; snap('read')
    g.evaluate("self.__fn=()=>({data:{ok:false,reason:'credit'}});0"); g.set_input_files('#r-file', [pic(300, 300)]); until(g, "document.getElementById('r-note').textContent.includes('credit')"); assert g.input_value('#r-name') == 'Pea risotto'
    g.fill('#r-ing', 'Arborio rice, 350g\nSalt\n2 lemons'); g.click('#r-save'); g.wait_for_timeout(100); r = next(r for r in rows(g, 'recipes') if r['name'] == 'Pea risotto')
    assert [(i['name'], i['amount'], i['shop'], i['staple']) for i in r['ingredients']] == [('Arborio rice', '350g', 'Harris Farm', False), ('Salt', '', 'Woolworths', True), ('Lemons', '2', '', False)]
    # deleting one keeps the dinner's name, and undo puts it all back
    g.click('[data-a=cook][data-i=r1]'); g.click('#o-edit'); assert not g.locator('#r-shots').is_visible(); g.click('#r-del'); g.wait_for_timeout(80); assert 'Beef tacos' in g.inner_text('[data-a=dinner] >> nth=0') and g.locator('[data-a=cook][data-i=r1]').count() == 0
    g.click('#toast button'); g.wait_for_timeout(100); assert g.locator('[data-a=cook][data-i=r1]').count() == 1 and next(m for m in rows(g, 'meals') if m['id'] == '2026-12-29')['recipe'] == 'r1'
    assert fits(g) and not g.problems, g.problems

def not_needed(b):
    # the x takes one thing off the list: not counted as bought, its shop remembered, and undo puts it back
    g = ready(open_page(b)); row = lambda n: next(r for r in rows(g, 'shopping') if r['name'] == n)
    assert g.locator('.p-home .x').count() == 0; g.click('[data-a=page][data-d=shopping]'); was = row('Mince')
    g.tap('[aria-label="Not needed: Mince"]'); g.wait_for_timeout(150); r = row('Mince')
    if SHOTS: g.screenshot(path=f'{SHOTS}/not-needed.png')
    assert not r['needed'] and not r['bought_at'] and r['shop'] == 'Aldi' and 'Mince' not in g.inner_text('#main') and 'Got it' not in g.inner_text('#main')
    g.tap('#toast button'); g.wait_for_timeout(100); r = row('Mince'); assert r['needed'] and r['amount'] == was['amount'] == '500g'
    assert fits(g) and not g.problems, g.problems

def usuals(b):
    # things bought often join the usuals by themselves; unticking one keeps it off, and undo brings it back
    g = ready(open_page(b)); g.click('[data-a=page][data-d=shopping]'); box = lambda: g.inner_text('.usual'); row = lambda n: next(r for r in rows(g, 'shopping') if r['name'] == n)
    assert 'Oat milk' in box() and 'Cheese' in box() and 'Party hats' not in box() and 'Sunscreen' not in box()
    if SHOTS: g.locator('.usual').scroll_into_view_if_needed(); g.screenshot(path=f'{SHOTS}/usuals.png')
    g.tap('.usual >> text=Oat milk'); g.wait_for_timeout(100); g.tap('[data-a=thing] >> text=Oat milk'); g.wait_for_selector('#shd[open]')
    assert g.is_checked('#s-usual') and g.locator('#s-why').is_visible()
    if SHOTS: g.screenshot(path=f'{SHOTS}/usuals-why.png')
    g.click('#shf .main'); g.wait_for_timeout(100); r = row('Oat milk'); assert not r['usual'] and not r['not_usual'] and len(r['bought_days']) == 3, 'saving something else leaves it to the app'
    g.tap('[data-a=thing] >> text=Oat milk'); g.uncheck('#s-usual'); g.click('#shf .main'); g.wait_for_timeout(100); assert row('Oat milk')['not_usual']
    g.tap('[aria-label="Not needed: Oat milk"]'); g.wait_for_timeout(100); assert 'Oat milk' not in box()
    g.tap('[data-a=thing] >> text=Mince'); assert not g.is_checked('#s-usual') and not g.locator('#s-why').is_visible(); g.check('#s-usual'); g.click('#shf .main'); g.wait_for_timeout(100)
    assert row('Mince')['usual'] and not row('Mince')['not_usual'] and fits(g) and not g.problems, g.problems

def siri(b):
    g = ready(open_page(b)); g.evaluate("CONFIG.url='https://example.test'"); g.click('#siri'); g.wait_for_selector('#sirid[open]'); assert not g.locator('#y-key').is_visible()
    g.evaluate('self.__noKey=1'); g.click('#y-make'); g.wait_for_timeout(60); assert 'try again' in g.inner_text('#y-bad'); g.evaluate('self.__noKey=0')
    g.click('#y-make'); g.wait_for_timeout(60); assert g.inner_text('#y-key') == 'week_madeupkey' and g.inner_text('#y-url') == 'https://example.test/functions/v1/siri'
    assert g.evaluate("(d=>d.scrollWidth<=d.clientWidth)(document.getElementById('sirid'))")
    if SHOTS: g.evaluate("document.getElementById('sirid').style.maxHeight='none'"); g.set_viewport_size({'width': 390, 'height': 1500}); g.screenshot(path=f'{SHOTS}/siri.png'); g.set_viewport_size({'width': 390, 'height': 844}); g.evaluate("document.getElementById('sirid').style.maxHeight=''")
    g.click('#y-close'); assert not is_open(g, 'sirid'); g.wait_for_timeout(60); assert g.evaluate("document.getElementById('y-key').textContent") == ''; assert not g.problems, g.problems

def children(b):
    g = ready(open_page(b)); kid = lambda i: next(r for r in rows(g, 'kids') if r['id'] == i); body = lambda: g.inner_text('#main')
    assert g.locator('section[aria-label=Children] .kids button').count() == 3 and '3 years, 9 months' in g.inner_text('section[aria-label=Children] .kids')
    g.tap('.kids [data-i=c1]'); g.wait_for_timeout(60); assert fits(g) and g.evaluate('location.hash') == '#children/c1'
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
    g.tap('[data-a=kidedit][data-d=""]'); g.tap('#k-del'); g.wait_for_timeout(100); assert len(rows(g, 'kids')) == 4
    g.go_back(); g.wait_for_timeout(60); assert 'Juno' in g.inner_text('.top h2'); g.click('#home')
    # an event needs a day, or it would show nowhere
    g.evaluate("go=>location.hash"); g.tap('.kids [data-i=c3]'); g.tap('[data-a=kidadd]'); g.fill('#e-title', 'Check-up'); g.uncheck('#e-job'); g.tap('#ed .main'); assert is_open(g, 'dlg')
    assert not g.problems, g.problems

def profile(b):
    # Ben's page about Bridget is there whenever Ben is signed in, with nothing to pick, and never for Bridget (the database's side is in tests/kids-database.mjs)
    g = ready(open_page(b, before="self.__me='Bridget';")); assert 'Just for' not in g.inner_text('#main') and 'Only you' not in g.inner_text('#main')
    g.evaluate("location.hash='children/c9'"); g.wait_for_timeout(100); assert 'Blue tulips' not in g.inner_text('#main') and g.locator('.pick button').count() == 3  # not by its address either
    g.click('#home'); g.tap('section[aria-label=Birthdays] [data-a=page] >> nth=0'); assert g.locator('.cards >> nth=0').locator('.bc').count() == 5 and 'Bridget' not in g.inner_text('.cards')
    g = ready(open_page(b)); mine = lambda: g.locator('section[aria-label="Just for Ben"]'); row = lambda: next(r for r in rows(g, 'kids') if r['id'] == 'c9')
    assert mine().count() == 1 and g.locator('section[aria-label=Children] .kids button').count() == 3 and fits(g)
    top = lambda n: g.evaluate('n=>document.querySelector(`section[aria-label="${n}"]`).getBoundingClientRect().y', n); assert top('Calendar') < top('Children') < top('Just for Ben') < top('Money')  # not in the way at the top of a phone
    if SHOTS: g.wait_for_timeout(200); mine().scroll_into_view_if_needed(); g.screenshot(path=f'{SHOTS}/profile-home.png')
    g.tap('[data-a=kid][data-i=c9]'); g.wait_for_timeout(60); body = g.inner_text('#main'); assert 'Blue tulips' in body and 'Birthday' in body and 'Nappies' not in body and fits(g)
    assert 'Bridget can see it' in g.inner_text('#read') and g.locator('[data-a=bday],[data-a=kidadd]').count() == 0  # nothing here quietly makes a shared event
    if SHOTS: g.screenshot(path=f'{SHOTS}/profile.png', full_page=True)
    g.tap('[data-a=newfact][data-i=Treats]'); assert g.input_value('#f-s') == 'Favourites'; g.fill('#f-v', 'Dark chocolate'); g.tap('#ff .main'); g.wait_for_timeout(100); assert row()['only_for'] == 'Ben' and 'Dark chocolate' in g.inner_text('#main')
    g.tap('[data-a=kidedit]'); assert not g.locator('#k-del').is_visible() and not g.locator('#k-also').is_visible(); g.fill('#k-born', '1990-05-01'); g.tap('#kf .main'); g.wait_for_timeout(100); assert row()['only_for'] == 'Ben' and row()['born'] == '1990-05-01' and len(row()['facts']) == 3
    # gift ideas: three occasions always there, and the birthday ones are the same list as on the Birthdays page
    g.tap('[data-a=newfact][data-i=Birthday]'); assert g.inner_text('#f-h') == 'Birthday' and not g.locator('#f-k').is_visible() and not g.locator('#f-s').is_visible(); g.fill('#f-v', 'Pottery class\nA scarf'); g.tap('#ff .main'); g.wait_for_timeout(100)
    g.tap('[data-a=newfact][data-i^=Valentine]'); g.fill('#f-v', 'Picnic'); g.tap('#ff .main'); g.wait_for_timeout(100)
    g.tap('[data-a=newfact][data-d="Gift ideas"]:has-text("Another")'); assert g.locator('#f-k').is_visible(); g.fill('#f-k', 'Christmas'); g.fill('#f-v', 'Slippers'); g.tap('#ff .main'); g.wait_for_timeout(100)
    assert g.locator('.fs:has-text("Gift ideas") .fl > button > span').all_inner_texts() == ['Birthday', 'Valentine’s Day', 'Anniversary', 'Christmas'] and 'A scarf' in g.inner_text('#main') and fits(g)
    if SHOTS: g.wait_for_timeout(7500); g.screenshot(path=f'{SHOTS}/profile-gifts.png', full_page=True)
    g.click('#home'); g.tap('section[aria-label=Birthdays] [data-a=page] >> nth=0'); card = g.locator('.cards .bc:has-text("Bridget")'); assert card.count() == 1 and 'Pottery class' in card.inner_text() and 'only you can see this' in card.inner_text() and 'Picnic' not in card.inner_text()
    if SHOTS: card.scroll_into_view_if_needed(); g.screenshot(path=f'{SHOTS}/profile-birthdays.png')
    card.tap(); assert not g.locator('#b-del').is_visible(); g.fill('#b-ideas', 'Pottery class\nConcert <b>tickets</b>'); g.tap('#bf .main'); g.wait_for_timeout(100)
    got = [(f['s'], f['k'], f['v']) for f in row()['facts'] if f['s'] == 'Gift ideas']; assert got == [('Gift ideas', 'Birthday', 'Pottery class\nConcert <b>tickets</b>'), ('Gift ideas', 'Valentine’s Day', 'Picnic'), ('Gift ideas', 'Christmas', 'Slippers')], got
    assert "Concert <b>tickets</b>" in g.inner_text(".cards")
    assert row()['only_for'] == 'Ben' and not [r for r in rows(g, 'birthdays') if 'Bridget' in r['name']]
    # never offered as someone an event is about, even with the name in the title
    g.evaluate(answers([item('job', 'Ring Bridget')])); add(g, 'ring'); g.wait_for_selector('#chk[open]'); assert 'about' not in g.inner_text('#c-list'); g.tap('#c-list [data-a=fix]'); assert g.locator('#e-kids button').count() == 3
    assert not g.problems, g.problems

def coming(b):
    # Coming up holds only what they mark important, and Looking forward only what they're looking forward to
    g = ready(open_page(b)); tile = lambda n: g.inner_text(f'section[aria-label="{n}"]'); row = lambda t: next(r for r in rows(g, 'items') if r['title'] == t)
    names = lambda n: [t.split('\n')[0] for t in g.locator(f'section[aria-label="{n}"] .count button > span:last-child').all_inner_texts()]
    assert names('Coming up') == ['Juno starts preschool', 'Robin starts Year 1'] and 'No date yet' in tile('Coming up'), names('Coming up')
    assert names('Looking forward') == ['Birthday party', 'Beach house weekend', 'Easter camping', 'Cousins come to stay']
    # from the calendar with one tap, and undo; weekly things aren't offered
    g.tap('section[aria-label="Coming up"] [data-a=page]'); assert g.evaluate('location.hash') == '#coming' and '0 of 1 jobs done. Next: Buy a sun hat' in tile('Coming up')
    also = g.inner_text('.also'); assert 'Dinner with Sam' in also and 'Birthday party' in also and 'Swimming' not in also and 'preschool' not in also
    g.tap('.also .jr:has-text("Dinner with Sam") .side'); g.wait_for_timeout(100); assert row('Dinner with Sam')['important'] and 'Dinner with Sam' in g.inner_text('.cards') and 'Dinner with Sam' not in g.inner_text('.also')
    g.tap('#toast button'); g.wait_for_timeout(100); assert not row('Dinner with Sam')['important'] and 'Dinner with Sam' in g.inner_text('.also')
    # added on its own, with no day yet, then a job for it
    g.tap('[data-a=newkey]'); assert g.is_checked('#e-important') and not g.is_checked('#e-big'); g.fill('#e-title', 'First day of big school'); g.tap('#ed .main'); g.wait_for_timeout(100)
    r = row('First day of big school'); assert r['important'] and not r['big'] and r['on_date'] is None and fits(g)
    g.tap('.cards button:has-text("big school")'); g.fill('#p-new', 'Order the uniform'); g.tap('#p-add button'); g.wait_for_timeout(100); assert row('Order the uniform')['part_of'] == r['id']; g.tap('#p-close')
    # one thing can be in both, and unticking takes it out
    g.tap('.cards button:has-text("preschool")'); g.tap('#p-edit'); g.check('#e-big'); g.tap('#ed .main'); g.wait_for_timeout(100); g.click('#home'); assert 'Juno starts preschool' in tile('Coming up') and 'Juno starts preschool' in tile('Looking forward')
    g.tap('section[aria-label="Coming up"] .count button:has-text("preschool")'); g.tap('#p-edit'); g.uncheck('#e-important'); g.tap('#ed .main'); g.wait_for_timeout(100); assert 'preschool' not in tile('Coming up') and 'preschool' in tile('Looking forward')
    # the check screen keeps the tick
    g.evaluate(answers([item('event', 'Juno’s first swim', date='2027-03-01')])); add(g, 'first swim'); g.wait_for_selector('#chk[open]'); g.tap('#c-list [data-a=fix]'); g.check('#e-important'); g.tap('#ed .main'); assert 'In Coming up' in g.inner_text('#c-list'); g.tap('#c-save'); g.wait_for_timeout(150); assert row('Juno’s first swim')['important']
    assert not g.problems, g.problems

def events(b):
    # other events on the Birthdays page: the worked-out days and their own, with ideas for both to see and secret ones
    go = lambda g: (g.tap('section[aria-label=Birthdays] [data-a=page] >> nth=0'), g.wait_for_timeout(60)); g = ready(open_page(b)); go(g)
    card = lambda n: g.locator(f'[data-a=occ].bc:has-text("{n}")'); row = lambda i: next((r for r in rows(g, 'occasions') if r['id'] == i), None); names = lambda: g.locator('[data-a=occ].bc .bn').all_inner_texts()
    assert names() == ['UK Mother’s Day', 'A friend’s wedding', 'Australian Mother’s Day', 'UK Father’s Day', 'Australian Father’s Day'] and 'Sun 7 Mar' in card('UK Mother').inner_text() and 'Flowers by post' in card('UK Mother').inner_text(), names()
    # ideas for one of the days: its name and date can't be changed, and secret ones are kept in a row of their own
    card('Australian Mother').tap(); assert not g.locator('#v-name').is_visible() and not g.locator('#v-date').is_visible() and not g.locator('#v-del').is_visible() and cursor(g) == ''
    g.fill('#v-ideas', 'Brunch'); g.fill('#v-secret', 'A necklace\nSpa day'); g.tap('#vf .main'); g.wait_for_timeout(100); assert not is_open(g, 'occd')
    assert (row('au-mothers')['ideas'], row('au-mothers')['only_for']) == ('Brunch', None) and (row('au-mothers:Ben')['ideas'], row('au-mothers:Ben')['only_for']) == ('A necklace\nSpa day', 'Ben')
    text = card('Australian Mother').inner_text(); assert 'Brunch' in text and 'Only you can see' in text and 'A necklace' in text
    if SHOTS: g.wait_for_timeout(7500); g.screenshot(path=f'{SHOTS}/events-phone.png', full_page=True)
    card('Australian Mother').tap(); g.fill('#v-ideas', 'Brunch out'); g.tap('#vf .main'); g.wait_for_timeout(100); assert row('au-mothers')['ideas'] == 'Brunch out'; g.tap('#toast button'); g.wait_for_timeout(100); assert row('au-mothers')['ideas'] == 'Brunch' and row('au-mothers:Ben')
    if SHOTS:
        g.tap('.addocc button'); g.fill('#v-name', 'A cousin’s wedding'); g.fill('#v-date', '2027-10-09'); g.fill('#v-ideas', 'Vase\nGift voucher'); g.evaluate('document.activeElement.blur()'); g.wait_for_timeout(500); g.screenshot(path=f'{SHOTS}/event-form.png'); g.tap('#v-cancel')
    # their own: a day that's gone is refused unless it's every year
    g.tap('.addocc button'); g.fill('#v-name', 'Wedding anniversary'); g.fill('#v-date', '2020-03-01'); g.tap('#vf .main'); assert 'has gone' in g.inner_text('#v-bad') and is_open(g, 'occd')
    g.check('#v-year'); g.tap('#vf .main'); g.wait_for_timeout(100); assert names()[0] == 'Wedding anniversary' and 'Mon 1 Mar' in card('Wedding anniversary').inner_text() and fits(g)
    # change, delete and undo, taking the secret ideas along
    card('A friend').tap(); g.fill('#v-secret', 'Weekend away'); g.tap('#vf .main'); g.wait_for_timeout(100); assert row('oc1')['ideas'] == 'Picnic basket' and row('oc1:Ben')['ideas'] == 'Weekend away'
    card('A friend').tap(); g.tap('#v-del'); g.wait_for_timeout(100); assert not row('oc1') and not row('oc1:Ben') and card('A friend').count() == 0; g.tap('#toast button'); g.wait_for_timeout(100); assert row('oc1') and 'Weekend away' in card('A friend').inner_text()
    # no date yet, and when the app can't tell who is signed in there's no secret box
    g.tap('.addocc button'); g.fill('#v-name', 'Christening'); g.fill('#v-secret', '<b>Cup</b>'); g.tap('#vf .main'); g.wait_for_timeout(100); assert names()[-1] == 'Christening' and 'No date yet' in card('Christening').inner_text() and '<b>Cup</b>' in card('Christening').inner_text()
    h = ready(open_page(b, fake=FAKE.replace("self.__me||'Ben'", 'null'))); go(h); h.tap('[data-a=occ].bc >> nth=0'); assert not h.locator('#v-secret').is_visible()
    assert not g.problems and not h.problems, g.problems

def into_job(b):
    # an event becomes a job with one tick, and can go back
    g = ready(open_page(b)); row = lambda i: next(r for r in rows(g, 'items') if r['id'] == i); tid = lambda t: next(r['id'] for r in rows(g, 'items') if r['title'] == t)
    i = tid('Playdate at the park'); g.tap(f'.day [data-a=open][data-i={i}]'); assert not g.is_checked('#e-job') and g.locator('#il').is_visible() and not g.locator('#fl').is_visible()
    if SHOTS: g.wait_for_timeout(500); g.screenshot(path=f'{SHOTS}/into-job-before.png')
    g.tap('#e-job'); assert g.locator('#fl').is_visible() and not g.locator('#il').is_visible()
    if SHOTS: g.screenshot(path=f'{SHOTS}/into-job-ticked.png')
    g.tap('#ed .main'); g.wait_for_timeout(100); r = row(i); assert (r['kind'], r['who'], r['on_date'], r['start_time'][:5]) == ('job', 'Bridget', '2026-12-31', '10:00') and g.inner_text('#toast span') == 'Now a job: Playdate at the park'
    if SHOTS: g.evaluate("i=>document.querySelector(`.day [data-a=tick][data-i=${i}]`).scrollIntoView({block:'center'})", i); g.wait_for_timeout(500); g.screenshot(path=f'{SHOTS}/into-job-after.png')
    g.tap(f'.day [data-a=tick][data-i={i}]'); g.wait_for_timeout(100); assert row(i)['done_at']; g.tap('#toast button'); g.wait_for_timeout(100)
    g.tap(f'.day [data-a=open][data-i={i}]'); g.tap('#e-job'); g.tap('#ed .main'); g.wait_for_timeout(100); assert row(i)['kind'] == 'event' and g.locator(f'.day [data-a=tick][data-i={i}]').count() == 0
    # a repeating one keeps repeating, and ticks off one day at a time
    i = tid('Recorder lesson'); g.tap(f'.day [data-a=open][data-i={i}]'); g.tap('#e-job'); g.tap('#ed .main'); g.wait_for_timeout(100); g.tap(f'.day [data-a=tick][data-i={i}]'); g.wait_for_timeout(100); r = row(i); assert r['repeats'] == '7' and r['done_on'] == [TODAY] and not r['done_at']
    # one that's being looked forward to, over several days: leaves that list, sits on its first day, and undo brings all of it back
    g.tap('section[aria-label="Looking forward"] button:has-text("Beach house")'); g.tap('#p-edit'); g.tap('#e-job'); g.tap('#ed .main'); g.wait_for_timeout(100); r = row('bh'); assert r['kind'] == 'job' and not r['big'] and r['until'] is None and 'Beach house' not in g.inner_text('section[aria-label="Looking forward"]')
    g.tap('#toast button'); g.wait_for_timeout(100); r = row('bh'); assert r['kind'] == 'event' and r['big'] and r['until'] and not g.problems, g.problems

def carry(b):
    # jobs not done on their day move to today, once each, and say when they were due
    f = FAKE.replace("it('School shoes'", "it('Post the parcel','job','Ben',k(-2)),it('Water the ferns','job','',k(-15),null,null,{repeats:'7'}),it('Old lunch','event','',k(-1)),it('School shoes'", 1)
    g = ready(open_page(b, fake=f)); tid = lambda t: next(r['id'] for r in rows(g, 'items') if r['title'] == t); row = lambda i: next(r for r in rows(g, 'items') if r['id'] == i); now = g.locator('.p-home .day.now')
    p, w = tid('Post the parcel'), tid('Water the ferns'); text = now.inner_text(); assert 'Was due Sun 27 Dec' in text and 'Was due Mon 28 Dec' in text and 'Old lunch' not in text
    assert now.locator(f'[data-a=tick][data-i={p}]').count() == 1 and now.locator(f'[data-a=tick][data-i={w}]').count() == 1 and fits(g)
    jobs = g.locator('section[aria-label="Jobs"]'); assert jobs.locator(f'[data-a=tick][data-i={w}]').count() == 1 and 'Was due Mon 28 Dec' in jobs.inner_text()
    if SHOTS: g.wait_for_timeout(400); g.screenshot(path=f'{SHOTS}/carry.png')
    g.tap('.p-home .nav [data-d="-1"]'); g.wait_for_timeout(100); assert 'Post the parcel' not in g.inner_text('.p-home .week'); g.tap('.p-home .nav [data-d="0"]'); g.wait_for_timeout(100)  # gone from its old day
    now.locator(f'[data-a=tick][data-i={p}]').tap(); g.wait_for_timeout(100); assert row(p)['done_at'] and row(p)['on_date'] == '2026-12-27' and now.locator(f'.done [data-a=tick][data-i={p}]').count() == 1
    now.locator(f'[data-a=tick][data-i={w}]').tap(); g.wait_for_timeout(100); assert row(w)['done_on'] == ['2026-12-28'] and now.locator(f'[data-i={w}]').count() == 0  # counts for the day it was for
    g.tap('#toast button'); g.wait_for_timeout(100); assert now.locator(f'[data-a=tick][data-i={w}]').count() == 1 and not g.problems, g.problems

def birthdays(b):
    g = ready(open_page(b)); kid = lambda i: next(r for r in rows(g, 'kids') if r['id'] == i); one = lambda n: next((r for r in rows(g, 'birthdays') if r['name'] == n), None); card = lambda n: g.locator(f'.cards .bc:has-text("{n}")')
    assert g.locator('section[aria-label=Birthdays] .count button').count() == 3 and 'Robin' in g.inner_text('section[aria-label=Birthdays]')
    g.tap('section[aria-label=Birthdays] [data-a=page] >> nth=0'); g.wait_for_timeout(60); assert g.locator('.cards >> nth=0').locator('.bc').count() == 6 and fits(g)
    order = [r['next'] for r in g.evaluate("(async()=>{const s=supabase.createClient();return people((await s.from('kids').select().range()).data,(await s.from('birthdays').select().range()).data,'2026-12-29')})()")]; assert order == sorted(order)
    assert 'Turning 7' in card('Robin').inner_text() and 'A book about whales' in card('Robin').inner_text() and 'Turning' not in card('Sam').inner_text() and 'Turning' in card('Nana').inner_text()
    # a child's date and ideas live on the child, so they're never typed twice
    card('Robin').tap(); assert not g.locator('#b-name').is_visible() and not g.locator('#b-del').is_visible() and cursor(g) == ''; was = kid('c1')
    g.fill('#b-ideas', 'Roller skates\nA <b>kite</b>'); g.tap('#bf .main'); g.wait_for_timeout(100); assert 'A <b>kite</b>' in card('Robin').inner_text()
    now = kid('c1'); assert now['born'] == was['born'] and [f['k'] for f in now['facts']] == [f['k'] for f in was['facts']] and now['facts'][-1]['v'] == 'Roller skates\nA <b>kite</b>'
    g.tap('#toast button'); g.wait_for_timeout(100); assert kid('c1')['facts'] == was['facts']
    # someone new without the year, checked for silly dates, then changed, deleted and brought back
    g.tap('.top [data-a=birth]'); g.fill('#b-name', 'Uncle Example'); g.fill('#b-day', '9'); g.select_option('#b-month', '3'); g.fill('#b-ideas', 'Coffee beans\nGardening gloves')
    if SHOTS: g.screenshot(path=f'{SHOTS}/birthday-form.png')
    g.fill('#b-ideas', ''); g.fill('#b-day', '31'); g.select_option('#b-month', '2'); g.tap('#bf .main'); assert 'go together' in g.inner_text('#b-bad') and one('Uncle Example') is None
    g.fill('#b-day', '29'); g.tap('#bf .main'); g.wait_for_timeout(100); r = one('Uncle Example'); assert (r['born'], r['year_known']) == ('2000-02-29', False) and 'Mon 1 Mar' in card('Uncle Example').inner_text()
    card('Uncle Example').tap(); assert g.input_value('#b-year') == ''; g.fill('#b-year', '2028'); g.tap('#bf .main'); assert 'hasn’t happened' in g.inner_text('#b-bad'); g.fill('#b-year', '1980'); g.tap('#bf .main'); g.wait_for_timeout(100); assert 'Turning 47' in card('Uncle Example').inner_text()
    card('Uncle Example').tap(); g.tap('#b-del'); g.wait_for_timeout(100); assert one('Uncle Example') is None; g.tap('#toast button'); g.wait_for_timeout(100); assert one('Uncle Example')['year_known']
    # just ideas, no date
    g.tap('.top [data-a=birth]'); g.fill('#b-name', 'New neighbour'); g.fill('#b-ideas', 'Plant'); g.tap('#bf .main'); g.wait_for_timeout(100); assert one('New neighbour')['born'] is None and 'No birthday yet' in card('New neighbour').inner_text() and fits(g)
    # the database refuses your own entry, and the app says why
    g.evaluate("self.__refuse='42501'"); g.tap('.top [data-a=birth]'); g.fill('#b-name', 'Ben'); g.tap('#bf .main'); g.wait_for_timeout(100); assert 'surprise' in g.inner_text('#toast') and one('Ben') is None
    assert not g.problems, g.problems

def private(b):
    # "Only I can see this" on jobs and events. The database's side is in tests/private-database.mjs
    g = ready(open_page(b)); row = lambda t: next(r for r in rows(g, 'items') if r['title'] == t); tid = lambda t: row(t)['id']; body = lambda: g.inner_text('#main')
    assert g.locator('#people,[data-a=person]').count() == 0 and 'Return gym clothes' in body() and 'Playdate at the park' in body()  # everyone's things, no menu
    i = tid('Playdate at the park'); card = f'.day [data-a=open][data-i={i}]'; g.tap(card); assert not g.is_checked('#e-only') and g.locator('#e-who').is_visible()
    g.check('#e-only'); assert not g.locator('#e-who').is_visible()
    if SHOTS: g.wait_for_timeout(400); g.screenshot(path=f'{SHOTS}/private-tick.png')
    g.tap('#ed .main'); g.wait_for_timeout(100); r = row('Playdate at the park'); assert (r['only_for'], r['who']) == ('Ben', 'Ben') and 'Only you' in g.inner_text(card) and g.inner_text('#toast span') == 'Only you can see it now: Playdate at the park'
    g.tap('#toast button'); g.wait_for_timeout(100); r = row('Playdate at the park'); assert (r['only_for'], r['who']) == (None, 'Bridget') and 'Only you' not in g.inner_text(card)
    # a job: no "who" button to share it by accident, and ticking it off keeps it private
    g.tap('.jr .name:has-text("Sort January care")'); g.check('#e-only'); g.tap('#ed .main'); g.wait_for_timeout(100); j = tid('Sort January care')
    assert g.locator(f'[data-a=who][data-i={j}]').count() == 0 and 'Only you' in g.inner_text('section[aria-label=Jobs]')
    if SHOTS: g.locator('section[aria-label=Jobs]').scroll_into_view_if_needed(); g.wait_for_timeout(300); g.screenshot(path=f'{SHOTS}/private-jobs.png'); g.evaluate('scrollTo(0,0)')
    g.locator(f'[data-a=tick][data-i={j}]').first.tap(); g.wait_for_timeout(100); assert row('Sort January care')['only_for'] == 'Ben' and row('Sort January care')['done_at']
    # an event with jobs takes them with it, new jobs for it are private too, and undo puts back only what changed
    g.tap('section[aria-label="Looking forward"] button:has-text("Birthday party")'); g.tap('#p-edit'); g.check('#e-only'); g.tap('#ed .main'); g.wait_for_timeout(150)
    jobs = lambda: {r['title']: r['only_for'] for r in rows(g, 'items') if r['part_of'] == 'bp'}; assert set(jobs().values()) == {'Ben'} and len(jobs()) == 3
    g.tap('#toast button'); g.wait_for_timeout(200); assert set(jobs().values()) == {None} and row('Birthday party')['only_for'] is None and row('Order the cake')['who'] == 'Bridget'
    g.tap('section[aria-label="Looking forward"] button:has-text("Birthday party")'); g.tap('#p-edit'); g.check('#e-only'); g.tap('#ed .main'); g.wait_for_timeout(150)
    g.tap('section[aria-label="Looking forward"] button:has-text("Birthday party")'); g.fill('#p-new', 'Hide the present'); g.tap('#p-add button'); g.wait_for_timeout(100); assert row('Hide the present')['only_for'] == 'Ben'; g.tap('#p-close')
    # added from the bar: ticked on the check screen
    g.evaluate(answers([item('job', 'Book the surprise')])); add(g, 'surprise'); g.wait_for_selector('#chk[open]'); g.tap('#c-list [data-a=fix]'); g.check('#e-only'); g.tap('#ed .main'); assert 'Only you can see this' in g.inner_text('#c-list') and g.locator('#c-list [data-a=dwho]').count() == 0
    if SHOTS: g.screenshot(path=f'{SHOTS}/private-check.png')
    g.tap('#c-save'); g.wait_for_timeout(150); assert row('Book the surprise')['only_for'] == 'Ben'
    # a screen that's behind can't share something the other device just made private
    g.evaluate("i=>{const c=supabase.createClient();return c.from('items').upsert({id:i,only_for:'Ben'})}", tid('School shoes')); g.locator('.jr:has-text("School shoes") [data-a=who]').tap(); g.wait_for_timeout(100); assert row('School shoes')['only_for'] == 'Ben' and row('School shoes')['who'] == 'Ben'
    # on Bridget's sign-in the tick puts their name on it, and a sign-in the app can't name isn't offered it
    g.click('[data-a=mode][data-d=month]'); g.wait_for_timeout(60); assert fits(g) and not g.problems, g.problems
    g = ready(open_page(b, before="self.__me='Bridget';")); g.tap('.jr .name:has-text("Sort January care")'); g.check('#e-only'); g.tap('#ed .main'); g.wait_for_timeout(100); assert next(r for r in rows(g, 'items') if r['title'] == 'Sort January care')['only_for'] == 'Bridget'
    g = ready(open_page(b, fake=FAKE.replace("self.__me||'Ben':", "null:"))); g.tap('.jr .name:has-text("Sort January care")'); assert not g.locator('#e-only').is_visible() and not g.problems, g.problems

def spending(b):
    g = ready(open_page(b)); tile = g.inner_text('section[aria-label="Money"]'); assert '2 running ahead' in tile and 'last year' not in tile, tile
    g.locator('[data-a=page][data-d=money]').first.click(); g.wait_for_timeout(80); d, n = (g.inner_text(f'section[aria-label="{x}"]') for x in ('Discretionary', 'Non-discretionary'))
    m = g.inner_text('.money'); assert m.index('In the bank') < m.index('The last high point was') < m.index('$125,700 spent since 1 January') < m.index('budgets are running ahead') and m.count('In the bank') == 1, m[:900]
    assert '$2,720 less than last year and $6,400 more than the year before' in ' '.join(g.inner_text('.sofar').split()) and g.locator('.sofar li').count() == 3, g.inner_text('.sofar')
    dots = g.locator('.plot .top').count(); assert dots in (12, 13) and g.locator('.bank details li').count() == dots and 'than' in g.inner_text('.high')
    box = g.locator('.plot .top').nth(5).bounding_box(); g.mouse.move(box['x'] + 5, box['y'] + 5); assert 'high point' in g.inner_text('.bank .tip') and 'than' in g.inner_text('.bank .tip'), g.inner_text('.bank .tip'); g.mouse.move(5, 5)
    assert g.evaluate("(()=>{const b=document.querySelector('.bank svg').getBoundingClientRect(),t=[...document.querySelectorAll('.bank svg text')].map(e=>e.getBoundingClientRect());return t.every(r=>r.left>=b.left-1&&r.right<=b.right+1)&&t.every((r,i)=>t.every((q,j)=>i>=j||r.right<=q.left||q.right<=r.left||r.bottom<=q.top+4||q.bottom<=r.top+4))})()")
    if SHOTS: g.screenshot(path=f'{SHOTS}/money-top.png', full_page=True)
    g.tap('[data-a=july][data-d="1"]'); g.wait_for_timeout(60); assert '$61,200 spent since 1 July' in g.inner_text('.sofar'); g.tap('[data-a=july][data-d=""]'); g.wait_for_timeout(60)
    assert 'This week, Monday to Sunday' in d and d.index('This week') < d.index('This month') < d.index('These 3 months') < d.index('This year'), d
    assert '$38 of $114' in d and '$76 left' in d and '$58 less than last year by now' in d and '$24 of this was carried over' in d and '$30 over' in d, d
    assert 'Groceries' in n and 'Clothing' in n and 'Gifts' not in n and n.index('Clothing') < n.index('No budget set') < n.index('Mortgage'), n
    assert d.count('On track') == 3 and d.count('A little ahead') == 1 and d.count('Over budget') == 1 and 'Budget to today: $33' in d, d  # two days into a week
    assert g.locator('section[aria-label="Non-discretionary"] .pr').count() == 4 and 'Budget to today' not in n[n.index('No budget set'):], n
    assert '$90 more to count, shared out to 14 February' in n and n.count('more to count') == 1, n
    assert 'Mortgage' in n and 'Last year by now: $4,200' in n and '$300 more' in n and '$130 less' in n, n
    assert '2 of your 8 budgets are running ahead' in g.inner_text('.say >> nth=1') and g.locator('text=Set targets').count() == 0 and fits(g)
    g.tap('section[aria-label="Money"] [data-a=hide]'); g.wait_for_timeout(60); assert '$' not in g.inner_text('section[aria-label="Money"]'); g.tap('section[aria-label="Money"] [data-a=hide]')
    # tap a category for its payments, dearest first, and move one
    g.evaluate("""()=>{const all=[{id:71,payee:'Corner Market',date:'2027-01-03',amount:212.4,cat:2},{id:72,payee:'Bulk Foods Made-up',date:'2027-01-02',amount:120,cat:2,counted:30,over:{id:9,n:4,unit:'week'}},{id:73,payee:'Toy <b>Shop</b>',date:'2027-01-04',amount:45.5,cat:2},{id:74,payee:'Corner Market',date:'2027-01-05',amount:-8,cat:2}];self.__asked=[];
      const places=[[2,'Groceries','Essentials'],[3,'Gifts','Discretionary'],[4,'Fun and games','Discretionary'],[5,'Household','Essentials']].map(([id,name,group])=>({id,name,group}));
      self.__fn=b=>{__asked.push(b);if(self.__down)return{data:{ok:false,reason:'busy'}};if(b.move){all.find(p=>p.id===b.move.id).cat=b.move.to;return{data:{ok:true,...(b.move.rule?{rule:self.__rule||{is:'made'}}:{})}}}return{data:{ok:true,places,payments:all.filter(p=>p.cat===2).map(p=>({...p}))}}}}""")
    snap = lambda n: SHOTS and (n == 'move' or row.evaluate('e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-120)'), g.screenshot(path=f'{SHOTS}/payments-{n}.png'))
    row = g.locator('[data-a=pays][data-d="Essentials|Groceries"]'); got = g.locator('.pays [data-a=pay]')
    g.evaluate('self.__down=1'); row.click(); g.wait_for_timeout(60); assert 'Couldn’t get the payments' in g.inner_text('.pays')
    g.evaluate('self.__down=0'); g.tap('[data-a=again]'); g.wait_for_timeout(60); assert g.evaluate("__asked.at(-1).name+__asked.at(-1).group+(__to==='payments')") == 'GroceriesEssentialstrue'
    t = got.all_inner_texts(); assert len(t) == 4 and '$212.40' in t[0] and 'Shared over 4 weeks, $30.00 counted so far' in t[1] and 'Toy <b>Shop</b>' in t[2] and '$8.00 back' in t[3], t
    assert row.get_attribute('aria-expanded') == 'true' and min(x['height'] for x in (got.nth(i).bounding_box() for i in range(4))) >= 44 and fits(g); snap('list')
    assert g.evaluate("[...document.querySelectorAll('.pays li b')].every(b=>b.scrollWidth<=b.clientWidth+1)")
    got.nth(2).tap(); g.wait_for_timeout(60); assert g.input_value('#a-to') == '2' and g.locator('#a-to option').count() == 4 and '$45.50' in g.inner_text('#a-when'); snap('move')
    g.select_option('#a-to', label='Gifts'); g.evaluate('self.__down=1'); g.tap('#a-save'); g.wait_for_timeout(60); assert 'didn’t move' in g.inner_text('#payd') and got.count() == 4
    g.evaluate('self.__down=0'); g.tap('#a-save'); g.wait_for_timeout(60); assert not g.is_visible('#payd') and got.count() == 3 and 'to Gifts' in g.inner_text('#toast') and g.evaluate('__asked.filter(b=>b.move).at(-1).move') == {'id': 73, 'to': 3}
    g.tap('#toast button'); g.wait_for_timeout(80); assert got.count() == 4 and g.evaluate('__asked.filter(b=>b.move).at(-1).move.to') == 2
    # share one over some months, change one already shared, and put it back
    undo = lambda: (g.tap('#toast button'), g.wait_for_timeout(80)); sent = lambda: g.evaluate('[__shared.p_tx,__shared.p_n,__shared.p_unit,__shared.p_id]')
    got.nth(0).tap(); g.wait_for_timeout(60); assert not g.is_visible('#a-n') and not g.is_visible('#a-rule'); g.select_option('#a-unit', 'month'); g.fill('#a-n', '30'); assert '1 to 24 months' in g.inner_text('#a-hint'); g.tap('#a-save'); assert g.is_visible('#payd')
    g.fill('#a-n', '4'); assert 'About $53.10 a month in your budgets, from 1 January to 30 April' in g.inner_text('#a-hint'), g.inner_text('#a-hint'); assert g.evaluate("(s=>{const c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(s).font;return c.measureText(s.selectedOptions[0].text).width<s.clientWidth-40})(document.querySelector('#a-unit'))"); g.wait_for_timeout(SHOTS and 900 or 0); snap('share')
    g.tap('#a-save'); g.wait_for_timeout(80); assert sent() == [71, 4, 'month', None] and not g.is_visible('#payd') and 'now counts over 4 months' in g.inner_text('#toast') and got.count() == 4; undo(); assert sent() == [71, None, None, None]
    got.nth(1).tap(); g.wait_for_timeout(60); assert g.input_value('#a-n') == '4' and g.input_value('#a-unit') == 'week'; g.select_option('#a-unit', ''); g.tap('#a-save'); g.wait_for_timeout(80); assert sent() == [72, None, None, 9] and 'all at once' in g.inner_text('#toast'); undo(); assert sent() == [72, 4, 'week', None]
    got.nth(3).tap(); g.wait_for_timeout(60); assert not g.is_visible('#a-unit'); g.tap('#a-close')  # a refund can't be shared
    # a move that becomes a rule, and one PocketSmith already has a rule for
    got.nth(0).tap(); g.wait_for_timeout(60); g.select_option('#a-to', label='Gifts'); assert not g.is_visible('#a-words'); g.tap('#a-rule'); assert g.input_value('#a-words') == 'Corner Market'; g.wait_for_timeout(SHOTS and 900 or 0); snap('rule')
    g.fill('#a-words', 'x'); g.tap('#a-save'); assert 'Type a few letters' in g.inner_text('#a-bad'); g.fill('#a-words', 'Corner'); g.tap('#a-save'); g.wait_for_timeout(80); assert g.evaluate('__asked.filter(b=>b.move).at(-1).move.rule') == 'Corner' and 'Later ones will go there too' in g.inner_text('#toast'); undo(); assert got.count() == 4 and 'rule is still in PocketSmith' in g.inner_text('#toast')
    g.evaluate("self.__rule={is:'taken',words:'CORNER <MARKET>',name:'Household'}"); got.nth(0).tap(); g.wait_for_timeout(60); g.select_option('#a-to', label='Gifts'); g.tap('#a-rule'); g.tap('#a-save'); g.wait_for_timeout(80)
    assert '“CORNER <MARKET>”, that sends these to Household' in g.inner_text('#payd') and not g.is_visible('#a-save') and not g.is_visible('#a-to') and g.inner_text('#a-close') == 'Close'; g.tap('#a-close'); undo(); assert got.count() == 4
    g.evaluate("document.querySelector('#toast').hidden=true"); g.set_viewport_size({'width': 1366, 'height': 1024}); g.wait_for_timeout(80); assert fits(g); snap('wall'); SHOTS and g.screenshot(path=f'{SHOTS}/money-top-wall.png', full_page=True)
    row.click(); g.wait_for_timeout(40); assert g.locator('.pays:not(.rl)').count() == 0 and not g.problems, g.problems
    # a summary from before the budgets were read
    g = ready(open_page(b, fake=FAKE.replace(' track:[[', ' old:[[').replace(' days:', ' oldDays:').replace(' sofar:', ' oldSofar:'))); g.locator('[data-a=page][data-d=money]').first.click(); g.wait_for_timeout(60); assert 'Budgets will show after' in g.inner_text('.money') and g.locator('[data-plot=cash] .ln').count() == 1 and 'the year before' not in g.inner_text('.sofar') and not g.problems, g.problems

def receipts(b):
    g = ready(open_page(b)); g.locator('[data-a=page][data-d=money]').first.click(); g.wait_for_selector('.bought .bts'); sec, lst = g.locator('section[aria-label="What you bought"]'), g.locator('section[aria-label="Receipts"]')
    snap = lambda n, el=None: SHOTS and ((el.scroll_into_view_if_needed(), el.evaluate('e=>scrollTo(0,e.getBoundingClientRect().top+scrollY-12)')) if el else None, g.screenshot(path=f'{SHOTS}/receipts-{n}.png'))
    types = lambda: g.locator('[data-a=btype] b').all_inner_texts(); assert types()[0] == 'Clothes and shoes' and '$81.00 in all' in sec.inner_text(), sec.inner_text()
    g.tap('[data-a=btype][data-d="Dairy and eggs"]'); g.tap('[data-a=bitem]:has-text("Full cream milk")'); t = sec.inner_text(); assert '2 times' in t and '2 of them, 2L' in t and '$10.40' in t and 'Aldi' not in t and fits(g), t; snap('bought', sec)
    g.tap('[data-a=bspan][data-d="28"]'); assert 'Cheddar' not in sec.inner_text(); g.tap('[data-a=bspan][data-d="365"]'); assert '3 times' in sec.inner_text()
    # searching finds items, types and shops, and a refresh doesn't take the words or the keyboard away
    g.tap('#bfind'); g.keyboard.type('target'); assert types() == ['Clothes and shoes', 'Toys and books'] and 'Picture book' in sec.inner_text() and cursor(g) == 'bfind'
    g.evaluate("window.dispatchEvent(new PopStateEvent('x'))"); g.fill('#bfind', 'zzz'); assert 'Nothing on your receipts' in sec.inner_text(); g.fill('#bfind', ''); g.evaluate('document.activeElement.blur()')
    # from a payment: read the photo, fix one thing, save, and the payment says so
    g.evaluate("""()=>{self.__fn=b=>{if(b.images)return{data:self.__bad?{ok:false,reason:'limit'}:{ok:true,receipt:{shop:'Corner Market',date:'2026-12-28',total:21.5,note:'',items:[['Sourdough','700g',1,8,'Bakery'],['Dark <b>chocolate</b>','180g',2,9,'Snacks and sweets'],['Limes','',4,3,'Fruit and veg']].map(([name,size,qty,amount,type])=>({name,size,qty,amount,type}))}}};
      return{data:{ok:true,places:[{id:2,name:'Groceries',group:'Essentials'}],payments:[{id:71,payee:'CORNER MARKET 12',date:'2026-12-28',amount:21.5,cat:2},{id:72,payee:'WOOLWORTHS 1234',date:'2026-12-27',amount:33.1,cat:2},{id:73,payee:'Corner Market',date:'2026-12-27',amount:-8,cat:2}]}}}}""")
    g.locator('[data-a=pays][data-d="Essentials|Groceries"]').click(); g.wait_for_timeout(60); pays = g.locator('[data-a=pay]'); t = pays.all_inner_texts(); assert ['Receipt added' in x for x in t] == [False, True, False], t  # matched by shop, amount and day
    pays.nth(2).tap(); assert not g.is_visible('#a-rec'); g.tap('#a-close'); pays.nth(0).tap(); assert g.inner_text('#a-rec') == 'Add a receipt'; g.wait_for_timeout(500); snap('payment'); g.tap('#a-rec'); assert 'CORNER MARKET 12, $21.50' in g.inner_text('#x-for') and not g.is_visible('#x-save')
    pic = dict(name='r.png', mimeType='image/png', buffer=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='))
    g.evaluate('self.__bad=1'); g.set_input_files('#x-file', pic); g.wait_for_timeout(200); assert 'until tomorrow' in g.inner_text('#x-note') and not g.is_visible('#x-save')
    g.evaluate('self.__bad=0'); g.set_input_files('#x-file', pic); g.wait_for_selector('#x-save:visible'); assert g.evaluate("__to==='receipt'&&__sent.images[0].startsWith('/9j/')&&__sent.known.includes('Bananas')")
    assert 'which is $1.50 less than the total' in g.inner_text('#x-sum') and 'Dark <b>chocolate</b>' in g.inner_text('#x-list'); g.evaluate("document.querySelectorAll('#x-list .t')[1].textContent='Dark chocolate'"); snap('check')
    g.tap('[data-a=xedit]:has-text("Limes")'); g.fill('[data-x=amount]', '4.50'); g.select_option('[data-x=type]', 'Pantry'); assert g.inner_text('#x-sum') == ''; g.tap('#x-list .pill:has-text("Done")')
    g.evaluate('self.__refuse="500"'); g.tap('#x-save'); g.wait_for_timeout(80); assert is_open(g, 'rcptd'); g.evaluate('self.__refuse=0'); g.tap('#x-save'); g.wait_for_timeout(80); assert not is_open(g, 'rcptd')
    r = next(r for r in rows(g, 'receipts') if r['shop'] == 'Corner Market'); assert r['payment'] == 71 and r['total'] == 21.5 and r['items'][2]['amount'] == 4.5 and r['items'][2]['type'] == 'Pantry', r
    assert 'Receipt added' in pays.nth(0).inner_text() and 'Corner Market' in lst.inner_text(); pays.nth(0).tap(); assert g.inner_text('#a-rec') == 'See the receipt'; g.tap('#a-rec'); assert g.inner_text('#x-h') == 'Receipt' and not g.is_visible('#x-pics')
    g.tap('#x-del'); g.wait_for_timeout(60); assert len(rows(g, 'receipts')) == 4; g.tap('#toast button'); g.wait_for_timeout(60); assert len(rows(g, 'receipts')) == 5
    # the same one again, without a payment
    g.tap('[data-a=newrcpt]'); g.set_input_files('#x-file', pic); g.wait_for_selector('#x-save:visible'); assert 'already added' in g.inner_text('#x-note'); g.tap('#x-cancel')
    g.evaluate("document.querySelector('#toast').hidden=true"); g.tap('section[aria-label="Money"] [data-a=hide]'); g.wait_for_timeout(40); assert g.locator('.bought').count() == 0; g.tap('section[aria-label="Money"] [data-a=hide]')
    g.set_viewport_size({'width': 1366, 'height': 1024}); g.wait_for_timeout(80); assert fits(g) and not g.problems, g.problems; snap('wall', g.locator('.bought'))
    g = ready(open_page(b, fake=FAKE.replace('db.receipts=[', 'db.receipts=[].map(x=>x)||['))); g.locator('[data-a=page][data-d=money]').first.click(); g.wait_for_timeout(80); assert 'Add a photo of a receipt' in g.inner_text('.bought') and not g.problems, g.problems

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None); bad = 0
    for t in [home, empty, check_screen, twice, shops, order, microphone, passwords, siri, meals, not_needed, usuals, children, profile, coming, birthdays, events, into_job, carry, private, spending, receipts]:
        if ONLY and t.__name__ not in ONLY: continue
        try: t(b); print('ok  ', t.__name__)
        except Exception as e: bad += 1; print('FAIL', t.__name__, '-', type(e).__name__, str(e)[:400], 'line', e.__traceback__.tb_next.tb_lineno)
    b.close()
sys.exit(bool(bad))
