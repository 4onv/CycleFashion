"""Optional 10-minute mobile test. Start a clean local server, then run python hold_browser.py."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import smoke
from smoke import action, click, ready, member, pieces, page, audit

def open_circle(t):
    t.reload(wait_until="networkidle")
    action(t,"Circles")

def reachable(t, selector):
    assert t.locator(selector).first.evaluate("""el=>{
        const r=el.getBoundingClientRect();
        return r.top>=0 && r.bottom<=innerHeight &&
               el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }"""), selector

def check_owners(profiles, names):
    for t,name in zip(profiles,names):
        t.reload(wait_until="networkidle")
        action(t,"Closet")
        assert pieces[name] in t.inner_text('main')
        assert t.locator('.inventory button.line').count()==1

def test_mobile():
    a,b,c=page(390),page(),page()
    a.set_viewport_size({'width':390,'height':844})
    member(a,'Ada')
    for t,name in [(b,'Bo'),(c,'Cia')]:
        a.reload(wait_until="networkidle")
        click(a,"#profile button")
        action(a,"invite")
        member(t,name,a.locator('#invitation').input_value())
    for t,who in [(a,'Bo'),(b,'Cia'),(c,'Ada')]:
        t.reload(wait_until="networkidle")
        t.locator('.inventory button.line').filter(has_text=pieces[who]).click()
        click(t,"dialog form button")
        ready(t,'.explain')
    open_circle(a)
    assert 'Both methods match 3 people' in a.inner_text('.chalk')
    assert 'Only one circle qualifies' in a.inner_text('.chalk')
    reachable(a,'[data-a=reserve]')
    audit(a,'mobile-ready')
    action(a,'reserve')
    ready(a,'#clock')
    start=a.evaluate('Date.now()')
    print("Production deadline started",start,flush=True)
    open_circle(b)
    action(b,'confirm')
    b.get_by_text('Waiting for others.',exact=False).wait_for()
    a.get_by_text('1 of 3 confirmed',exact=False).wait_for(timeout=18000)
    assert 'Confirmed · Bo' in a.inner_text('.votes')
    assert 'Waiting · Ada, Cia' in a.inner_text('.votes')
    assert 'to Cia' in a.inner_text('.signature') and 'from Bo' in a.inner_text('.signature')
    reachable(a,'[data-a=confirm]')
    audit(a,'mobile-vote')
    a.locator('[data-a=confirm]').focus()
    a.keyboard.press('Enter')
    a.get_by_text('2 of 3 confirmed',exact=False).wait_for()
    audit(a,'mobile-wait')
    print('Waiting through one real ten-minute hold, two votes recorded',flush=True)
    a.locator('.receipt').filter(has_text='Hold expired').wait_for(timeout=630000)
    assert a.evaluate('Date.now()')-start>595000
    assert 'You kept Indigo chore coat' in a.inner_text('.receipt')
    assert a.locator('[data-a=confirm]').count()==0
    audit(a,'mobile-expired')
    check_owners((a,b,c),('Ada','Bo','Cia'))
    open_circle(a)
    action(a,'reserve')
    ready(a,'#clock')
    for t in [b,c]:
        open_circle(t)
        action(t,'confirm')
        t.get_by_text('Waiting for others.',exact=False).wait_for()
    a.get_by_text('2 of 3 confirmed',exact=False).wait_for(timeout=18000)
    a.locator('[data-a=confirm]').focus()
    a.keyboard.press('Enter')
    a.locator('.receipt').filter(has_text='Swap complete').wait_for()
    assert 'You received Autumn stripe' in a.inner_text('.receipt')
    assert 'gave Indigo chore coat' in a.inner_text('.receipt')
    audit(a,'mobile-success')
    check_owners((a,b,c),('Bo','Cia','Ada'))
    assert not smoke.errors and not smoke.audits,(smoke.errors,smoke.audits)
    print('PASS real expiry retained all three pieces. New hold transferred all three once.',flush=True)

if __name__=="__main__":
    with sync_playwright() as pw:
        smoke.browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu'])
        test_mobile()
        smoke.browser.close()
