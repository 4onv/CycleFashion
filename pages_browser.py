"""Exercise the static Pages edition. Use PAGES_URL to target a verified deployment."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import smoke
from smoke import action, ready, audit

base=os.environ.get("PAGES_URL", "http://127.0.0.1:"+os.environ.get("PORT","8000")+"/CycleFashion/")
def main(browser, w,h):
    t=browser.new_page(viewport={"width":w,"height":h},reduced_motion="reduce" if w<600 else "no-preference",has_touch=w<600)
    t.set_default_timeout(20000)
    errors=[]
    t.on("pageerror",lambda e:errors.append(str(e)))
    t.on("request",lambda req: errors.append(req.url) if "/api/" in req.url or req.method!="GET" else None)
    t.on("response",lambda res: errors.append(str(res.status)+" "+res.url) if res.status>=400 else None)
    t.goto(base,wait_until="networkidle")
    ready(t,'.prepared canvas')
    audit(t,"published-"+str(w))
    t.locator(".runway-index button").first.focus()
    for i in range(1,5):
        t.keyboard.press("ArrowRight")
        ready(t,f".runway-index [data-id='{i}'][aria-current=step]:focus")
    t.keyboard.press("Home")
    action(t,"film")
    ready(t,"dialog video")
    result=t.locator("video").evaluate("""async v=>{
       if(!v.canPlayType('video/mp4; codecs="avc1.64001f"')) return 'H.264 unsupported';
       try { v.muted=true;await v.play();
       await new Promise(r=>setTimeout(r,650));
       if(v.currentTime<=0) throw Error("playback did not advance");
       if(!v.seekable.length || v.seekable.end(v.seekable.length-1)<100){
         v.pause();return [v.duration,v.currentTime,v.videoWidth,"linear"];
       }
       v.currentTime=100;
       await new Promise((resolve,reject)=>{v.onseeked=resolve;setTimeout(()=>reject(Error("seek timeout")),15000)});
       v.pause();return [v.duration, v.currentTime,v.videoWidth] } catch(e){return String(e)}
    }""")
    print('Video',w,result,flush=True)
    if result!="H.264 unsupported":
        assert 155<result[0]<157 and (result[1]>=99 or len(result)==4) and result[2]==1280,result
    t.keyboard.press("Escape")
    action(t,"practice")
    ready(t,"#measure")
    assert "offline" in t.inner_text("dialog")
    t.click("dialog form button")
    ready(t,".proposal")
    assert "6 people" in t.inner_text(".chalk")
    t.click("summary")
    action(t,"batch")
    audit(t,"ticket-"+str(w))
    action(t,"batchGo")
    ready(t,"#clock")
    t.reload(wait_until="networkidle")
    action(t,"Circles")
    for name in ["You","Maya","Leo"]:
        t.get_by_role("button",name="Confirm as "+name).press("Enter")
        if name!="Leo": action(t,"switch")
    ready(t,".receipt")
    assert "Swap complete" in t.inner_text(".receipt")
    action(t,"Closet")
    assert "Plum hoodie" in t.inner_text("main")
    action(t,"room");action(t,"leave");action(t,"logout")
    action(t,"create")
    t.select_option("select[name=seats]","12")
    t.click("dialog form button")
    action(t,"list")
    for k,v in [("name","Field jacket"),("note","Cotton"),("length","60"),("chest","110")]:
        t.fill("dialog [name="+k+"]",v)
    t.click("dialog form button")
    ready(t,".portrait canvas")
    t.reload(wait_until="networkidle")
    action(t,"Closet")
    assert "Field jacket" in t.inner_text("main")
    action(t,"room")
    assert t.locator("dialog [data-a=switch]").count()==12
    assert not errors,errors
    print("PASS",base,w,h,"batch, reload, transfer, 12 seats and listing without API requests",flush=True)
    t.close()
if __name__=="__main__":
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=["--disable-gpu"])
        for w,h in [(1440,900),(390,844)]: main(b,w,h)
        b.close()
    assert not smoke.audits,smoke.audits
