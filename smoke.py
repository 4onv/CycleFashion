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
    if w<600:
        assert t.locator('form[data-form=rate] button').evaluate('(e)=>{const r=e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) && r.bottom<innerHeight}')
        t.locator('#measure').focus()
        assert t.locator('#measure').evaluate('(e)=>{const r=e.getBoundingClientRect();return e===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)}')
    t.fill('#measure','100')
    assert '10 cm' in t.inner_text('#diff')
    assert 'offline' in t.inner_text('dialog')
    action(t,'preview')
    t.select_option('#build','1.1')
    t.keyboard.press('Escape')
    t.fill('#q','unmatched')
    assert 'No pieces' in t.inner_text('#results')
    t.fill('#q','')
    click(t,'#refine')
    t.select_option('#size','M')
    assert t.locator('button.line').count()==3
    t.select_option('#size','All sizes')
    click(t,'#refine')
    audit(t,'rail'+str(w))
    action(t,'detail')
    click(t,'form button')
    ready(t,'[data-a=reserve]')
    assert t.locator('.proposal').count()==2
    assert 'Minimum rating drops' in t.inner_text('#choices')
    audit(t,'match'+str(w))
    hand=t.locator(".dispatch").first
    hand.locator("[data-step='1']").focus()
    t.keyboard.press("Enter")
    assert hand.locator(".directory").inner_text().startswith("02")
    hand.locator("[data-step='0']").click()
    click(t,'.explain summary')
    audit(t,'comparison'+str(w))
    action(t,'batch');action(t,'batchGo')
    ready(t,'#clock')
    audit(t,'hold'+str(w))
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
    assert t.locator('.receipt').evaluate("""e=>e.offsetHeight < innerHeight/2 &&
        Math.abs(e.offsetWidth-e.parentElement.clientWidth)<2""")
    audit(t,'complete'+str(w))
    t.reload(wait_until='networkidle')
    action(t,'Closet')
    assert 'Plum hoodie' in t.inner_text('main')
    audit(t,'closet'+str(w))
    t.close()
pieces={'Ada':'Indigo chore coat','Bo':'Autumn stripe','Cia':'Mulberry hoodie'}
def member(t,who,code=''):
    action(t,'Join room' if code else 'create')
    t.fill('[name=name]',who)
    if code:t.fill('[name=code]',code)
    click(t,'form button')
    ready(t,'input[readonly]')
    result=t.locator('input[readonly]').first.input_value()
    click(t,'dialog [data-a=closet]')
    action(t,'list')
    for k,v in [('name',pieces[who]),('length','65'),('chest','104'),('note','Cotton')]:t.fill('[name='+k+']',v)
    style,color,size={'Ada':('coat','#304857','M'),'Bo':('stripe','#a8481a','L'),'Cia':('hood','#64264b','M')}[who]
    t.select_option('[name=style]',style)
    t.fill('[name=color]',color)
    t.select_option('[name=size]',size)
    ready(t,'.sample cycle-textile canvas')
    if shots:t.screenshot(path=str(Path(shots)/('design-'+who+'.png')))
    click(t,'form button')
    ready(t,'[data-a=pause]')
    ready(t,'.portrait cycle-textile canvas')
    return result
def multi():
    a,b,c=page(),page(390),page()
    code=member(a,'Ada')
    if shots:a.screenshot(path=str(Path(shots)/'stock-real.png'))
    action(a,'edit')
    a.fill('input[name=chest]','107')
    click(a,'form button')
    a.get_by_text('107 × 65',exact=False).wait_for()
    def invitation():
        a.reload(wait_until='networkidle')
        click(a,'#profile button')
        action(a,'invite')
        return a.locator('#invitation').input_value()
    member(b,'Bo',invitation())
    member(c,'Cia',invitation())
    def refresh(t):
        t.reload(wait_until='networkidle')
    for t,who in [(a,'Bo'),(b,'Cia'),(c,'Ada')]:
        refresh(t)
        ready(t,'.portrait cycle-textile canvas')
        t.evaluate("Promise.allSettled(document.getAnimations().map(a=>a.finished)).then(()=>true)")
        if shots:t.screenshot(path=str(Path(shots)/('real-rail-'+who+'.png')))
        t.locator('.inventory button.line').filter(has_text=pieces[who]).click()
        t.select_option('#reference',index=1)
        assert 'around' in t.inner_text('#diff') or 'Same' in t.inner_text('#diff')
        click(t,'form button')
        ready(t,'summary')
    refresh(a)
    action(a,'Circles')
    if shots:a.screenshot(path=str(Path(shots)/'real-circle.png'))
    action(a,'reserve')
    ready(a,'#clock')
    for t in [b,c,a]:
        refresh(t)
        action(t,'Circles')
        action(t,'confirm')
        t.get_by_text('Waiting for others.',exact=False).wait_for() if t!=a else ready(t,'#rate')
    for t,who in [(a,'Bo'),(b,'Cia'),(c,'Ada')]:
        refresh(t); action(t,'Closet')
        assert pieces[who] in t.inner_text('main')
        action(t,'History');action(t,'events'); ready(t,'.journal')
        assert 'Ownership transferred' in t.inner_text('.journal')
        if shots and who=='Bo': t.screenshot(path=str(Path(shots)/'events.png'))
        t.close()
    print('3 separate member ownership checks passed')
