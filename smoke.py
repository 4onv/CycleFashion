"""Run against a clean server without a provider key, using separate browser contexts."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:'+os.getenv('PORT','4178')
shots=os.getenv('CAPTURE')
errors=[]
audits=[]
def audit(t,label):
    assert t.evaluate('document.documentElement.scrollWidth<=innerWidth'),label
    t.evaluate("Promise.allSettled(document.getAnimations().map(a=>a.finished)).then(()=>true)")
    if shots:t.screenshot(path=str(Path(shots)/(label+'.png')))
    if os.getenv('AXE'):
        # Developer CSS/JS audit utility is local, never shipped.
        t.evaluate(Path(os.environ['AXE']).read_text())
        issues=t.evaluate("async()=> (await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa']})).violations.map(v=>[v.id,v.nodes[0].target])")
        print(label,issues)
        audits.extend(issues)
def click(t,selector):
    t.locator(selector).first.click()
def action(t,a):
    click(t,'[data-a="'+a+'"]')
def ready(t,selector):
    t.locator(selector).first.wait_for()
def page(w=1280):
    t=browser.new_page(viewport={'width':w,'height':900},has_touch=w<600,reduced_motion='reduce' if w<600 else 'no-preference')
    t.set_default_timeout(4500)
    t.on('pageerror',lambda exc: errors.append(str(exc)))
    t.goto(base,wait_until='networkidle')
    return t
def practice(w):
    t=page(w)
    audit(t,'front'+str(w))
    print('navigation ms',t.evaluate("performance.getEntriesByType('navigation')[0].loadEventEnd"))
    if w<600:
        assert t.evaluate("getComputedStyle(document.querySelector('#turn .cut')).animationName")=='none'
    t.keyboard.press('Tab')
    assert t.evaluate("document.activeElement.classList.contains('skip')")
    t.evaluate("scrollTo(0,560)")
    t.evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))")
    if w>600:
        assert t.evaluate("Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('#knit')).transform).m41)>30")
        if shots:t.screenshot(path=str(Path(shots)/'scroll.png'))
    t.evaluate("scrollTo(0,0)")
    t.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
    action(t,'next')
    assert 'Saffron' in t.inner_text('.label')
    action(t,'prev')
    action(t,'practice')
    ready(t,'#measure')
    audit(t,'detail'+str(w))
    t.fill('#measure','100')
    assert '10 cm' in t.inner_text('#diff')
    assert 'offline' in t.inner_text('dialog')
    action(t,'preview')
    t.select_option('#build','1.1')
    t.keyboard.press('Escape')
    t.fill('#q','unmatched')
    assert 'No pieces' in t.inner_text('#results')
    t.fill('#q','')
    t.select_option('#size','M')
    assert t.locator('button.line').count()==3
    t.select_option('#size','All sizes')
    audit(t,'rail'+str(w))
    action(t,'detail')
    click(t,'form button')
    ready(t,'[data-a=reserve]')
    assert t.locator('.proposal').count()==2
    assert 'Minimum rating drops' in t.inner_text('#choices')
    audit(t,'match'+str(w))
    click(t,'.explain summary')
    audit(t,'comparison'+str(w))
    action(t,'batch');action(t,'batchGo')
    ready(t,'#clock')
    action(t,'cancel')
    action(t,'release')
    ready(t,'#rate')
    assert 'cancelled' in t.inner_text('main').lower()
    action(t,'Circles')
    action(t,'reserve')
    for who in ['You','Maya','Leo']:
        btn=t.get_by_role('button',name='Confirm as '+who)
        btn.wait_for()
        btn.focus()
        t.keyboard.press('Enter')
        if who!='Leo':action(t,'switch')
    ready(t,'#rate')
    t.locator('#rate').press('End')
    assert '1 possible' in t.inner_text('#estimate')
    audit(t,'complete'+str(w))
    t.reload(wait_until='networkidle')
    action(t,'Closet')
    assert 'Plum hoodie' in t.inner_text('main')
    t.close()
def member(t,who,code=''):
    action(t,'Join room' if code else 'create')
    t.fill('[name=name]',who)
    if code:t.fill('[name=code]',code)
    click(t,'form button')
    ready(t,'input[readonly]')
    result=t.locator('input[readonly]').first.input_value()
    click(t,'dialog [data-a=closet]')
    action(t,'list')
    for k,v in [('name',who+' coat'),('length','65'),('chest','104'),('note','Cotton')]:t.fill('[name='+k+']',v)
    click(t,'form button')
    ready(t,'[data-a=pause]')
    return result
def multi():
    a,b,c=page(),page(390),page()
    code=member(a,'Ada')
    action(a,'edit')
    a.fill('input[name=chest]','107')
    click(a,'form button')
    a.get_by_text('107 × 65',exact=False).wait_for()
    member(b,'Bo',code)
    member(c,'Cia',code)
    def refresh(t):
        t.reload(wait_until='networkidle')
    for t,who in [(a,'Bo'),(b,'Cia'),(c,'Ada')]:
        refresh(t)
        t.get_by_text(who+' coat',exact=True).click()
        click(t,'form button')
        ready(t,'summary')
    refresh(a)
    action(a,'Circles')
    action(a,'reserve')
    ready(a,'#clock')
    for t in [b,c,a]:
        refresh(t)
        action(t,'Circles')
        action(t,'confirm')
        t.get_by_text('Waiting for others.',exact=False).wait_for() if t!=a else ready(t,'#rate')
    for t,who in [(a,'Bo'),(b,'Cia'),(c,'Ada')]:
        refresh(t); action(t,'Closet')
        assert who+' coat' in t.inner_text('main')
        t.close()
    print('3 separate member ownership checks passed')
def service_failure():
    t=page()
    def status(route):
        response=route.fetch()
        state=response.json()
        state['live']=True
        route.fulfill(response=response,json=state)
    attempts=[]
    def unavailable(route):
        attempts.append(route.request.method)
        route.fulfill(status=503,json={'error':'Service unavailable'})
    t.route('**/api/room',status)
    t.route('**/api/credits',lambda route:route.fulfill(json={'ready':True}))
    t.route('**/api/try',unavailable)
    action(t,'practice');action(t,'ai')
    t.set_input_files('input[type=file]','public/CycleFashion.png')
    click(t,'form button')
    assert not attempts
    t.check('dialog input[type=checkbox]')
    click(t,'form button')
    t.get_by_text('Service unavailable',exact=False).wait_for()
    assert attempts==['POST']
    click(t,'dialog [data-a=detail]')
    ready(t,'#measure')
    t.close()
    print('Consent gate and offline recovery passed')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--disable-gpu'])
    for w,h in [(320,720),(390,844),(768,1024),(1280,800),(1440,900)]:
        t=browser.new_page(viewport={'width':w,'height':h},has_touch=w<=390)
        t.on('pageerror',lambda exc: errors.append(str(exc)))
        t.goto(base,wait_until='networkidle')
        t.evaluate('Promise.all(Array.from(document.images,img=>img.decode()))')
        for n,delta in enumerate([0,.73,1.26]):
            if n==2:t.evaluate("()=>{const c=document.querySelector('.cover');scrollTo(0,c.offsetTop+c.offsetHeight-document.querySelector('.press').offsetHeight)}")
            else:t.evaluate('scrollTo(0,'+str(round(h*delta))+')')
            t.evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if shots:t.screenshot(path=str(Path(shots)/f'look-{w}-{n}.png'))
        t.close()
    # Selecting a look, scrolling past its controls and reversing must preserve focus and choice.
    shared=browser.new_context(viewport={'width':1280,'height':900})
    t=shared.new_page()
    t.set_default_timeout(6000)
    t.goto(base,wait_until='networkidle')
    t.locator('[data-a=next]').focus()
    t.keyboard.press('Enter')
    t.keyboard.press('PageDown')
    ready(t,'[data-a=practice]:focus')
    # Finish native smooth PageDown before issuing the reverse keystroke.
    t.wait_for_timeout(650)
    t.keyboard.press('Control+Home')
    ready(t,'.controls:not([inert])')
    assert 'Saffron' in t.inner_text('.label')
    t.keyboard.press('Enter')
    ready(t,'#measure')
    shadow=t.context.new_page()
    shadow.goto(base,wait_until='networkidle')
    t.keyboard.press('Escape')
    action(t,'room'); action(t,'leave'); action(t,'logout')
    ready(shadow,'.cover')
    assert not shadow.locator('#panel input').count()
    t.close()
    shadow.close()
    shared.close()
    practice(1440)
    practice(390)
    multi()
    service_failure()
    browser.close()
assert not errors, errors
assert not audits,audits
print('Browser journeys passed')
