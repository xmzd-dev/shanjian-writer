import {paint} from './highlight.js'
function decorate(){
 for(const code of document.querySelectorAll('.body pre code,.post-content pre code,article pre code')){
  const pre=code.parentElement
  if(!pre.matches('pre')||pre.classList.contains('sjw-pre'))continue
  const raw=code.textContent,lang=(code.className+' '+pre.className).match(/(?:^|\s)lang(?:uage)?-([^\s]+)/i)?.[1]||''
  const style=paint(raw,lang)
  const parent=pre.parentElement
  let block=parent
  if(!parent.matches('.code-block')){
   block=document.createElement('div');block.className='code-block'
   pre.before(block);block.append(pre)
  }
  block.classList.remove('is-plain-single')
  block.classList.add('sjw-block')
  pre.classList.add('sjw-pre')
  if(style.html)code.innerHTML=style.html
  const top=document.createElement('div'),label=document.createElement('span')
  top.className='sjw-bar';label.textContent=style.label;top.append(label)
  const button=(title,action)=>{
   const b=document.createElement('button')
   b.type='button';b.textContent=title;b.onclick=()=>action(b);top.append(b)
   return b
  }
  button('不换行',b=>{
   const flat=block.classList.toggle('sjw-flat')
   b.textContent=flat?'自动换行':'不换行'
  }).title='切换长行显示'
  const copy=block.querySelector('.copy-code')
  if(copy)top.append(copy)
  else button('复制',async b=>{
   try{await navigator.clipboard.writeText(raw);b.textContent='已复制'}
   catch{const sel=window.getSelection();sel.selectAllChildren(code);b.textContent='请手动复制'}
   setTimeout(()=>b.textContent='复制',1700)
  })
  block.prepend(top)
 }
}
document.addEventListener('shanjian:content',()=>requestAnimationFrame(decorate))
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',decorate)
else decorate()
