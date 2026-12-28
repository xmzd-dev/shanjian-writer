(() => {
'use strict'
const form=document.querySelector('form[name=write_post]')
const find=q=>form.querySelector(q),all=q=>[...form.querySelectorAll(q)]
if(!form||!find('input[name=markdown]'))return
const completeForm=()=>['#title','#text','#tags','#date','#allowComment','[name=cid]',
 'input[name=do]','#btn-submit'].every(q=>find(q))&&
 (!find('#visibility')||!!(find('#visibility').options?.length&&find('#protect-pwd')))
const validPick=row=>Array.isArray(row)&&row.length>=6&&
 row.slice(0,9).every(v=>typeof v==='string')&&row[1].trim()&&/^[a-zA-Z0-9._-]{1,64}$/.test(row[3])
let opt
try{
 opt=JSON.parse(document.getElementById('sj-writer-options')?.textContent||'null')
 if(!completeForm()||!opt||Array.isArray(opt))throw Error()
 for(const url of [opt.js,opt.css,opt.site]){
   if(typeof url!=='string'||!url.trim())throw Error()
   const parsed=new URL(url,location.href)
   if(!/^https?:$/.test(parsed.protocol)||parsed.username||parsed.password)throw Error()
 }
 opt.site=new URL(opt.site,location.href).href
 opt.picks=Array.isArray(opt.picks)?opt.picks.filter(validPick):[]
 const rev=opt.revision
 const strings=list=>Array.isArray(list)&&list.every(v=>typeof v==='string')
 if(rev&&(!rev.fields||typeof rev.fields!=='object'||!strings(Object.values(rev.fields))||
   !strings(rev.categories)||!strings(rev.tags)))throw Error()
 if(!Number.isFinite(opt.offset)||!Number.isInteger(opt.defaultCategory)||typeof opt.slug!=='string')throw Error()
 if(!window.fetch||!window.AbortController||!window.HTMLDialogElement?.prototype.showModal)throw Error()
}catch{
 const message=document.createElement('p')
 message.textContent='山间写作配置缺失或浏览器不兼容，已保留原生编辑器。'
 form.before(message)
 return
}
// Typecho 表单动作绑定当前请求地址，首次保存时只更新片段。刷新后由后台重建编辑表单。
const resume=location.hash.match(/^#sj-draft-([1-9]\d*)$/)
if(resume&&!find('[name=cid]').value){
 const target=new URL(location.href)
 target.searchParams.set('cid',resume[1]);target.searchParams.delete('sj_note');target.hash=''
 location.replace(target);return
}
const input=(name,value)=>{
 const el=document.createElement('input')
 el.type='hidden';el.name=name;el.value=value;form.append(el);return el
}
const fire=(el,ev)=>el.dispatchEvent(new Event(ev,{bubbles:false}))
const val=q=>find(q)?.value||''
const categories=()=>all('[name="category[]"]').map(box=>({
 id:box.value,name:box.labels[0]?.textContent.trim()||box.value,
 depth:Math.round((box.closest('li')?.textContent.match(/\u00a0/g)||[]).length/4),checked:box.checked
}))
const cover=find('[name="fields[sj_cover]"]')
const visibility=find('#visibility'),pw=find('#protect-pwd')
const expiry=find('#sj-expiry-mode'),until=find('#sj-expiry-date')
const fixed=find('[data-sj-fixed]')
const unloadText='还有未保存的内容，请先保存草稿。'
let frame,previousOverflow,active=false,blocked=false
const launcher=document.createElement('button')
launcher.type='button';launcher.textContent='打开山间写作';launcher.className='btn primary'
launcher.style.cssText='margin:0 0 14px;'
form.before(launcher)
const hint=document.createElement('span');hint.style.marginLeft='12px';launcher.after(hint)
const signal=(msg)=>hint.textContent=msg
function config(){
 const revision=opt.revision
 if(revision){
  for(const [name,v] of Object.entries(revision.fields)){
   const field=form.elements.namedItem('fields['+name+']')
   if(field)field.value=v
  }
  if(expiry&&until&&Object.prototype.hasOwnProperty.call(revision.fields,'sj_password_until')){
   const end=Number(revision.fields.sj_password_until)
   expiry.value=end?'custom':''
   until.value=end>0&&end<253402214400?new Date((end+opt.offset)*1000).toISOString().slice(0,19):''
   fire(expiry,'change')
  }
  all('[name="category[]"]').forEach(box=>box.checked=revision.categories.includes(box.value))
  find('#tags').value=revision.tags.join(',')
  opt.revision=null
 }
 const choices=categories(),ids=choices.filter(c=>c.checked).map(c=>c.id)
 const when=val('#date').replace(' ','T')
 const access=visibility?.value||'waiting'
 const attachments=all('#file-list li[data-image="1"]').map(el=>({url:el.dataset.url,alt:el.querySelector('a')?.textContent||'图片'}))
 return {...opt,choices,attachments,canCover:!!cover,
  expiry:!!(expiry&&until&&find('[name="fields[sj_password_until]"]')),fixed:!!fixed,
  permissions:visibility?[...visibility.options].map(x=>[x.value,x.textContent.trim()]):[['waiting','待审核']],
  cid:val('[name=cid]'),password:pw?.value||'',
  post:{title:val('#title'),text:val('#text'),slug:find('#slug')?val('#slug'):opt.slug,
   category:ids.shift()||String(opt.defaultCategory),others:ids,
   tags:val('#tags').split(',').map(x=>x.trim()).filter(Boolean),
   schedule:when?'at':'now',when,comments:find('#allowComment').checked,
   access,expiry:expiry?.value||'',until:until?.value||'',cover:cover?.value||''}}
}
function apply(post,password){
 find('#title').value=post.title;find('#text').value=post.text
 const slug=find('#slug')||Object.assign(input('slug',''),{id:'slug'})
 slug.value=post.slug
 find('#tags').value=post.tags.join(',')
 const ids=new Set([post.category,...post.others])
 all('[name="category[]"]').forEach(n=>n.checked=ids.has(n.value))
 find('#allowComment').checked=post.comments
 find('#date').value=post.schedule==='now'?'':post.when.replace('T',' ')
 if(cover)cover.value=post.cover
 if(visibility){
  visibility.value=post.access;pw.value=post.access==='password'?password:''
  fire(visibility,'change');fire(pw,'input')
  if(expiry&&until){
   expiry.value=post.expiry;until.value=post.until;fire(expiry,'change')
  }
 }
}
async function request(url,data,ajax=true){
 const resolved=new URL(url,location.href)
 if(resolved.origin!==location.origin)throw Error('后台与操作地址不同源，请检查站点地址设置。')
 const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),45000)
 try{
  const res=await fetch(resolved,{method:'POST',body:data,credentials:'same-origin',signal:ctl.signal,headers:ajax?{'X-Requested-With':'XMLHttpRequest'}:{}})
  if(!res.ok||res.redirected)throw Error('请求失败，请确认登录状态和操作权限。')
  const result=await res.json()
  if(result?.error)throw Error(result.error)
  return result
 }catch(e){
  if(e.name==='AbortError')throw Error('请求超时，请检查后台记录后重试。')
  if(e instanceof SyntaxError)throw Error('后台响应异常，请检查登录状态和站点设置。')
  throw e
 }finally{clearTimeout(timeout)}
}
async function save(post,password){
 apply(post,password)
 const data=new FormData(form)
 data.set('do','save')
 const result=await request(form.action,data)
 if(!result?.success||!Number(result.cid)||!Number(result.draftId))throw Error('保存失败，内容仍在编辑器中。')
 find('[name=cid]').value=result.cid
 const draft=find('[name=draft]')||input('draft',result.draftId)
 draft.value=result.draftId
 if(!new URL(location.href).searchParams.has('cid'))history.replaceState(history.state,'','#sj-draft-'+result.cid)
 return String(result.cid)
}
function publish(post,password){
 apply(post,password)
 const bad=all(':invalid').find(el=>el.validationMessage)
 if(bad)throw Error(bad.validationMessage+' 请检查文章设置，或返回原生编辑器处理。')
 const btn=find('#btn-submit')
 if(btn.disabled)throw Error('后台正在保存，请稍后重试。')
 find('input[name=do]').value='publish'
 blocked=false
 btn.click()
 if(!form.classList.contains('submitting')){blocked=true;throw Error('提交已取消，请检查原生编辑器中的表单。')}
}
async function category(name){
 if(!opt.categoryUrl)throw Error('当前账号不能新建分类。')
 const data=new FormData();data.set('name',name)
 const row=await request(opt.categoryUrl,data)
 if(!Number(row?.id)||!row.name)throw Error('分类创建失败。')
 const id=String(row.id)
 if(!categories().some(c=>c.id===id)){
   const li=document.createElement('li'),box=document.createElement('input'),label=document.createElement('label')
   box.type='checkbox';box.name='category[]';box.value=id;box.id='category-'+id
   label.htmlFor=box.id;label.textContent=row.name
   li.append(box,label);find('.category-option ul').append(li)
 }
 return {id,name:row.name,depth:0,exists:row.exists}
}
async function upload(blob,name){
 const data=new FormData();data.append('file',blob,name)
 const url=new URL(find('.upload-area').dataset.url,location.href)
 if(val('[name=cid]'))url.searchParams.set('cid',val('[name=cid]'))
 const result=await request(url,data,false),entry=result?.[1]
 if(!entry?.isImage||!Number(entry.cid)||!entry.url)throw Error('上传失败，请检查附件类型、大小限制和目录写入权限。')
 const li=document.createElement('li'),link=document.createElement('a')
 li.dataset.cid=entry.cid;li.dataset.image='1';li.dataset.url=entry.url
 link.href='#';link.className='insert';link.textContent=entry.title
 const attachment=input('attachment[]',entry.cid)
 li.append(attachment,link);find('#file-list').prepend(li)
 return entry.url
}
function hide(){
 document.documentElement.style.overflow=previousOverflow
 frame?.remove();frame=null;active=false;blocked=false
 launcher.disabled=false
}
function open(){
 if(frame)return
 if(!completeForm())return signal('文章表单不完整，已保留原生编辑器。')
 signal('正在打开山间写作…');launcher.disabled=true
 const element=frame=document.createElement('iframe')
 element.id='sj-writer-frame';element.title='山间写作'
 element.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:none;z-index:2147483000;background:#fff;display:none'
 previousOverflow=document.documentElement.style.overflow
 const src=document.createElement('script'),style=document.createElement('link')
 src.src=opt.js;style.rel='stylesheet';style.href=opt.css
 // Only grant the configured asset origins. Editor styles are generated at runtime.
 const policy=document.createElement('meta')
 policy.httpEquiv='Content-Security-Policy'
 const origin=url=>new URL(url,location.href).origin
 policy.content="default-src 'none'; script-src 'self' "+origin(src.src)+
   "; style-src 'self' 'unsafe-inline' "+origin(style.href)+
   "; img-src 'self' https: http: data: blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'"
 element.srcdoc='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+policy.outerHTML+'<meta name="referrer" content="no-referrer">'+style.outerHTML+'</head><body><div id="app"></div><dialog id="modal"></dialog><div id="pop" hidden></div><input type="file" id="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><div id="toast" role="status" hidden></div>'+src.outerHTML+'</body></html>'
 const failed=()=>{
   if(frame===element&&!active){hide();signal('山间写作加载失败，已保留原生编辑器。')}
 }
 // Initialization runs synchronously inside srcdoc. If its script or styles
 // failed, return control on load instead of waiting for the network timeout.
 element.addEventListener('load',()=>{
   if(element.contentDocument?.URL==='about:srcdoc')failed()
 },{once:true})
 document.body.append(element)
 setTimeout(failed,12000)
}
window.ShanjianWriterHost={
 config,save,category,upload,publish,
 fixed:()=>fixed?.dataset.sjFixed||'',
 ready(){
  // A blocked stylesheet can still expose a CSSStyleSheet in Chromium.
  const root=frame?.contentDocument?.documentElement
  if(!root||frame.contentWindow.getComputedStyle(root).getPropertyValue('--sjw-styles-ready').trim()!=='1')return false
  signal('');active=true;frame.style.display='block';document.documentElement.style.overflow='hidden'
  return true
 },
 pending(value){blocked=value},
 native(post,password,dirty){
  apply(post,password)
  // 保持原生标签组件和原始表单一致。
  const jq=window.jQuery
  if(jq?.fn.tokenInput&&find('#token-input-tags')){
    try{jq('#tags').tokenInput('clear');post.tags.forEach(tag=>jq('#tags').tokenInput('add',{id:tag,tags:tag}))}catch{}
    find('#tags').value=post.tags.join(',')
  }
  hide()
  if(dirty&&jq)jq('#text').trigger('input')
  find('#title').focus()
 }
}
window.addEventListener('beforeunload',e=>{if(blocked&&active){e.preventDefault();e.returnValue=unloadText}})
launcher.onclick=open
if(opt.layout!=='native'&&!new URL(location.href).searchParams.has('sj_native')){
 if(window.jQuery)window.jQuery(()=>setTimeout(open,0))
 else window.addEventListener('DOMContentLoaded',open)
}
})()
