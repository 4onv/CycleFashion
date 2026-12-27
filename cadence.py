import os, statistics
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROME"),args=["--disable-gpu"])
 for w,h in [(1440,900),(390,844),(768,1024),(320,640)]:
  t=b.new_page(viewport={'width':w,'height':h},has_touch=w<600)
  t.goto("http://127.0.0.1:"+os.getenv("PORT","4178"))
  t.wait_for_selector('.press')
  result=t.evaluate("""async()=>{
    await Promise.all(['rack.webp','jacket.webp','CycleFashion.png'].map(src=>{const i=new Image();i.src=src;return i.decode()}));
    const loaded=performance.now(), frames=[], cover=document.querySelector('.cover'),stage=document.querySelector('.press');
    const end=cover.clientHeight-stage.clientHeight;
    const run=()=>new Promise(r=>requestAnimationFrame(r));
    let prev=await run(), bottom=innerHeight, visible=true;
    const chapters=stage.querySelectorAll('.chapter');
    const buttons=stage.querySelectorAll('.cta button');
    for(let i=1;i<=90;i++){
      scrollTo(0, end*i/90);
      const now=await run(); frames.push(now-prev);prev=now;
      const visibleHeadlines=[...chapters].filter(n=>Number(n.style.opacity)>0);
      visible=visible && visibleHeadlines.length===1 && Number(visibleHeadlines[0].style.opacity)>=0.84;
      for(const btn of buttons){
        const box=btn.getBoundingClientRect();
        bottom=Math.min(bottom, innerHeight-box.bottom);
        visible=visible && box.x>=0 && box.right<=innerWidth && box.y>=document.querySelector("header").offsetHeight &&
          btn.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
      }
    }
    await run();
    return [Math.round(loaded),frames,document.documentElement.scrollWidth, bottom,visible];
  }""")
  load,times,width,bottom,visible=result
  print(w,"assets decoded ms",load,"rAF ms median/p95",round(statistics.median(times),1),round(sorted(times)[85],1),"width",width,"CTA clearance",round(bottom),flush=True)
  assert width==w and visible and bottom>=0
  t.close()
 b.close()
