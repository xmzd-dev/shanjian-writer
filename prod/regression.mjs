import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {createHash} from 'node:crypto'
import MarkdownIt from 'markdown-it'
import {imagePlan,archiveName} from './export.js'
import {paint,languages} from './highlight.js'
const md=new MarkdownIt({html:false,linkify:false,breaks:true})
const link='https://example.test/assets/book(a).png'
const link2='https://example.test/other.png'
const norm=v=>new URL(v,'https://example.test/').href
const local='images/image-1.png'
const t=String.fromCharCode(96)
const cases=[
 ['![书]('+link+')','![书]('+local+')'],
 ['![书](<'+link+'> "标题")','![书](<'+local+'> "标题")'],
 ['> ![书](/assets/book(a).png)','> ![书]('+local+')'],
 ['[书]('+link+')'],
 ['~~~md\n![书]('+link+')\n~~~'],
 [t.repeat(3)+'md\n![书]('+link+')\n'+t.repeat(3)],
 ['    ![书]('+link+')'],
 [t+'![书]('+link+')'+t],
 ['[![书]('+link+')]('+link+')','[![书]('+local+')]('+link+')'],
 ['![外链]('+link2+')'],
 ['![书][cover] / [链接][cover] / ![cover][] / ![cover]','![书]('+local+' "封面") / [链接][cover] / ![cover]('+local+' "封面") / ![cover]('+local+' "封面")'],
 ['[cover]: '+link+' "封面"']
]
const text=cases.map(([a])=>a).join('\n\n')
const plan=imagePlan(text,md,norm)
assert.deepEqual([...plan.urls],[link,link2])
assert.equal(plan.apply(new Map()),text)
assert.equal(plan.apply(new Map([[link,local]])),cases.map(([a,b])=>b??a).join('\n\n'))
assert.equal(imagePlan('~~~\n![图]('+link+')\n~~~',md,norm).urls.size,0)
assert.equal(archiveName('CON'),'_CON')
assert.equal(archiveName('a/稿*.  '),'a稿')
assert.equal(archiveName('...'),'草稿')
console.log('PASS Markdown source ranges, references, shared links, code, failed images & file names')
for(const [id] of languages.slice(2)){
 const test='const example = 2026;\n// 文字'
 assert.ok(paint(test,id).html,id)
}
assert.equal(paint('def example():\n    return True').name,'python')
assert.equal(paint('console.log("ok")').name,'javascript')
assert.equal(paint('test','plaintext').html,undefined)
assert.equal(paint('print(1)\n'.repeat(7000),'python').html,undefined)
console.log('PASS 26 language registrations, auto recognition, plaintext and large-block fallback')
const root='ShanjianWriter/'
const version=fs.readFileSync(root+'Plugin.php','utf8').match(/@version ([\d.]+)/)[1]
const manifest=fs.readFileSync(root+'Assets.php','utf8')
assert.equal(version,JSON.parse(fs.readFileSync('package.json','utf8')).version)
assert.ok(fs.readFileSync(root+'Plugin.php','utf8').includes("const VERSION = '"+version+"'"))
for(const file of ['host.js','bridge.js','writer.js','reader.js','writer.css','reader.css']){
 const data=fs.readFileSync(root+file)
 const hash=createHash('sha256').update(data).digest('hex').slice(0,16)
 assert.ok(manifest.includes("'"+file+"' => '"+version+'-'+hash+"'"))
}
console.log('PASS manifest checks for all six resources')
const host=fs.readFileSync(root+'host.js','utf8')
for(const config of [null,{textContent:'{'},{textContent:'{}'}]){
 let note=''
 const form={querySelector:()=>({}),before:el=>{note=el.textContent}}
 const document={querySelector:()=>form,getElementById:()=>config,createElement:()=>({})}
 vm.runInNewContext(host,{document})
 assert.match(note,/原生编辑器/)
}
vm.runInNewContext(host,{document:{querySelector:()=>null}})
console.log('PASS missing form, absent and invalid config fallback')
const baseOptions={layout:'native',js:'/writer.js',css:'/writer.css',site:'https://example.test/',
 offset:28800,defaultCategory:1,slug:''}
function start(options,missing=''){
 let note=''
 const field={value:'',checked:false}
 const form={querySelector:q=>q===missing||q==='#visibility'?null:field,querySelectorAll:()=>[],
   before:el=>{if(el.tagName==='p')note=el.textContent}}
 const document={querySelector:()=>form,getElementById:()=>({textContent:JSON.stringify(options)}),
   createElement:tagName=>({tagName,style:{},after(){}})}
 const window={fetch(){},AbortController,HTMLDialogElement:{prototype:{showModal(){}}},addEventListener(){}}
 vm.runInNewContext(host,{document,window,URL,location:new URL('https://example.test/admin/write-post.php')})
 return {note,config:window.ShanjianWriterHost?.config()}
}
for(const picks of [null,{},false,undefined,[null,42,[],['不完整']]]){
 const {config}=start({...baseOptions,picks})
 assert.equal(config.picks.length,0)
 assert.ok(config.post&&Array.isArray(config.choices)&&Array.isArray(config.permissions))
}
const valid=['书','湖心亭看雪','图书','book1','张岱','book']
assert.equal(start({...baseOptions,picks:[{},[...valid,{}],valid]}).config.picks.length,1)
for(const q of ['#text','#title','#tags','#date','#allowComment','[name=cid]','#btn-submit','input[name=do]']){
 assert.match(start(baseOptions,q).note,/原生编辑器/)
}
assert.match(start({...baseOptions,revision:{}}).note,/原生编辑器/)
assert.match(start({...baseOptions,revision:{fields:[],categories:[],tags:[null]}}).note,/原生编辑器/)
assert.ok(start({...baseOptions,revision:{fields:[],categories:['1'],tags:['test']}}).config.post)
console.log('PASS invalid picks, mixed collection, missing controls, malformed revision')
