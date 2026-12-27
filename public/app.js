import {catalog,matches} from './model.js'
import {art} from './art.js'
const C=catalog
const $=s=>document.querySelector(s),modal=$('dialog'), panel=$('#panel')
let offer=8,likes=[],complete=null,tab='Browse',cat='All',live=false,selected=0,run=0
try{
 const state=JSON.parse(localStorage.cyclefashion1)
 if([8,9].includes(state.offer)&&state.likes.every(i=>Number.isInteger(i)&&i>=0&&i<8)){
   offer=state.offer; likes=[...new Set(state.likes)]
   complete=matches(offer,likes).find(p=>JSON.stringify(p)===JSON.stringify(state.complete))
 }
}catch{}
if(location.protocol.startsWith('http'))fetch('/api/status').then(r=>r.json()).then(x=>live=x.enabled===true).catch(()=>{})
const button=(label,action,value='',cls='')=>`<button class="${cls}" data-do="${action}" data-v="${value}">${label}</button>`
const find=name=>name==='You'?C[offer]:C.find(x=>x.owner===name)
function show(html){
 run++;panel.innerHTML=html
 if(!modal.open)modal.showModal()
 modal.scrollTop=0;$('#close').focus()
}
$('#close').onclick=()=>modal.close()
modal.onclose=()=>run++
function go(where){
 modal.close();tab=where;cat='All';$('#size').value='';render();scrollTo(0,0)
}
function render(){
 try{localStorage.cyclefashion1=JSON.stringify({offer,likes,complete})}catch{}
 const paths=complete?[complete]:matches(offer,likes)
 document.querySelectorAll('nav button').forEach(b=>{
  let t=b.dataset.tab
  b.textContent=t+(t==='Browse'?'':' · '+(t==='Saved'?likes.length:paths.length))
  b.setAttribute('aria-pressed',t===tab); b.onclick=()=>go(t)
 })
 $('#offer').innerHTML=art(C[offer])+' My offer'
 $('#hero').hidden=tab!=='Browse'
 $('#hero').innerHTML=`<div><small>WATERLOO &nbsp; / &nbsp; CAMPUS SWAP</small>
 <h1>Trade in <i>circles.</i></h1>
 <p>Pick a piece you love. We’ll find a swap with two or three people, even when a direct trade won’t work.</p>
 ${button(complete?'Review swap →':'Try a three-way swap →',complete?'review':'tour','','primary')}</div>
 <aside>${[1,0,2].map(i=>art(C[i])).join('')}<span>↻</span></aside>`
 $('#tools').hidden=tab==='Swaps'
 $('#heading').textContent=tab==='Browse'?'On the rack':'Saved pieces'
 $('#filters').innerHTML=['All','Jackets','Knits','Tops'].map(t=>button(t,'filter',t,t===cat?'active':'')).join('')
 const items=C.slice(0,8).filter(x=>(tab==='Browse'||likes.includes(x.id))&&(cat==='All'||cat===x.category)&&(!$('#size').value||x.size===$('#size').value))
 $('#rack').innerHTML=tab==='Swaps'?`<div class="wide"><h2>${complete?'Confirmed swap':'Your swaps'}</h2><p>Offering your ${C[offer].name}. ${complete?'All demo members agreed.':'Save pieces to find compatible exchanges.'}</p>
 ${paths.map((p,i)=>button(art(find(p[1]))+`<div><b>${find(p[1]).name}</b><br>${p.join(' → ')} → You</div><strong>${p.length}-way →</strong>`,'path',i,'row')).join('')||'<p>No closed loop yet. Try a different offer or save another piece.</p>'+button('Browse the rack','browse','','primary')}</div>`:
 items.map(x=>`<article style="--bg:${x.bg}"><button class="piece" data-do="detail" data-v="${x.id}"><figure>${art(x)}<small>${x.size}</small></figure><b>${x.name}</b><br><span>${x.owner} · ${x.category}</span></button>
 <button data-do="like" data-v="${x.id}" class="heart" aria-label="Save ${x.name}" aria-pressed="${likes.includes(x.id)}">${likes.includes(x.id)?'♥':'♡'}</button></article>`).join('')||
 `<div class="wide"><p>${tab==='Saved'&&!likes.length?'Tap a heart to save your first piece.':'No pieces match these filters.'}</p>${button('Show all pieces','browse','','primary')}</div>`
}
$('#size').onchange=render
$('#offer').onclick=()=>show(`<h2 id="title">Your offer</h2><p>Choose one demo item. Changing it recalculates all possible swaps.</p>${C.slice(8).map(x=>button(art(x)+x.name+' · '+x.size+(offer===x.id?' ✓':''),'offer',x.id,'row')).join('')}`)
$('#help').onclick=()=>show(`<h2 id="title">How it works</h2><p>1. Pick one of your two sample offers.</p><p>2. Preview clothes and save anything you’d trade for. Each heart adds a preference to the matching graph.</p><p>3. Open Swaps. A loop closes when every person can get a piece they want. Confirm each side in this local simulation.</p><p>Fictional people and garments. Nothing is sent to other members. Reset clears local swap progress.</p>${button('Start guided swap','tour','','primary')}`)
$('#reset').onclick=()=>show('<h2 id="title">Clear this demo?</h2><p>Removes saved pieces and confirmations from this browser.</p>'+button('Clear and restart','clear','','primary'))
function detail(i){
 selected=i
 const x=C[i],path=matches(offer,[i])[0]
 show(`<div class="split"><div class="model" style="background:${x.bg}"><div id="drawing">${art(x,true)}</div><small>Illustrated demo · No AI</small></div><div>
 <small>${x.owner} / ${x.category}</small><h2 id="title">${x.name}</h2><p>${x.note}</p><p>Size ${x.size} · ${x.chest} cm chest · ${x.length} cm long</p>
 <label>Model build <select id="build"><option value="1">Regular</option><option value=".91">Narrow</option><option value="1.12">Broad</option></select></label>
 <p>Style only. Compare measurements with your own clothes to check fit.</p>
 ${button(likes.includes(i)?'View swaps →':path?'Save & see '+path.length+'-way swap →':'Save for later','want',i,'primary')}
 <p>${live?button('Try with Clothsy AI','ai'):'Clothsy AI unavailable · Demo mode'}</p></div></div>`)
 $('#build').onchange=e=>$('#drawing').innerHTML=art(x,true,+e.target.value)
}
function exchange(path,step=0){
 const done=!!complete
 show(`<small>${path.length}-WAY EXCHANGE / DEMO</small><h2 id="title">${done?'Circle complete!':step?'Confirm each handoff':'Everyone gets a piece'}</h2>
 <p>${done?'All handoffs confirmed locally. Reset the demo to trade again.':'You give your '+C[offer].name+' to '+path.at(-1)+' and receive '+find(path[1]).name+' from '+path[1]+'.'}</p>
 ${path.map((who,i)=>{const x=find(path[(i+1)%path.length]);return `<div class="row">${art(x)}<div><b>${x.owner} → ${who}</b><br>${x.name}</div><strong>${done||i<step?'✓ Confirmed':'Pending'}</strong></div>`}).join('')}
 <p>Simulation only · No messages or bookings</p>
 ${done?button('Back to browse','browse','','primary'):'<button id="confirm" class="primary">'+(step?'Simulate '+path[step]+' confirming':'Confirm my swap')+'</button>'}`)
 if(!done)$('#confirm').onclick=()=>{
   if(step+1===path.length){complete=path;render()}
   exchange(path,step+1)
 }
}
function ai(){
 const x=C[selected]
 show(`<h2 id="title">Clothsy AI · ${x.name}</h2><p>Use a public demo photo of one consenting adult. No private images or minors. The photo and garment illustration go to Clothsy for processing. Image IDs and preview links last 24 hours. One credit per finished preview.</p>
 <form><input required type="file" accept="image/png,image/jpeg"><p><label><input type="checkbox" required> I have rights to the images and explicit adult consent for this try-on.</label></p><button class="primary">Generate preview</button></form><p role="status"></p>${button('Return to illustration','detail',selected)}`)
 const token=run,status=$('[role=status]')
 $('form').onsubmit=async e=>{
   e.preventDefault()
   const file=$('input[type=file]').files[0]
   if(!['image/png','image/jpeg'].includes(file.type)||file.size>4000000){status.textContent='Choose a JPEG or PNG under 4 MB.';return}
   const submit=$('form button');submit.disabled=true;status.textContent='Preparing your preview…'
   try{
     const img=new Image()
     img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art(x))
     await img.decode()
     const canvas=document.createElement('canvas');canvas.width=1040;canvas.height=920
     const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1040,920);ctx.drawImage(img,0,0,1040,920)
     const data=new FormData();data.set('person',file);data.set('garment',await new Promise(r=>canvas.toBlob(r)),'piece.png');data.set('consent','true');data.set('id',x.id)
     if(token!==run)return
     const response=await fetch('/api/try',{method:'POST',body:data})
     const result=await response.json()
     if(token!==run)return
     if(!response.ok)throw Error(result.error)
     const out=new Image();out.alt='AI-generated style preview';out.referrerPolicy='no-referrer';out.src=result.url;await out.decode()
     status.textContent='AI-generated • Appearance only';status.append(out)
   }catch{status.textContent='Preview unavailable. Check the photo, credits and service, or return to the illustration.'}
   finally{submit.disabled=false}
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]');if(!b)return
 const {do:a,v}=b.dataset,i=+v
 if(a==='browse')go('Browse')
 if(a==='detail')detail(i)
 if(a==='filter'){cat=v;render()}
 if(a==='clear'){likes=[];offer=8;complete=null;go('Browse')}
 if(a==='path')exchange(complete||matches(offer,likes)[i])
 if(a==='review')exchange(complete)
 if(a==='ai')ai()
 if(['tour','offer','like','want'].includes(a)&&complete)return exchange(complete)
 if(a==='tour'){offer=8;render();detail(0)}
 if(a==='offer'){offer=i;modal.close();render()}
 if(a==='like'||a==='want'){
   if(!likes.includes(i))likes.push(i)
   else if(a==='like')likes=likes.filter(n=>n!==i)
   render()
   if(a==='want'){const p=matches(offer,[i])[0];if(p)exchange(p);else go('Swaps')}
 }
})
render()

