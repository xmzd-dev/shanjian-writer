import {languages,normalize,paint} from './highlight.js'
import {sourceColors,richColors,fences} from './blocks.js'
import {ListChevronsUpDown} from 'lucide'
import {zipSync,strToU8} from 'fflate'
import {archiveName,imagePlan} from './export.js'
import {EditorView as CM, keymap, lineNumbers, drawSelection} from '@codemirror/view'
import {EditorState} from '@codemirror/state'
import {history, historyKeymap, defaultKeymap, undo, redo} from '@codemirror/commands'
import {markdown, markdownKeymap} from '@codemirror/lang-markdown'
import {GFM} from '@lezer/markdown'
import {syntaxHighlighting, HighlightStyle} from '@codemirror/language'
import {tags as t} from '@lezer/highlight'
import MarkdownIt from 'markdown-it'
import {Editor} from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import {Markdown} from '@tiptap/markdown'
import ImageNode from '@tiptap/extension-image'
import {TableKit} from '@tiptap/extension-table'
import {Placeholder} from '@tiptap/extension-placeholder'
import { Columns2, Feather, PanelsTopLeft, History, Sun, Moon, Eye, Send, SlidersHorizontal, Clock3, ChevronDown, ChevronLeft, ChevronRight, Check, BookOpen, SquarePen, Hash, Undo2, Redo2, Bold, Italic, Strikethrough, TextQuote, Link2, ImagePlus, CodeXml, Table2, List, ListOrdered, ListTree, Bookmark, MoreHorizontal, Plus, CloudCheck, FileText, FileDown, RotateCcw, Maximize2, Minimize2, X, PanelRight, PanelLeft, Link2Off, CalendarDays, LockKeyhole, Laptop, Smartphone, CheckCheck, Upload, ChevronUp, Settings2, Images, AlignLeft, ArrowUpRight, PencilLine, Folder, Sparkles, Minus, Info, Trash2, Code, Globe, MessageSquare, RefreshCw, Archive, Link as Url, CircleHelp, Ellipsis, MapPin } from 'lucide'
const icons={ListChevronsUpDown,Columns2,Feather,PanelsTopLeft,History,Sun,Moon,Eye,Send,SlidersHorizontal,Clock3,ChevronDown,ChevronLeft,ChevronRight,Check,BookOpen,SquarePen,Hash,Undo2,Redo2,Bold,Italic,Strikethrough,TextQuote,Link2,ImagePlus,CodeXml,Table2,List,ListOrdered,ListTree,Bookmark,MoreHorizontal,Plus,CloudCheck,FileText,FileDown,RotateCcw,Maximize2,Minimize2,X,PanelRight,PanelLeft,Link2Off,CalendarDays,LockKeyhole,Laptop,Smartphone,CheckCheck,Upload,ChevronUp,Settings2,Images,AlignLeft,PencilLine,Folder,Sparkles,Minus,Info,Trash2,Code,Globe,MessageSquare,RefreshCw,Archive,Url,CircleHelp,Ellipsis,ArrowUpRight}
const $=(q,root=document)=>root.querySelector(q), $$=(q,root=document)=>Array.from(root.querySelectorAll(q))
const esc=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]))
const icon=(name,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name].map(([tag,props])=>'<'+tag+' '+Object.entries(props).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')}</svg>`
const btn=(act,name,label='',title=label,cl='')=>`<button type="button" data-act="${act}" aria-label="${esc(title)}" title="${esc(title)}" class="${cl}">${name?icon(name):''}${label?'<span>'+label+'</span>':''}</button>`
const logo=`<svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#20604e"/><path d="M5 25L14 10L19 18L23 13L31 25M10 25L15 17L18 22L23 19L27 25" stroke="#f1f8ee" stroke-width="1.8" stroke-linejoin="round"/><circle cx="24" cy="8" r="2.1" fill="#f7d89a"/></svg>`
const options=(pairs,value)=>pairs.map(a=>{let [v,k]=typeof a==='string'?[a,a]:a;return `<option value="${esc(v)}" ${v===value?'selected':''}>${esc(k)}</option>`}).join('')
const themes=[['paper','纸墨'],['jade','磷绿'],['ice','冰蓝']]
const root=$('#app'), modal=$('#modal')
const host=window.parent.ShanjianWriterHost
const cfg=host.config()
// The post model only contains plain JSON data.
const clone=value=>typeof window.structuredClone==='function'?window.structuredClone(value):JSON.parse(JSON.stringify(value))
const choices=cfg.choices,picks=Array.isArray(cfg.picks)?cfg.picks:[],postInit=clone(cfg.post)
const prefKey='sj-writer-ui:'+cfg.user+':'+cfg.site
let prefs={}
try{prefs=JSON.parse(localStorage.getItem(prefKey))||{}}catch{}
let leading=Number(prefs.leading)>=1.3&&Number(prefs.leading)<=2.6?Number(prefs.leading):1.9
document.documentElement.style.setProperty('--sj-leading',leading)
let post=clone(postInit),prev=themes.some(t=>t[0]===prefs.prev)?prefs.prev:'paper',snapshots=[]
let m=['a','b','c'].includes(cfg.layout)?cfg.layout:'c',source=false,left=true,drawer=false,tab='outline',mobilePreview=false,linked=true,night=!!prefs.night,focus=false,phone=false
let editor,cm,dirty=false,timer,tipTimer,popup='',tempPass=cfg.password,coverNext=false,ignoreScroll=false,scrollTimer
let revision=0,saving=null,lastSave='',busy=false,publishing=false,showPass=false,failed=false
const publishLabel=()=>post.access==='waiting'?'提交审核':cfg.published?'更新文章':'发布文章'
const categoryName=()=>choices.find(c=>c.id===post.category)?.name||'默认分类'
function persist(){try{localStorage.setItem(prefKey,JSON.stringify({prev,night,leading}))}catch{}}
function status(){
 const msg=busy?'处理中…':saving?'正在保存…':failed?'保存失败':dirty?'未保存':lastSave?'已保存 '+lastSave:cfg.cid?'已载入':'新文章'
 if($('#saveStatus'))$('#saveStatus').innerHTML=icon(failed?'Info':busy||dirty||saving?'Clock3':'CheckCheck',15)+msg
 host.pending(dirty||!!saving||busy)
}
function mark(){
 dirty=true;failed=false;revision++;status();clearTimeout(timer)
 if(cfg.auto&&!publishing)timer=setTimeout(()=>save(false),5000)
}
function validate(final){
 if(final&&(!post.title.trim()||!post.text.trim()))return '请填写标题和正文。'
 if(post.access==='password'){
  if(!tempPass.trim()||tempPass==='0'||(tempPass!==cfg.password&&!/^[a-zA-Z0-9_.@!-]{1,32}$/.test(tempPass)))return '请填写阅读密码，可用 1–32 位字母、数字或 - _ . @ ! ，不能仅填 0。'
  if(post.expiry==='custom'&&!post.until)return '请指定密码到期时间。'
 }
 if(post.schedule==='at'&&!post.when)return '请填写站点时区下的发布时间。'
 return ''
}
function flushTag(){
 const field=$('#tag',modal.open?modal:root)
 if(field?.value.trim())addTag(field)
}
async function save(manual=true){
 if(publishing)return
 syncText()
 if(manual)flushTag()
 clearTimeout(timer)
 if(saving){const ok=await saving;if(!ok||!dirty)return ok;return save(manual)}
 if(busy){if(manual)notice('请等待当前操作完成。');return false}
 const issue=validate(false)
 if(issue){if(manual)notice(issue);return false}
 const current=revision
 const submitted=clone(post)
 const task=host.save(submitted,tempPass).then(cid=>{
  cfg.cid=cid;dirty=current!==revision;failed=false
  lastSave=new Date().toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit'})
  snapshot(submitted)
  if(manual)notice(cfg.published?'修订草稿已保存，原文未更新':'已保存到 Typecho 草稿')
  return true
 }).catch(e=>{failed=true;dirty=true;notice(e.message);return false}).finally(()=>{saving=null;status()})
 saving=task;status();return task
}
function snapshot(value=post){
 if(value.title!==snapshots[0]?.post.title||value.text!==snapshots[0]?.post.text)
   snapshots=[{post:{title:value.title,text:value.text},time:Date.now()},...snapshots].slice(0,8)
}
function publish(){
 flushTag()
 if(busy)return notice('图片上传或分类创建完成后再发布。')
 const problem=validate(true)
 const vis=cfg.permissions.find(x=>x[0]===post.access)?.[1]||''
 const label=publishLabel()
 dialog('publish','确认'+label,`<div class="final"><h2>${esc(post.title||'未填写标题')}</h2>
 <p>${esc(categoryName())}　·　${stats()}</p>
 <dl><dt>访问权限</dt><dd>${esc(vis)}</dd><dt>发布时间</dt><dd>${post.schedule==='now'?'立即':esc(post.when.replace('T',' '))}</dd><dt>评论</dt><dd>${post.comments?'允许':'关闭'}</dd></dl>
 ${problem?'<p class="alert">'+problem+'</p>':''}<div class="end">${btn('close','','继续编辑')+(problem?btn('fix','Settings2','去修改','修改设置','primary'):btn('done','Check','确认'+label,'确认'+label,'primary'))}</div></div>`)
}
async function finish(){
 if(publishing||busy)return
 publishing=true;clearTimeout(timer)
 const button=$('[data-act=done]',modal);button.disabled=true
 try{
   if(saving&&!await saving)throw Error('草稿未保存成功，请重试。')
   host.publish(post,tempPass)
 }catch(e){publishing=false;button.disabled=false;$('.final',modal).prepend(Object.assign(document.createElement('p'),{className:'alert',textContent:e.message}));status()}
}
function guide(){
 dialog('guide','山间写作',`<div class="guide"><p>本页连接 Typecho。${cfg.auto?'修改后停顿约 5 秒会保存草稿。':'自动保存已关闭。'}按 Ctrl / ⌘ + S 可保存草稿，已发布文章会保存修订版。点击发布或更新后还需要确认。</p>
 <p>顶部可随时切换写作布局。复杂 Markdown 可使用双栏源码模式。检测到 HTML 或摘要分隔符时自动保留源码，避免改写旧内容。预览仅供排版参考。</p>
 <p>本机图片通过本站附件接口上传。图床链接直接写入正文，导出 ZIP 包含 Markdown 和本站附件，图床图片保留链接。选中图片后可继续在后面插图。</p>
 <p>返回原生编辑器可继续填写食记、自定义字段等附加信息。当前编辑内容会带回原表单，请记得保存。</p>
 <div class="end">${btn('close','','继续编辑')+btn('native','ArrowUpRight','原生编辑器','切换至 Typecho 原生编辑器','primary')}</div></div>`)
}
function versionModal(){
 dialog('history','本次写作历史',`<p class="sub">当前标签页最多保留 8 个版本，刷新或离开会清空。恢复时仅替换标题和正文，发布设置和密码保持不变。</p>
 ${btn('checkpoint','Plus','留存当前版本','留存当前版本','border')}<div class="versions">${snapshots.map((v,i)=>btn('restore-'+i,'History','<b>'+esc(v.post.title||'未命名')+'</b><small>'+new Date(v.time).toLocaleTimeString('zh-CN')+'　·　'+v.post.text.length+' 字符　·　恢复</small>','恢复这个版本','guide-row')).join('')}</div>`)
}
async function download(){
 const name=archiveName(post.title)
 const entries={},article=clone(post),paths=new Map()
 const plan=imagePlan(article.text,md,normPicture)
 let n=0,total=0,missing=0
 notice('正在整理 Markdown 和本站配图…')
 for(const src of attachmentURLs){
   if(!plan.urls.has(src)&&normPicture(article.cover)!==src)continue
   if(new URL(src).origin!==parent.location.origin)continue
   const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000)
   try{
     const res=await fetch(src,{signal:ctl.signal,credentials:'same-origin',redirect:'error'})
     const mime=(res.headers.get('content-type')||'').split(';')[0].trim()
     if(!res.ok||!/^image\/(png|jpeg|webp|gif)$/.test(mime))throw Error()
     const file=await res.blob()
     if(total+file.size>48*1024*1024)throw Error()
     const path='images/image-'+(++n)+'.'+mime.slice(6).replace('jpeg','jpg')
     entries[path]=new Uint8Array(await file.arrayBuffer())
     total+=file.size
     paths.set(src,path)
   }catch{missing++}
   finally{clearTimeout(timer)}
 }
 entries[name+'.md']=strToU8('# '+article.title+'\n\n'+plan.apply(paths))
 const url=URL.createObjectURL(new Blob([zipSync(entries,{level:0})],{type:'application/zip'}))
 const a=document.createElement('a');a.download=name+'.zip';a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),4000)
 notice(missing?'已导出，部分图片无法打包，保留原链接':'已导出 Markdown 和 '+n+' 张本站图片')
}