def template_check():
    # Compare the alpha planes of the actual client's dyed garments to the
    # original portraits in catalog order. This catches wrong tile indices.
    t=page(390)
    expected=t.evaluate("""async()=>{
      const {textile}=await import('/textile.js');
      const files=await Promise.all(['jacket.webp','rack.webp'].map(async src=>{
        const im=new Image(); im.src=src; await im.decode(); return im;
      }));
      const catalog=await (await fetch('/api/room',{method:'POST',body:JSON.stringify({action:'demo'})})).json();
      const checked=new Set();
      for (const {id,style} of catalog.items) {
        if(checked.has(style)) continue;
        checked.add(style);
        const actual=await textile(style,'#7f184e');
        const ref=document.createElement('canvas'), w=actual.width;
        ref.width=ref.height=w;
        const file=files[Number(id!==0)], span=file.naturalWidth/(id?3:1), i=Math.max(0,id-1);
        ref.getContext('2d').drawImage(file,(i%3)*span,Math.floor(i/3)*span,span,span,0,0,w,w);
        const data=c=>c.getContext('2d').getImageData(0,0,w,w).data;
        const a=data(actual),b=data(ref);
        let diff=0;
        for(let p=3;p<a.length;p+=4) diff+=Math.abs(a[p]-b[p]);
        if(diff/(w*w)>0.1) throw Error(style+' has the wrong garment outline');
      }
      return checked.size;
    }""")
    assert expected==8
    t.close()
    print('All eight dyed templates match the catalog silhouettes')
def recovery():
    # Credentials stay in memory only. Never include a key panel in captures.
    a,b=page(390),page()
    action(a,'create')
    a.fill('[name=name]','Host')
    click(a,'form button')
    credentials=a.locator('input[readonly]')
    room,key=credentials.nth(0).input_value(),credentials.nth(1).input_value()
    click(a,'dialog [data-a=closet]')
    click(a,'#profile button');action(a,'invite')
    invite=a.locator('#invitation').input_value()
    action(a,'revoke')
    ready(a,'[data-a=invite]')
    action(b,'Join room')
    b.fill('[name=name]','Guest');b.fill('[name=code]',invite)
    click(b,'form button')
    b.get_by_text('Invitation invalid',exact=False).wait_for()
    assert b.input_value('[name=name]')=='Guest'
    b.keyboard.press('Escape')
    def sign_in(t,secret):
        click(t,'#profile button')
        for name,value in [('name','Host'),('code',room),('recovery',secret)]:
            t.fill('[name='+name+']',value)
        click(t,'form button')
    sign_in(b,key)
    ready(b,'[data-a=Rail]')
    click(b,'#profile button');action(b,'events');ready(b,'.journal')
    a.keyboard.press('Escape')
    action(a,'sync')
    a.wait_for_load_state('networkidle')
    click(a,'#profile button');action(a,'key')
    a.fill('[name=recovery]',key);click(a,'form button')
    ready(a,'dialog [data-a=closet]')
    replacement=credentials.nth(1).input_value()
    assert replacement!=key
    b.locator('.cover').wait_for(timeout=12500)
    assert b.locator('#panel').text_content()==''
    click(a,'dialog [data-a=closet]');click(a,'#profile button');action(a,'leave');action(a,'logout')
    ready(a,'.cover')
    sign_in(a,key)
    a.get_by_text('Invalid member key.',exact=False).wait_for()
    a.fill('[name=recovery]',replacement)
    click(a,'form button')
    ready(a,'[data-a=Rail]')
    click(a,'#profile button');action(a,'events');ready(a,'.journal')
    assert 'Replaced return key' in a.inner_text('.journal')
    assert 'Signed out' in a.inner_text('.journal')
    a.close(); b.close()
    print('Revoked invite, private dialog revocation, sign-out and recovery passed')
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
if __name__=="__main__":
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROME'),args=['--disable-gpu'])
        for w,h in [(320,720),(390,844),(768,1024),(1280,800),(1440,900)]:
            t=browser.new_page(viewport={'width':w,'height':h},has_touch=w<=390)
            t.on('pageerror',lambda exc: errors.append(str(exc)))
            t.goto(base,wait_until='networkidle')
            t.evaluate('Promise.all(Array.from(document.images,img=>img.decode()))')
            for n,delta in enumerate([0,.73,1.26]):
                if n==2:t.evaluate("()=>{const c=document.querySelector('.cover');scrollTo(0,c.offsetHeight-document.querySelector('.press').offsetHeight)}")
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
        recovery()
        template_check()
        service_failure()
        browser.close()
    assert not errors, errors
    assert not audits,audits
    print('Browser journeys passed')
