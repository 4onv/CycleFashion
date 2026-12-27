import {readFileSync,writeFileSync} from 'node:fs'
const read=name=>readFileSync('public/'+name,'utf8')
const js=['model.js','art.js','app.js'].map(read).join('\n').replace(/^import .*$/gm,'').replace(/^export /gm,'').replace(/if\(location.protocol.*$/m,'')
const html=read('index.html').replace('CycleFashion.png','data:image/png;base64,'+readFileSync('public/CycleFashion.png').toString('base64'))
 .replace('<link rel="stylesheet" href="style.css">','<style>'+read('style.css')+'</style>')
 .replace('<script type="module" src="app.js"></script>',()=>'<script>(()=>{'+js+'})()</script>')
writeFileSync('offline.html',html)