const notice=s=>{let bar=$('#toast');bar.textContent=s;bar.hidden=false;clearTimeout(tipTimer);tipTimer=setTimeout(()=>bar.hidden=true,2600)}
const md=new MarkdownIt({html:false,linkify:false,breaks:true})
md.renderer.rules.image=(tokens,i)=>{let alt=tokens[i].content,source=imgUrl(tokens[i].attrGet('src'));return source?`<img alt="${esc(alt)}" referrerpolicy="no-referrer" src="${esc(source)}">`:`<span class="absent">[图片 · ${esc(alt||'请通过链接添加图片')}]</span>`}
md.renderer.rules.link_open=(tokens,i)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(tokens[i].attrGet('href'))}">`

function highlighted(text,lang){
 const styled=paint(text,lang)
 return '<pre class="sj-highlight" data-language="'+esc(styled.label)+'"><code>'+(styled.html||esc(text))+'</code></pre>'
}
md.renderer.rules.fence=(all,i)=>highlighted(all[i].content.replace(/\n$/,''),all[i].info)
md.renderer.rules.code_block=(all,i)=>highlighted(all[i].content.replace(/\n$/,''))
function codeDialog(){
 const sel=editor?.state.selection, inRich=editor?.isActive('codeBlock')
 const range=cm?.state.selection.main
 const block=cm&&fences(md,cm.state).find(b=>range.from>=b.from&&range.to<=b.to)
 if(block&&!block.simple)return notice('嵌套代码块请直接修改 Markdown 围栏后的语言')
 const updating=block||inRich
 const current=normalize(block?.lang||editor?.getAttributes('codeBlock').language)
 const list=languages.some(x=>x[0]===current)?languages:[...languages,[current,current]]
 const sample=block?block.code:inRich?sel.$from.parent.textContent:cm?pickedText():editor.state.doc.textBetween(sel.from,sel.to,'\n')
 dialog('code',''+(updating?'编辑代码块':'插入代码块'),`<form class="code-form">
 <div class="code-controls"><label>代码语言<select name="language">${options(list,current)}</select></label>
 <output></output></div>
 <textarea name="code" aria-label="代码内容" spellcheck="false" placeholder="在这里粘贴或输入代码" required></textarea>
 <div class="prose sample"></div>
 <div class="end">${btn('close','','取消')}<button type="submit" class="primary">${updating?'更新代码块':'插入代码块'}</button></div></form>`,'code-dialog')
 const form=$('.code-form'),area=form.elements.code,language=form.elements.language
 area.value=sample
 function previewCode(){
  const v=area.value,lang=language.value,res=paint(v,lang)
  $('output',form).textContent=!lang&&v?'识别为 '+res.label:''
  area.setCustomValidity('')
  $('.sample',form).innerHTML=v?highlighted(v,lang):''
 }
 area.oninput=language.onchange=previewCode
 area.onkeydown=e=>{if(e.key==='Tab'&&!e.shiftKey){e.preventDefault();area.setRangeText('    ',area.selectionStart,area.selectionEnd,'end');previewCode()}}
 form.onsubmit=e=>{
  e.preventDefault()
  const code=area.value,lang=language.value
  if(!code.trim()){area.setCustomValidity('请输入代码');area.reportValidity();return}
  const fence=String.fromCharCode(96).repeat(Math.max(3,...(code.match(/\x60+/g)||[]).map(v=>v.length+1)))
  const full=fence+lang+(block?.info.slice(block.lang.length)||'')+'\n'+code+'\n'+fence
  if(editor&&fence.length>3){notice('代码内含 Markdown 围栏，请在双栏模式插入');return}
  close()
  if(cm){
   if(block)return insertCM(full,full.length,full.length,block.from,block.to)
   return insertBlock(full)
  }
  const content={type:'codeBlock',attrs:{language:lang||null},content:[{type:'text',text:code}]}
  const at=inRich?{from:sel.$from.before(),to:sel.$from.after()}:{from:sel.from,to:sel.to}
  editor.chain().focus().insertContentAt(at,content).run()
 }
 previewCode();area.focus()
}
function tableDialog(){
 const inside=editor?.isActive('table')
 const actions=[['addRowBefore','上方加行'],['addRowAfter','下方加行'],['addColumnBefore','左侧加列'],['addColumnAfter','右侧加列'],['deleteRow','删除当前行'],['deleteColumn','删除当前列']]
 if(inside){
  dialog('table','调整表格','<div class="table-actions">'+actions.map(([cmd,text])=>btn('grid-'+cmd,cmd.startsWith('add')?'Plus':'Minus',text,text,'border')).join('')+'</div>')
  return
 }
 dialog('table','插入表格',`<form class="grid-form">
 <div class="grid-size"><label>行数（含表头）<input type="number" name="rows" value="3" min="2" max="60" required></label>
 <label>列数<input type="number" name="cols" value="3" min="1" max="12" required></label></div>
 <div class="grid-demo" aria-hidden="true"></div>
 <div class="end">${btn('close','','取消')}<button class="primary" type="submit">插入表格</button></div></form>`)
 const form=$('.grid-form'),demo=$('.grid-demo')
 function size(){return [form.elements.rows.valueAsNumber,form.elements.cols.valueAsNumber]}
 form.oninput=()=>{
  const [r,c]=size()
  demo.style.gridTemplateColumns='repeat('+c+',1fr)'
  demo.innerHTML=form.checkValidity()?'<i></i>'.repeat(r*c):''
  for(const cell of [...demo.children].slice(0,c))cell.className='th'
 }
 form.oninput()
 form.onsubmit=e=>{
  e.preventDefault()
  const [rows,cols]=size()
  close()
  if(cm){
   const lines=Array.from({length:rows+1},(_,i)=>'| '+Array.from({length:cols},(_,j)=>i===0?'列 '+(j+1):i===1?'---':' ').join(' | ')+' |')
   return insertBlock(lines.join('\n'))
  }
  editor.chain().focus().insertTable({rows,cols,withHeaderRow:true}).run()
 }
}
function lineControl(){
 return btn('spacing','ListChevronsUpDown','','调整行距','spacing')
}
function adjustSpacing(node){
 const pop=$('#pop'),r=node.getBoundingClientRect()
 pop.className='line-pop'
 pop.innerHTML=`<label>正文行距 <output>${leading.toFixed(2)}</output></label><input type="range" aria-label="正文行距" min="1.3" max="2.6" step=".05" value="${leading}"><div>紧凑<button type="button">恢复默认</button>宽松</div>`
 pop.style.left=Math.max(8,Math.min(innerWidth-247,r.right-230))+'px';pop.style.top=(r.bottom+6)+'px';pop.hidden=false
 const slider=$('input',pop)
 slider.oninput=()=>{
  leading=Number(slider.value)
  $('output',pop).value=leading.toFixed(2)
  document.documentElement.style.setProperty('--sj-leading',leading)
  cm?.requestMeasure();persist()
 }
 $('button',pop).onclick=()=>{slider.value='1.9';slider.oninput()}
 slider.focus()
}

