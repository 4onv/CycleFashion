import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {generate} from './clothsy.js'
const port=Number(process.env.PORT||4178), key=process.env.CLOTHSY_API_KEY
const files={'/':'index.html','/style.css':'style.css','/CycleFashion.png':'CycleFashion.png','/app.js':'app.js','/model.js':'model.js','/art.js':'art.js'}
let busy=false
createServer(async(req,res)=>{
 const json=(code,obj)=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(obj))
 const host=req.headers.host
 if(!['localhost:'+port,'127.0.0.1:'+port].includes(host))return json(403,{error:'Local only'})
 if(req.method==='GET'&&req.url==='/api/status')return json(200,{enabled:!!key})
 if(req.method==='POST'&&req.url==='/api/try'){
   if(req.headers.origin!=='http://'+host)return json(403,{error:'Local only'})
   if(!key||busy)return json(503,{error:'Unavailable'})
   if(!(Number(req.headers['content-length'])<=8100000))return json(413,{error:'Size limit'})
   busy=true
   try{
     const request=new Request('http://'+host,{method:'POST',headers:req.headers,body:req,duplex:'half'})
     const url=await generate(await request.formData(),key)
     return json(200,{url})
   }catch{return json(502,{error:'Preview unavailable'})}
   finally{busy=false}
 }
 if(req.method!=='GET'||!Object.hasOwn(files,req.url))return json(404,{error:'Missing'})
 const file=files[req.url]
 const type={png:'image/png',html:'text/html',css:'text/css',js:'text/javascript'}[file.split('.').pop()]
 try{
   const bytes=await readFile(new URL('./public/'+file,import.meta.url))
   res.writeHead(200,{'Content-Type':type,'Content-Security-Policy':"default-src 'self'; img-src https: data: 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"}).end(bytes)
 }catch{json(500,{error:'Missing asset'})}
}).listen(port,'127.0.0.1',()=>console.log('CycleFashion at http://127.0.0.1:'+port))

