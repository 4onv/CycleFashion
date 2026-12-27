import {catalog} from './public/model.js'
export async function generate(form,key,send=fetch,sleep=ms=>new Promise(r=>setTimeout(r,ms))){
 if(!key)throw Error('Disabled')
 if(form.get('consent')!=='true')throw Error('Consent required')
 const item=catalog[form.get('id')]
 if(!item || !(item.id<8))throw Error('Unknown item')
 const files=['person','garment'].map(k=>form.get(k))
 for(const file of files){
   if(!(file instanceof File)||file.size>4000000||!file.size)throw Error('Invalid image')
   const head=Buffer.from(await file.slice(0,8).arrayBuffer()).toString('hex')
   if(!(file.type==='image/png'&&head==='89504e470d0a1a0a'||file.type==='image/jpeg'&&head.startsWith('ffd8ff')))throw Error('Invalid image')
 }
 const signal=AbortSignal.timeout(85000)
 async function call(path,body){
   const headers={Authorization:'Bearer '+key}
   if(typeof body==='string')headers['Content-Type']='application/json'
   const response=await send('https://api.clothsyai.fabricvton.com/api/v1/'+path,{headers,body,method:body?'POST':'GET',signal,redirect:'error'})
   if(!response.ok)throw Error('Provider unavailable')
   return response.json()
 }
 const ids=[]
 for(const file of files){
   const data=new FormData()
   data.set('file',file,file.type==='image/png'?'image.png':'image.jpg')
   const {id}=await call('images',data)
   if(!id)throw Error('Upload failed')
   ids.push(id)
 }
 const {id}=await call('tryons',JSON.stringify({personImageId:ids[0],garmentImageId:ids[1],title:item.name+' '+item.category,consent:true}))
 if(!id)throw Error('Missing job')
 for(let i=0;i<26;i++){
   await sleep(2500)
   const job=await call('tryons/'+encodeURIComponent(id))
   if(job.status==='failed')throw Error('Generation failed')
   if(job.status==='success'&&new URL(job.resultUrl).protocol==='https:')return job.resultUrl
 }
 throw Error('Timeout')
}