function stats(){
 const plain=post.text.replace(/!?\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/[#_*\x60~|>\s\-]/g,'')
 const count=Array.from(plain).length
 return count+' 字　·　约 '+Math.max(1,Math.ceil(count/400))+' 分钟阅读'
}
function toggleTheme(){night=!night;document.documentElement.classList.toggle('night',night);$('#night').innerHTML=icon(night?'Sun':'Moon');persist()}
const tools=[
 ['undo','Undo2','撤销 Ctrl+Z'],['redo','Redo2','重做 Ctrl+Shift+Z'],0,['format','', '段落格式'],0,['bold','Bold','粗体 Ctrl+B'],['italic','Italic','斜体 Ctrl+I'],['strike','Strikethrough','删除线'],0,['quote','TextQuote','引用'],['list','List','无序列表'],['order','ListOrdered','有序列表'],0,['link','Url','链接 Ctrl+K'],['image','ImagePlus','插入图片'],['pick','Bookmark','插入拾光收藏'],['table','Table2','表格'],['code','CodeXml','代码块'],['rule','Minus','分隔线']
]
function toolbar(){
 return `<div class="tools" role="toolbar" aria-label="排版工具">${tools.map(a=>!a?'<i></i>':a[0]==='format'?btn('format','','正文 '+icon('ChevronDown',13),'段落和标题','format'):btn(a[0],a[1],'',a[2])).join('')+btn('more','Ellipsis','','更多工具')}</div>`
}
const modes=[['a','Columns2','双栏对照'],['b','Feather','沉浸写作'],['c','PanelsTopLeft','发布工作台']]
function titleBox(){return `<textarea class="title" rows="1" maxlength="160" aria-label="文章标题" placeholder="输入文章标题">${esc(post.title)}</textarea>`}
function palette(){return `<label class="palette"><i></i><select aria-label="预览配色" data-opt="prev">${options(themes,prev)}</select>${icon('ChevronDown',13)}</label>`}
function meta(){
 return `<button class="meta" data-act="settings" aria-label="分类与标签">${icon('Folder',15)}<span>${esc(categoryName())}</span><i></i>${post.tags.slice(0,3).map(x=>'<span># '+esc(x)+'</span>').join('')}</button>`
}
function common(){
 return `<header class="top">
 <button class="brand" data-act="guide" title="使用说明与原生编辑器">${logo}<b>山间写作</b>${icon('ChevronDown',14)}</button>
 <nav aria-label="选择布局">${modes.map(([k,i,n])=>btn('mode-'+k,i,'<b>'+k.toUpperCase()+'</b> '+n,n,k===m?'on':'')).join('')}</nav>
 <div class="actions">${btn('history','History','','草稿历史','minor')}<button id="night" aria-label="切换深浅色" title="切换深浅色" data-act="night">${icon(night?'Sun':'Moon')}</button><i></i>${btn('preview','Eye','预览','预览文章','preview-btn')+btn('publish','Send',publishLabel(),publishLabel(),'primary')}</div>
 </header>`
}
function foot(){
 return `<footer><div>${btn('native','ArrowUpRight','原生编辑器','返回 Typecho 原生编辑器','about')}<i></i><span id="words"></span></div>
 <div><span id="saveStatus"></span>${btn('save','FileText','存草稿','保存草稿 Ctrl+S','save')+btn('download','FileDown','','导出 Markdown 和图片')}</div></footer>`
}
const viewBtn=()=>`<div class="switch">${btn('write','PencilLine','写作','写作',mobilePreview?'':'on')+btn('read','Eye','预览','实时预览',mobilePreview?'on':'')}</div>`
function double(){
 return `<section class="double">
 <div class="headline"><div>${titleBox()}${meta()}</div>${btn('settings','SlidersHorizontal','文章设置','文章设置','border')+viewBtn()}</div>
 <div class="duo ${mobilePreview?'read':''}">
 <section class="pane"><div class="bar">${toolbar()}</div><div id="source"></div></section>
 <section class="pane"><div class="bar readbar"><strong>${icon('BookOpen')}实时预览</strong><div>${palette()}<i></i>${btn('linkscroll',linked?'Link2':'Link2Off','同步滚动','切换同步滚动',linked?'active':'')}</div></div><div id="render" class="prose skin" data-skin="${prev}"></div></section></div></section>`
}
const inspectMD=new MarkdownIt({html:true})
function needsSource(){
 const html=t=>t.type==='html_block'||t.type==='html_inline'||t.children?.some(html)
 return post.text.includes('<!--more-->')||inspectMD.parse(post.text,{}).some(html)
}
const keepRaw='检测到 HTML 或摘要分隔符，已保留 Markdown 源码'
function quiet(){
 return `<section class="quiet ${source?'raw':''}">
 <div class="floatLeft">${btn('outline','ListTree','目录','文章目录')}</div>
 <div class="floatRight">${lineControl()+btn('settings','SlidersHorizontal','','文章设置')+btn('focus','Maximize2','专注','切换专注模式')}</div>
 <article class="sheet"><div class="eyebrow"><i></i><span>${esc(categoryName())}</span><i></i></div>${titleBox()}${meta()}${source?'<div class="raw-note">检测到 HTML 或摘要分隔符，已保留 Markdown 源码</div><div id="source"></div>':'<div class="prose" id="rich"></div>'}</article>
 <div class="floating">${toolbar()}</div></section>`
}
function bench(){
 return `<section class="bench ${left?'':'no-left'}">
 <aside class="library"><div class="row">${btn('outline','ListTree','目录','文章目录',tab==='outline'?'active':'')+btn('assets','Images','素材','素材库',tab==='assets'?'active':'')}</div><div id="sideList"></div></aside>
 <section class="desk"><div class="desk-top">${btn('left','PanelLeft','','切换目录和素材库')+btn('assets','Images','素材','素材库','mobileAssets')}<div class="switch">${btn('rich','Feather','可视化','可视化编辑',!source?'on':'')+btn('source','CodeXml','源码','Markdown 源码',source?'on':'')}</div>${btn('settings','PanelRight','','编辑文章设置','mobileCfg')}</div>
 <div class="card"><div class="bar">${toolbar()}</div><div class="workpaper">${titleBox()}${source?'<div id="source"></div>':'<div class="prose" id="rich"></div>'}</div></div></section>
 <aside class="config"></aside></section>`
}

function categoryKey(s){return s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ')}
function categoryPicker(){
 return `<div class="category-field">
 <div class="category-head"><span>分类</span>${cfg.categoryUrl?'<button type="button" data-act="new-category" aria-expanded="false">'+icon('Plus',14)+'新建分类</button>':''}</div>
 <select aria-label="分类" data-key="category">${options(choices.map(x=>[x.id,'　'.repeat(x.depth)+x.name]),post.category)}</select>
 ${cfg.categoryUrl?`<form class="new-category" hidden>
 <input name="name" aria-label="新分类名称" autocomplete="off" placeholder="输入分类名称" maxlength="32" required>
 <p>将立即创建站点顶层分类并选用于本文，重名时复用已有分类。</p>
 <div class="row">${btn('cancel-category','','取消')}<button type="submit" class="primary">创建并选用</button></div>
 </form>`:''}<small class="category-status" role="status"></small>
 ${choices.length>1?`<details class="extra-cat"><summary>更多分类${post.others.length?' · 已附加 '+post.others.length+' 项':''}</summary>
 ${choices.filter(x=>x.id!==post.category).map(x=>`<label><input type="checkbox" data-other="${esc(x.id)}" ${post.others.includes(x.id)?'checked':''}>${esc(x.name)}</label>`).join('')}</details>`:''}
 </div>`
}
function toggleCategory(node,open){
 if(busy)return
 const section=node.closest('.category-field'),form=$('.new-category',section),toggle=$('[data-act=new-category]',section)
 $('.category-status',section).textContent=''
 toggle.setAttribute('aria-expanded',String(open))
 form.hidden=!open
 if(open){form.reset();form.elements.name.setCustomValidity('');form.elements.name.focus()}
 else toggle.focus()
}
function chooseCategory(id){
 post.others=post.others.filter(x=>x!==id)
 post.category=id;mark();updateSettings()
}
document.addEventListener('submit',async e=>{
 const form=e.target
 if(!form.matches('.new-category'))return
 e.preventDefault()
 if(busy||publishing)return
 const input=form.elements.name,name=input.value.trim().replace(/\s+/g,' ')
 if(!name){input.setCustomValidity('请输入分类名。');input.reportValidity();return}
 const panel=form.closest('.config')
 try{
  busy=true;status()
   const row=await host.category(name)
  if(!choices.some(x=>x.id===row.id))choices.push(row)
  chooseCategory(row.id)
   $('.category-status',panel).textContent=row.exists?'已选用同名分类。':'已创建并选用分类。'
 }catch(err){$('.category-status',panel).textContent=err.message}
 finally{busy=false;status();if(dirty&&cfg.auto)mark()}
})
function settings(){
 const cover=imgUrl(post.cover)
 const expiry=[['','长期有效'],['3600','1 小时'],['86400','24 小时'],['604800','7 天'],['2592000','30 天'],['custom','指定到期时间']]
 const password=post.access==='password'
 return `<div class="cfg-title"><b>${icon('SlidersHorizontal')}文章设置</b>${drawer?btn('close','X','','关闭'):''}</div>
 <section>${cfg.canCover?`<label>文章封面</label><button class="cover" data-act="cover">${cover?'<img referrerpolicy="no-referrer" src="'+esc(cover)+'" alt="文章封面"><span>'+icon('ImagePlus',14)+' 更换</span>':icon('ImagePlus')+' 选择封面'}</button>${post.cover?btn('remove-cover','X','移除封面'):''}`:''}
 ${categoryPicker()}
 <label>标签</label><div class="tagField">${post.tags.map((s,i)=>btn('tag-'+i,'',esc(s)+icon('X',12),'移除 '+s)).join('')}<input id="tag" placeholder="添加标签 ↵" maxlength="70" aria-label="添加标签"></div>
 <label>固定链接别名<input data-key="slug" value="${esc(post.slug)}" placeholder="留空自动生成"></label></section>
 <section><label>可见范围<select data-key="access">${options(cfg.permissions,post.access)}</select></label>
 ${password?`<div class="pwd"><div class="row"><input type="${showPass?'text':'password'}" data-password value="${esc(tempPass)}" placeholder="输入阅读密码" maxlength="32" autocomplete="off" aria-label="阅读密码">${btn('showpass','Eye','',showPass?'隐藏密码':'显示密码')}</div>
 <div class="row">${btn('random','RefreshCw','随机','生成随机密码')+(cfg.fixed?btn('fixed','LockKeyhole','固定','使用主题的固定密码'):'')}</div>
 ${cfg.expiry?`<label>密码有效期<select data-key="expiry">${options(expiry,post.expiry)}</select></label>
 ${post.expiry==='custom'?`<input type="datetime-local" step="1" data-key="until" aria-label="密码到期时间" value="${esc(post.until)}">`:''}<small>按站点时间计算，到期后原密码失效。</small>`:''}</div>`:''}
 <label>发布时间<select data-key="schedule">${options([['now',cfg.published?'更新为当前时间':'立即发布'],['at','指定时间（站点时区）']],post.schedule)}</select></label>
 ${post.schedule==='at'?`<input type="datetime-local" data-key="when" aria-label="发布时间" value="${esc(post.when)}"><small>可保留原日期或选择未来时间定时发布。</small>`:''}
 <label class="comment">允许评论<input type="checkbox" data-key="comments" ${post.comments?'checked':''}></label>
 </section><section class="last">${btn('save','FileText','保存草稿','保存到本站','border')+btn('publish','Send',publishLabel(),publishLabel(),'primary')}</section>`
}
const pickIndex=new Map(picks.map(p=>[p[3],p]))
const pickSearch=picks.map(p=>categoryKey([p[1],p[2],p[3],p[4],p[8]].join(' ')))
function picksList(){
 if(!picks.length)return '<p class="sub">暂无可选收藏。启用山间收藏并添加条目后，可在这里引用。</p>'
 const tabs=[['','全部'],['anime','动漫'],['book','图书'],['food','食记']]
 return `<section class="pick-panel"><input type="search" placeholder="搜索标题、作者或 ID" aria-label="搜索拾光收藏"><div class="pick-tabs">${tabs.map(([type,name])=>{
  const count=type?picks.filter(p=>p[5]===type).length:picks.length
  return count?'<button type="button" data-kind="'+type+'" aria-pressed="'+(!type)+'">'+name+' <small>'+count+'</small></button>':''
 }).join('')}</div><div class="picks">${pickRows()}</div></section>`
}
function pickRows(kind='',filter=''){
 const words=categoryKey(filter).split(' ')
 return picks.map(([ic,n,label,id,creator,type],i)=>{
  if(kind&&type!==kind||!words.every(s=>pickSearch[i].includes(s)))return ''
  return `<button type="button" data-act="pick-${i}" title="插入${esc(n)}"><em>${esc(ic)}</em><span><b>${esc(n)}</b><small>${esc(creator||label)}</small></span>${icon('Plus',15)}</button>`
 }).join('')||'<p class="sub" role="status">没有匹配的收藏，试试其他关键词。</p>'
}
function filterPicks(node){
 const panel=node.closest('.pick-panel'),kind=$('[aria-pressed=true]',panel).dataset.kind
 const list=$('.picks',panel)
 list.innerHTML=pickRows(kind,$('input',panel).value)
 list.scrollTop=0
}
function insertPick(i){
 const [,title,,id]=picks[i]
 close()
 const label='拾光 · '+title.replace(/[\n\r]+/g,' ')
 const href='#sj-pick-'+id
 if(cm)insertBlock('['+label.replace(/([\\\x60*_[\]<>!~|])/g,'\\$1')+']('+href+')')
 else{
  const cursor=editor.state.selection.$from
  // 收藏独占一段，避免被序列化到表格、列表、引用或代码的正文里。
  const anchored=cursor.depth>1||cursor.parent.type.name!=='paragraph'||editor.isActive('link')
  const paragraph={type:'paragraph',content:[{type:'text',text:label,marks:[{type:'link',attrs:{href}}]}]}
  const pair=[paragraph,{type:'paragraph'}]
  if(anchored&&cursor.depth)editor.chain().focus().insertContentAt(cursor.after(1),pair).run()
  else editor.chain().focus().insertContent(pair).run()
 }
}
function pickCard(id,fallback){
 const row=pickIndex.get(id)
 if(!row)return '<p class="absent">'+esc(fallback||'此条拾光收藏暂不可用')+'</p>\n'
 const [,name,kind,,creator,,,,status]=row
 return '<div class="sj-ref"><small>'+esc(kind+(status?' · '+status:''))+'</small><strong>'+esc(name)+'</strong>'+(creator?'<small>'+esc(creator)+'</small>':'')+'</div>\n'
}
md.renderer.rules.paragraph_open=(tokens,i,opts,env,self)=>{
 const inline=tokens[i+1],children=inline?.children
 const id=children?.length===3&&children[0].type==='link_open'&&children[0].attrGet('href')?.match(/^#sj-pick-([\w.-]{1,64})$/)?.[1]
 const old=inline?.content.match(/^<div class=["']shanjian-collection-slot["'] data-sj-item=["']([\w.-]{1,64})["']>\s*<\/div>$/)
 if(id||old){
  const html=pickCard(id||old[1],id?children[1].content:'')
  inline.children=[];tokens[i+2].hidden=true
  return html
 }
 return self.renderToken(tokens,i,opts)
}
function titles(){
 const list=[]
 let fence=''
 post.text.split('\n').forEach((line,i)=>{
   const f=line.match(/^\s{0,3}(\x60{3,}|~{3,})/)
   if(f){if(!fence)fence=f[1];else if(f[1].startsWith(fence))fence='';return}
   if(fence)return
   const a=line.match(/^(#{1,6}) +(.+)/)
   if(a)list.push({name:a[2].replace(/[*_\x60]/g,''),n:a[1].length,line:i})
 })
 return list
}
function outline(){
 return `<div class="outline">${btn('jump--1','','文章开头','文章开头','start')}${titles().map((x,i)=>`<button data-act="jump-${i}" style="padding-left:${10+Math.max(0,x.n-2)*14}px"><small>${String(i+1).padStart(2,'0')}</small>${esc(x.name)}</button>`).join('')||'<p>添加小标题后，会自动生成目录。</p>'}</div>`
}
function pictureURL(value){
 const raw=String(value||'').trim()
 if(!/^https?:\/\/[^/]/i.test(raw)||/[\u0000-\u001f\u007f\\]/.test(raw))return ''
 try{
   const u=new URL(raw)
   if(!u.hostname||u.username||u.password)return ''
   return u.href.replace(/\(/g,'%28').replace(/\)/g,'%29')
 }catch{return ''}
}
function imageAlt(value){
 return String(value||'').trim().replace(/[\r\n]+/g,' ').replace(/\[/g,'［').replace(/\]/g,'］').replace(/\\/g,'＼').slice(0,100)||'插图'
}
const remoteImages=new Map()
const attachmentURLs=new Set()
function normPicture(k){
 if(typeof k!=='string')return ''
 if(/^\/(?!\/)/.test(k))return pictureURL(new URL(k,cfg.site).href)
 return pictureURL(k)
}
function rememberAttachment(k,alt){
 const url=normPicture(k)
 if(!url)return
 remoteImages.set(url,imageAlt(alt))
 attachmentURLs.add(url)
}
for(const row of cfg.attachments)rememberAttachment(row.url,row.alt)
function seedImages(tokens){
 for(const t of tokens){
  if(t.type==='image'){
   const link=normPicture(t.attrGet('src'))
   if(link&&!remoteImages.has(link))remoteImages.set(link,imageAlt(t.content))
  }else if(t.children)seedImages(t.children)
 }
}
seedImages(md.parse(post.text,{}))
const existingCover=normPicture(post.cover)
if(existingCover&&!remoteImages.has(existingCover))remoteImages.set(existingCover,'封面')
function imageKeys(){return [...remoteImages.keys()]}
function imgUrl(k){return normPicture(k)}
async function receive(file){
 if(busy||publishing)return
 if(!file||!/^image\/(jpeg|webp|png|gif)$/.test(file.type))return notice('请选择 JPG、PNG、WebP 或 GIF')
 if(file.size>12*1024*1024)return notice('图片大小请控制在 12 MB 内')
 const isCover=coverNext,origin=popup
 busy=true;status()
 try{
   let blob=file
   const ext=file.type.split('/')[1].replace('jpeg','jpg')
   let name='writer-'+Date.now()+'.'+ext
   if(cfg.webp&&['jpg','png'].includes(ext)&&window.createImageBitmap){
     const bitmap=await createImageBitmap(file)
     const scale=Math.min(1,1440/Math.max(bitmap.width,bitmap.height))
     const c=document.createElement('canvas')
     c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale))
     c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
     const webp=await new Promise(resolve=>c.toBlob(resolve,'image/webp',.88))
     if(webp?.type==='image/webp'){blob=webp;name=name.replace(/\.\w+$/,'.webp')}
   }
   const url=normPicture(await host.upload(blob,name))
   if(!url)throw Error('附件地址无法识别，请检查附件设置。')
   rememberAttachment(url,'插图')
   if(origin===popup&&isCover===coverNext)insertImage(url)
   else updateSide()
   notice('图片已上传到本站附件')
 }catch(err){
  const message=err.message||'上传失败，请检查图片或站点设置'
  if(modal.open){
   const feedback=$('.dialogBody .sub',modal)||$('.dialogBody',modal)?.appendChild(document.createElement('p'))
   if(feedback){feedback.textContent=message;feedback.classList.add('danger')}
  }else notice(message)
 }finally{busy=false;status();if(dirty&&cfg.auto)mark()}
}

function gallery(){
 seedImages(md.parse(post.text,{}))
 return `<button class="drop" data-act="upload">${icon('Upload',20)}从本机选择图片<small>也可以拖入或粘贴图片</small></button>
 ${btn('image-url','Link2','通过链接添加图片','通过链接添加图片','url-entry border')}
 <div class="thumbs">${imageKeys().map((k,i)=>{
   const external=!attachmentURLs.has(k),name=remoteImages.get(k)||'图片 '+(i+1)
   return `<button data-act="use-${i}" title="使用${external?'图床图片 · ':''}${esc(name)}"><img referrerpolicy="no-referrer" src="${esc(imgUrl(k))}" alt="${esc(name)}">${external?'<span class="cloudmark">'+icon('Link2',13)+'</span>':''}${icon('Plus')}</button>`
 }).join('')}</div>`
}
function openGallery(isCover){
 coverNext=isCover
 dialog('images',isCover?'选择文章封面':'插入图片',gallery()+'<p class="sub">本机图片会上传至本站，单张上限 12 MB，另受站点限制。图床图片使用原链接。</p>')
}
function linkPicture(){
 const origin=popup
 dialog('image-url',coverNext?'通过链接设置封面':'通过链接添加图片',`<form class="image-form" novalidate>
 <label>图片链接<input name="src" type="url" inputmode="url" placeholder="https://图片域名/图片.jpg" autocomplete="off" spellcheck="false" required></label>
 <label>图片说明（可选）<input name="alt" placeholder="例如，薄暮里的西湖" maxlength="100"></label>
 <div class="external-preview" hidden></div>
 <p class="img-feedback" role="status"></p>
 <p class="sub">预览和插入时会从图床加载原图。链接将保留在本文素材库，正文导出时保留链接。请使用可长期访问的图片直链。</p>
 <div class="end">${btn('url-back','ChevronLeft','返回')+'<span></span>'+btn('test-url','Eye','预览','预览图床图片','border')}<button class="primary" type="submit">${coverNext?'设为封面':'插入图片'}</button></div></form>`)
 const form=$('.image-form',modal),field=form.elements.src,caption=form.elements.alt,view=$('.external-preview',form),msg=$('.img-feedback',form)
 const reset=()=>{view.replaceChildren();view.hidden=true;msg.textContent='';msg.classList.remove('alert');field.removeAttribute('aria-invalid')}
 const validate=()=>{
  const url=pictureURL(field.value)
  if(!url){
    reset();field.focus();field.setAttribute('aria-invalid','true')
    msg.classList.add('alert');msg.textContent='请填写完整的 http:// 或 https:// 图片直链，地址中不能含有账号和密码。'
  }
  return url
 }
 field.oninput=reset
 $('[data-act=url-back]',form).onclick=e=>{
   e.stopPropagation()
   if(origin==='images')openGallery(coverNext)
   else if(origin==='assets')act('assets')
   else close()
 }
 $('[data-act=test-url]',form).onclick=e=>{
   e.stopPropagation()
   reset()
   const url=validate();if(!url)return
   const image=new Image()
   image.referrerPolicy='no-referrer';image.alt=imageAlt(caption.value)
   msg.textContent='正在从图床加载…'
   image.onload=()=>{if(view.contains(image)){view.hidden=false;msg.textContent='原图尺寸　'+image.naturalWidth+' × '+image.naturalHeight+' 像素'}}
   image.onerror=()=>{if(view.contains(image)){view.hidden=true;msg.classList.add('alert');msg.textContent='图片加载失败，请检查直链、网络或图床防盗链设置。仍可插入原链接。'}}
   view.replaceChildren(image);image.src=url
 }
 form.onsubmit=e=>{
   e.preventDefault()
   const url=validate();if(!url)return
   const alt=imageAlt(caption.value.trim()||remoteImages.get(url))
   remoteImages.set(url,alt);insertImage(url);persist()
 }
 field.focus()
}
function assetsSide(){return gallery()+'<b class="subtitle">拾光收藏</b>'+picksList()}
function updateSide(){if($('#sideList'))$('#sideList').innerHTML=tab==='outline'?outline():assetsSide()}
function renderPreview(){
 const r=$('#render')
 if(!r)return
 let progress=r.scrollTop
 r.innerHTML=post.text?md.render(post.text):'<p class="empty">输入正文，在这里查看效果。</p>'
 r.scrollTop=progress
}
// Mark the document dirty immediately. Serialize once after a burst of edits,
// or synchronously before an action reads or replaces the current document.
let pendingText=false,previewTimer,sideTimer
function syncText(){
 if(!pendingText)return
 post.text=cm?cm.state.doc.toString():editor.getMarkdown()
 pendingText=false
}
function refreshDetails(){
 syncText()
 $('#words').textContent=stats()
 if(tab==='outline')updateSide()
 else if($('#sideList .thumbs')&&post.text.includes('![')){
  const n=remoteImages.size
   seedImages(md.parse(post.text,{}))
  if(n!==remoteImages.size){
   const template=document.createElement('template')
   template.innerHTML=gallery()
   $('#sideList .thumbs').replaceWith($('.thumbs',template.content))
  }
 }
}
function textChanged(){
 pendingText=true
 mark()
 clearTimeout(previewTimer)
 clearTimeout(sideTimer)
 if($('#render'))previewTimer=setTimeout(()=>{syncText();renderPreview()},135)
 sideTimer=setTimeout(refreshDetails,230)
}
const styles=HighlightStyle.define([
 {tag:t.heading,color:'var(--accent)',fontWeight:'700',fontSize:'1.13em'},
 {tag:t.strong,color:'var(--bold)',fontWeight:'700'},
 {tag:t.emphasis,fontStyle:'italic'},
 {tag:t.strikethrough,textDecoration:'line-through'},
 {tag:t.quote,color:'var(--quote)'},
 {tag:t.link,color:'var(--url)'},
 {tag:t.url,color:'var(--url)'},{tag:t.monospace,color:'var(--code)'},{tag:t.meta,color:'var(--accent)'}
])
function makeCM(){
 cm=new CM({parent:$('#source'),state:EditorState.create({doc:post.text, extensions:[
  history(),drawSelection(),lineNumbers(),CM.lineWrapping,markdown({extensions:[GFM]}),syntaxHighlighting(styles),sourceColors(),
  keymap.of([...markdownKeymap,...defaultKeymap,...historyKeymap]),
  CM.contentAttributes.of({'aria-label':'Markdown 正文',spellcheck:'false'}),
  CM.updateListener.of(u=>{if(u.docChanged) textChanged()})
 ]})})
 renderPreview()
 const view=$('#render')
 if(view){
  const sc=cm.scrollDOM
  const sync=(a,b)=>{if(!linked||ignoreScroll===a||!a.clientHeight||!b.clientHeight)return
   ignoreScroll=b; clearTimeout(scrollTimer)
   b.scrollTop=a.scrollTop/Math.max(1,a.scrollHeight-a.clientHeight)*(b.scrollHeight-b.clientHeight)
   scrollTimer=setTimeout(()=>ignoreScroll=null,90)
  }
  sc.onscroll=()=>sync(sc,view);view.onscroll=()=>sync(view,sc)
 }
}
const InlineImage=ImageNode.extend({
 renderHTML({node}){
  const key=node.attrs.src, url=imgUrl(key)
  if(!url)return ['span',{class:'absent'},'[外部图片 · 请通过链接添加以启用预览]']
  return ['img',{src:url,referrerpolicy:'no-referrer',alt:node.attrs.alt||'',draggable:'false'}]
 }
})
function makeRich(){
 editor=new Editor({element:$('#rich'),extensions:[
   StarterKit.configure({link:{openOnClick:false,autolink:false},underline:false}),richColors,InlineImage,TableKit.configure({table:{resizable:false}}),Markdown,
   Placeholder.configure({placeholder:'开始写作…'})
 ],content:post.text,contentType:'markdown',editorProps:{attributes:{'aria-label':'可视化正文',spellcheck:'false'},
  handlePaste:(v,e)=>!!e.clipboardData?.files?.length,handleDrop:(v,e)=>!!e.dataTransfer?.files?.length},
  onUpdate:()=>{textChanged();syncButtons()},onSelectionUpdate:syncButtons})
}
function syncButtons(){
 if(!editor)return
 const map={bold:'bold',italic:'italic',strike:'strike',quote:'blockquote',list:'bulletList',order:'orderedList',code:'codeBlock',table:'table',link:'link'}
 for(let [act,name] of Object.entries(map))$('.tools [data-act='+act+']')?.classList.toggle('active',editor.isActive(name))
 const f=$('.format span');if(f)f.innerHTML=(editor.isActive('heading')?'标题 '+editor.getAttributes('heading').level:'正文')+' '+icon('ChevronDown',13)
}
function fitTitle(){
 const a=$('.title')
 if(!a)return
 a.style.height='0px';a.style.height=(a.scrollHeight+1)+'px'
}
window.addEventListener('resize',fitTitle)
function mount(){
 clearTimeout(previewTimer);clearTimeout(sideTimer)
 popup='';$('#pop').hidden=true
 cm?.destroy();cm=null;editor?.destroy();editor=null
 document.body.className='mode-'+m+(focus?' focused':'')
 document.documentElement.classList.toggle('night',night)
 if(m==='b')source=needsSource()
 if(m==='c'&&!source&&needsSource()){source=true;notice(keepRaw)}
 root.innerHTML=common()+'<main>'+(m==='a'?double():m==='b'?quiet():bench())+'</main>'+foot()
 if(m==='c'){$('.config').innerHTML=settings();updateSide()}
 if($('#source'))makeCM();else makeRich()
 if(focus) $('.floatRight').innerHTML=lineControl()+btn('focus','Minimize2','退出专注','退出专注 Esc')
 fitTitle();status();$('#words').textContent=stats();$('main').scrollTop=0
}
function insertCM(text,start=text.length,end=start,from=cm.state.selection.main.from,to=cm.state.selection.main.to){
 cm.dispatch({changes:{from,to,insert:text},selection:{anchor:from+start,head:from+end},scrollIntoView:true,userEvent:'input'});cm.focus()
}
function insertBlock(text){
 if(cm){
  const {from,to}=cm.state.selection.main
  const pre=from>0?'\n\n':'',post=to<cm.state.doc.length?'\n\n':'\n'
  insertCM(pre+text+post)
 }else editor.chain().focus().insertContent(text,{contentType:'markdown'}).run()
}
function styleText(a){
 
 if(cm){
  if(a==='undo'||a==='redo'){(a==='undo'?undo:redo)(cm);cm.focus();return}
  const {from,to}=cm.state.selection.main
  const doc=cm.state.doc, selected=doc.sliceString(from,to)
  const wraps={bold:'**',italic:'*',strike:'~~'}
  if(wraps[a]){
   const d=wraps[a],pos=from-d.length
   if(pos>=0&&doc.sliceString(pos,from)===d&&doc.sliceString(to,to+d.length)===d)return insertCM(selected,0,selected.length,pos,to+d.length)
   const val=selected||({bold:'粗体',italic:'斜体',strike:'删除线'})[a]
   return insertCM(d+val+d,d.length,d.length+val.length)
  }
  if(a==='rule')return insertBlock('---')
  const p=doc.lineAt(from),q=doc.lineAt(Math.max(from,to-1))
  const val=doc.sliceString(p.from,q.to)
  const pre={quote:'> ',list:'- ',order:'1 ',h1:'# ',h2:'## ',h3:'### ',h4:'#### ',paragraph:''}[a]
  if(pre===undefined)return
  const v=val.split('\n').map((l,i)=>{
   const prefix=a==='order'?(i+1)+'. ':pre
   return (prefix&&l.startsWith(prefix)?'':prefix)+l.replace(/^(#{1,6}|>|[-+*]|\d+\.) /,'')
  }).join('\n')
  insertCM(v,v.length,v.length,p.from,q.to)
 }else{
  const cmd={undo:'undo',redo:'redo',bold:'toggleBold',italic:'toggleItalic',strike:'toggleStrike',quote:'toggleBlockquote',list:'toggleBulletList',order:'toggleOrderedList',rule:'setHorizontalRule',paragraph:'setParagraph'}[a]
  const chain=editor.chain().focus()
  if(cmd) chain[cmd]().run()
  else if(/^h[1-4]$/.test(a))chain.toggleHeading({level:+a.slice(1)}).run()
 }
}
function pickedText(){if(cm){const {from,to}=cm.state.selection.main;return cm.state.sliceDoc(from,to)}
 const {from,to}=editor.state.selection;return editor.state.doc.textBetween(from,to,' ')}
function jump(i){
 close()
 if(i<0){$('.title').focus();$('.title').scrollIntoView({block:'center'});return}
 if(cm){
  const heading=titles()[i]
  if(!heading)return updateSide()
  const n=cm.state.doc.line(heading.line+1)
  cm.dispatch({selection:{anchor:n.from},effects:CM.scrollIntoView(n.from,{y:'center'})});cm.focus();if(m==='b')requestAnimationFrame(()=>cm?.domAtPos(n.from).node.parentElement?.scrollIntoView({block:'center'}))
 }else{
  const item=$$('#rich :is(h1,h2,h3,h4,h5,h6)')[i]
  if(item){editor.commands.focus(editor.view.posAtDOM(item,0),{scrollIntoView:false});item.scrollIntoView({block:'center',behavior:'smooth'})}
 }
}

function dialog(kind,title,body,cls=''){
 popup=kind;modal.className=cls
 modal.innerHTML=`<div class="dialogTitle"><b>${esc(title)}</b>${btn('close','X','','关闭')}</div><div class="dialogBody">${body}</div>`
 if(!modal.open)modal.showModal()
 $('.dialogBody',modal).scrollTop=0
}
function close(){
 if(modal.open)modal.close()
 modal.innerHTML='';popup='';drawer=false;coverNext=false;$('#pop').hidden=true
}
function config(){
 if(m==='c'&&$('.config').offsetWidth){$('.config').scrollTop=0;$('.config select').focus();return}
 drawer=true;popup='settings';modal.className='drawer';modal.innerHTML='<div class="config">'+settings()+'</div>';modal.showModal()
}
function updateSettings(){
 $$('.config').forEach(n=>{let y=n.scrollTop;n.innerHTML=settings();n.scrollTop=y})
 let a=$('.meta');if(a)a.outerHTML=meta();if($('.eyebrow span'))$('.eyebrow span').textContent=categoryName()
}
function preview(){
 dialog('preview','文章预览',`<div class="previewtools"><div class="switch">${btn('wide','Laptop','电脑','电脑预览',phone?'':'on')+btn('narrow','Smartphone','手机','手机预览',phone?'on':'')}</div>${palette()}</div><div class="prscroll"><article class="skin prose ${phone?'phone':''}" data-skin="${prev}"><small>guest@blog:~$ cat posts/${esc(post.slug||'draft')}</small><h1>${esc(post.title||'无标题文章')}</h1><small>${esc(categoryName())}　·　${stats()}</small>${md.render(post.text)}</article></div>`,'previewModal')
}
function mode(n){
 close()
 if(m===n)return
 if(cm){snapshot();persist()}
 focus=false;source=false;mobilePreview=false;m=n
 
 mount()
}
function insertImage(k){
 const isCover=coverNext;coverNext=false;close()
 if(!imgUrl(k))return
 const alt=remoteImages.get(k)||'插图'
 if(isCover){post.cover=k;mark();updateSettings();updateSide();if(m!=='c'||!$('.config').offsetWidth)config();return}
 if(cm)insertBlock('!['+alt+']('+k+')')
 else{
   const selection=editor.state.selection
   // 文章以图片开头时，编辑器可能默认选中首图。插入新图时保留它。
   if(selection.node?.type.name==='image')editor.chain().focus().insertContentAt(selection.to,{type:'image',attrs:{src:k,alt}}).run()
   else editor.chain().focus().setImage({src:k,alt}).run()
 }
 updateSide()
}
function updateMobile(){
 const read=$('.double .duo');if(!read)return
 read.classList.toggle('read',mobilePreview);$('.headline .switch').outerHTML=viewBtn()
 if(!mobilePreview)cm?.requestMeasure()
}
function act(a,node){
 syncText()
 const pop=$('#pop')
 const wasOpen=!pop.hidden;pop.hidden=true
 if(publishing)return
 if(a.startsWith('extra-')){close();return act(a.slice(6),node)}
 if(a==='more')return dialog('tools','排版工具','<div class="tool-grid">'+tools.filter(x=>x&&x[1]).map(([key,ic,label])=>btn('extra-'+key,ic,label.split(' Ctrl')[0])).join('')+'</div>')
 if(a.startsWith('mode-'))return mode(a.slice(5))
 if(a.startsWith('jump-'))return jump(+a.slice(5))
 if(/^grid-(addRowBefore|addRowAfter|addColumnBefore|addColumnAfter|deleteRow|deleteColumn)$/.test(a)){close();editor.chain().focus()[a.slice(5)]().run();return}
 if(a.startsWith('pick-'))return insertPick(+a.slice(5))
 if(a.startsWith('tag-')){post.tags.splice(+a.slice(4),1);mark();return updateSettings()}
 if(a.startsWith('use-'))return insertImage(imageKeys()[+a.slice(4)])
 if(a.startsWith('restore-')){
   const target=snapshots[+a.slice(8)].post
   snapshot();post.title=target.title;post.text=target.text;mark();close();mount();return notice('已恢复标题和正文，请保存')
 }
 switch(a){
 case 'code':return codeDialog()
 case 'table':return tableDialog()
 case 'spacing':if(wasOpen&&pop.className==='line-pop')return;return adjustSpacing(node)
 case 'format':{
  pop.className=''
  if(wasOpen)return
  const r=node.getBoundingClientRect();pop.innerHTML=['paragraph','h1','h2','h3','h4'].map((k,i)=>btn(k,'',i?'标题 '+i:'正文')).join('')
  pop.style.left=Math.min(innerWidth-148,r.left)+'px';pop.style.top=(r.bottom+220<innerHeight?r.bottom+5:r.top-213)+'px';pop.hidden=false;return
 }
 case 'preview':phone=false;preview();return
 case 'wide':case 'narrow':phone=a==='narrow';preview();return
 case 'publish':return publish()
 case 'fix':close();if(!post.title.trim()||!post.text.trim())return $('.title').focus();return config()
 case 'done':return finish()
 case 'native':
  flushTag()
  if(busy||saving||publishing)return notice('请等待当前操作完成。')
  close();clearTimeout(timer);return host.native(post,tempPass,dirty)
 case 'remove-cover':post.cover='';mark();return updateSettings()
 case 'settings':return config()
 case 'save':return save()
 case 'history':return versionModal()
 case 'checkpoint':snapshot();return versionModal()
 case 'guide':return guide()
 case 'close':return close()
 case 'download':return download()
 case 'night':return toggleTheme()
 case 'focus':focus=!focus;document.body.classList.toggle('focused',focus);$('.floatRight').innerHTML=focus?lineControl()+btn('focus','Minimize2','退出专注','退出专注 Esc'):lineControl()+btn('settings','SlidersHorizontal','','文章设置')+btn('focus','Maximize2','专注','专注模式');return
 case 'rich':case 'source':if((a==='source')===source)return;if(a==='rich'&&needsSource())return notice(keepRaw);if(source){snapshot();persist()}source=a==='source';mount();return
 case 'write':case 'read':mobilePreview=a==='read';if(mobilePreview){clearTimeout(previewTimer);renderPreview()}updateMobile();return
 case 'left':if(innerWidth<1120)return act('outline');left=!left;$('.bench').classList.toggle('no-left',!left);fitTitle();return
 case 'assets':case 'outline':
  if(m==='c'&&innerWidth>=1120){tab=a;left=true;$('.bench').classList.remove('no-left');fitTitle();$$('.library .row button').forEach(n=>n.classList.toggle('active',n.dataset.act===a));updateSide();return}
  return dialog(a,a==='outline'?'文章目录':'素材库',a==='outline'?outline():assetsSide())
 case 'showpass':showPass=!showPass;updateSettings();return
 case 'fixed':case 'random':
  if(tempPass&&!confirm('是否替换当前文章的密码？'))return
  tempPass=a==='fixed'?host.fixed():Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('')
  showPass=true;mark();updateSettings();return
 case 'linkscroll':linked=!linked;node.outerHTML=btn('linkscroll',linked?'Link2':'Link2Off','同步滚动','切换同步滚动',linked?'active':'');return
 case 'link':{
  dialog('link','插入链接',`<form id="linkForm"><label>链接文字<input required name="title" maxlength="100" value="${esc(pickedText())}" placeholder="显示的文字"></label><label>链接地址<input required type="url" name="dest" pattern="https?://.+" placeholder="https://"></label><div class="end"><button type="submit" class="primary">插入链接</button></div></form>`)
  $('#linkForm').onsubmit=e=>{
   e.preventDefault();const fd=new FormData(e.target),url=fd.get('dest').replace(/\(/g,'%28').replace(/\)/g,'%29'),title=fd.get('title')
   close()
   if(cm) insertCM('['+title.replace(/[\[\]]/g,'')+']('+url+')')
   else editor.chain().focus().insertContent({type:'text',text:title,marks:[{type:'link',attrs:{href:url}}]}).run()
  };return
 }
 case 'image':case 'cover':return openGallery(a==='cover')
 case 'image-url':return linkPicture()
 case 'new-category':return toggleCategory(node,node.getAttribute('aria-expanded')!=='true')
 case 'cancel-category':return toggleCategory(node,false)
 case 'upload':$('#file').click();return
 case 'pick':dialog('pick','插入拾光收藏',picksList(),'pick-dialog');$('input',modal)?.focus();return
 default:styleText(a)
 }
}

document.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#pop,[data-act="format"],[data-act="spacing"]'))$('#pop').hidden=true
})
document.addEventListener('mousedown',e=>{if(e.target.closest('.tools button,#pop button,.picks button,.thumbs button'))e.preventDefault()})
document.addEventListener('click',e=>{
 const filter=e.target.closest('.pick-tabs button')
 if(filter){
  for(const x of $$('button',filter.parentElement))x.setAttribute('aria-pressed',x===filter)
  return filterPicks(filter)
 }
 const node=e.target.closest('[data-act]')
 if(node)return act(node.dataset.act,node)
 if(e.target===modal){
  const r=modal.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 }
})
modal.oncancel=e=>{e.preventDefault();close()}
document.addEventListener('input',e=>{
 let el=e.target,k=el.dataset.key
 if(el.matches('.pick-panel input'))return filterPicks(el)
 if(el.matches('.title')){
   if(!e.isComposing&&/[\r\n]/.test(el.value))el.value=el.value.replace(/[\r\n]+/g,' ')
   post.title=el.value;fitTitle();mark()
 }
 if(el.matches('.new-category input'))el.setCustomValidity('')
 if(el.matches('[data-password]')){tempPass=el.value;mark()}
 if(k&&el.tagName==='INPUT'){post[k]=el.type==='checkbox'?el.checked:el.value;mark()}
})
document.addEventListener('change',e=>{
 const el=e.target,k=el.dataset.key
 if(el.matches('[data-other]')){
   const id=el.dataset.other
   post.others=el.checked?[...post.others,id]:post.others.filter(v=>v!==id)
   mark();const summary=$('summary',el.closest('details'));summary.textContent='更多分类'+(post.others.length?' · 已附加 '+post.others.length+' 项':'');return
 }
 if(el.tagName==='SELECT'&&k){
   if(k==='category')return chooseCategory(el.value)
   post[k]=el.value
   if(k==='access'){showPass=false;$$('.actions [data-act=publish] span').forEach(n=>n.textContent=publishLabel())}
   mark();updateSettings()
 }else if(el.dataset.opt==='prev'){
   prev=el.value;$$('.skin').forEach(n=>n.dataset.skin=prev);$$('[data-opt="prev"]').forEach(n=>n.value=prev);persist()
 }
})
function addTag(el){
 const tags=el.value.split(/[，,\n]/).map(x=>x.trim()).filter(Boolean)
 if(!tags.length)return
 post.tags=Array.from(new Set([...post.tags,...tags]));el.value=''
 mark();updateSettings();$('#tag',modal.open?modal:root)?.focus()
}
document.addEventListener('keydown',e=>{
 if(e.isComposing)return
 const el=e.target,key=e.key.toLowerCase()
 if(el.matches('.title')&&key==='enter'){e.preventDefault();if(cm)cm.focus();else editor.commands.focus();return}
 if(el.matches('.new-category input')&&key==='escape'){e.preventDefault();toggleCategory(el,false);return}
 if(el.id==='tag'){
  if(['enter',',','，'].includes(key)){e.preventDefault();addTag(el);return}
  if(key==='backspace'&&!el.value){post.tags.pop();mark();updateSettings();$('#tag',modal.open?modal:root).focus();return}
 }
 if(key==='escape'&&!modal.open){
   if(!$('#pop').hidden)$('#pop').hidden=true
   else if(focus)act('focus')
 }
 if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey)return
 if(key==='s'){e.preventDefault();save();return}
 if(modal.open||!el.closest('#source,#rich'))return
 const action={b:'bold',i:'italic',k:'link'}[key]
 if(action){e.preventDefault();e.stopImmediatePropagation();act(action)}
},true)
$('#file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)receive(f)}
for(const event of ['paste','drop','dragover'])document.addEventListener(event,e=>{
 const data=e.clipboardData||e.dataTransfer
 if(!data||!data.types.includes('Files'))return
 const area=(popup==='images'||popup==='assets')||(!modal.open&&e.target.closest('main'))
 if(event==='paste'&&!area)return
 e.preventDefault();e.stopImmediatePropagation()
 if(area&&event!=='dragover')receive(data.files[0])
},true)

snapshot()
mount();if(host.ready()){fitTitle();cm?.requestMeasure()}

