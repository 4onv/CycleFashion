let serial=0
export function art(item,model=false,width=1,skin='#995b40'){
 const {color:c,style:s}=item,id='fabric'+serial++
 const tee=s==='tee', coat=s==='coat', button=coat||['varsity','cardi'].includes(s), stripe=['stripe','rugby'].includes(s)
 const body='M72 46 L103 32 Q130 54 157 32 L188 46 L184 201 Q130 209 76 201Z'
 const sleeve=tee?'M73 46 Q59 47 47 62 L19 113 L57 132 L78 99Z':'M74 45 Q55 49 48 71 L13 185 L48 197 L79 116Z'
 const arm=`<path d="${sleeve}" fill="${s==='varsity'?'#f5e8d3':c}"/><path d="${sleeve}" fill="url(#${id})"/><path d="${tee?'M23 107L60 125':'M17 173L51 185'}" stroke="#fff8" stroke-width="3"/>`
 const mirror=x=>x+'<g transform="translate(260 0) scale(-1 1)">'+x+'</g>'
 const pocket='<path d="M85 93h34v34l-17 7-17-7zM85 94l17 9 17-9M87 97v28l15 6" fill="#ffffff12" stroke="#ffebbe" stroke-width="1.2"/><circle cx="102" cy="106" r="2" fill="#eaca99"/>'
 const petals=Array.from({length:8},(_,i)=>`<ellipse rx="7" ry="15" cy="-15" transform="rotate(${i*45})" fill="#ffe1cb"/>`).join('')
 return `<svg viewBox="${model?'0 -54 260 390':'0 0 260 230'}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
 <defs><linearGradient id="${id}"><stop stop-opacity=".22"/><stop offset=".16" stop-color="white" stop-opacity=".08"/><stop offset=".3" stop-opacity=".07"/><stop offset=".65" stop-color="white" stop-opacity=".09"/><stop offset=".9" stop-opacity=".06"/><stop offset="1" stop-opacity=".25"/></linearGradient>
 <pattern id="rib${id}" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M1 0v4" stroke="#0002"/></pattern></defs>
 ${model?`<ellipse fill="#35132922" cx="130" cy="326" rx="78" ry="6"/>
 <g fill="${skin}"><rect x="106" y="-41" width="48" height="64" rx="23"/><path d="M117 2h26v31l22 10-35 43-35-43 22-10Z"/>
 <path fill="#28161b" d="M105-5Q92-48 131-48Q169-45 154-4L148-28Q125-14 111-22Z"/>
 ${mirror('<path d="M59 77L17 192Q12 226 32 214L80 108Z"/>')}</g>
 ${mirror('<path fill="#34313d" d="M77 165H131V218L112 316H65Z"/><path d="M65 309h48v17H46q0-9 19-17" fill="#faf2e4"/>')}`:''}
 <g transform="translate(130 0) scale(${width} 1) translate(-130 0)" stroke="#31182b44" stroke-linejoin="round" stroke-width="1.4">
 ${mirror(arm)}<path d="${body}" fill="${c}"/>
 ${stripe? [69,113,157].map(y=>`<path d="M75 ${y}h110v22H75Z" fill="#ffeacb"/>`).join(''):''}
 <path d="${body}" fill="url(#${id})"/><path d="${body}" fill="url(#rib${id})" opacity=".55"/>
 <path d="M76 190Q130 197 184 190" fill="none" stroke="#fff7" stroke-width="2"/>
 <path d="M103 32Q130 56 157 32L163 36Q130 78 97 36Z" fill="${c}"/>
 ${button?'<path d="M126 51V204h8V51" fill="#0002"/>'+[65,89,113,137,161,185].map(y=>`<circle cx="130" cy="${y}" r="3" fill="#f2cf9a"/>`).join(''):''}
 ${coat?mirror(pocket):''}
 ${coat||s==='rugby'||s==='cardi'?mirror(`<path d="M102 30L130 48L104 68L92 40Z" fill="${s==='rugby'?'#fff4e0':c}" stroke="#fff9"/>`):''}
 ${s==='flower'||tee?`<g transform="translate(${tee?'154 90) scale(.45':'130 116'})">${petals}<circle r="10" fill="#edac3d"/></g>`:''}
 ${s==='varsity'?'<path fill="#ffedcf" d="M141 78h12v6h-3l6 16 6-16h-3v-6h12v6h-3l-9 24h-7l-9-24h-2z"/>':''}
 ${s==='hood'?'<path fill="#50163d" d="M130 60Q52 5 130 10Q208 5 130 60ZM108 141h44l18 35H90Z"/><path d="M119 54v44m22-44v38" stroke="#ffe9cc" stroke-width="3"/>':''}
 </g></svg>`
}

