// 首页只加载入口。进入包含代码的文章（含局部导航）后再加载高亮包。
(()=>{
 const entry=document.currentScript
 const src=entry.dataset.reader||entry.src.replace('bridge.js?','reader.js?')
 let started=false
 function visit(){
  document.querySelectorAll('.sjw-art img:not([data-loaded])').forEach(img=>{
   img.dataset.loaded='1'
   const fallback=()=>img.hidden=true
   img.addEventListener('error',fallback,{once:true})
   if(img.complete&&!img.naturalWidth)fallback()
  })
  if(started||!document.querySelector('.body pre code,.post-content pre code,article pre code'))return
  started=true
  const script=document.createElement('script')
  script.src=src;script.onerror=()=>started=false;document.head.append(script)
 }
 document.addEventListener('DOMContentLoaded',visit,{once:true})
 document.addEventListener('shanjian:content',visit)
 visit()
})()
