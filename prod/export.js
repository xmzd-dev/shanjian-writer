import {parser,GFM} from '@lezer/markdown'

const syntax=parser.configure(GFM)
export function archiveName(title){
 const clean=Array.from(title.replace(/[\x00-\x1f\x7f\\/:*?"<>|]/g,'').trim())
   .slice(0,56).join('').replace(/[. ]+$/,'')||'草稿'
 return /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(clean)?'_'+clean:clean
}

// Lezer supplies original character offsets, markdown-it resolves escapes and
// reference definitions as it does in the preview. Never rewrite a definition
// shared with a regular link. Inline only the individual image use instead.
export function imagePlan(text,md,normalize){
 const env={},edits=[],urls=new Set()
 md.parse(text,env)
 syntax.parse(text).iterate({enter(cursor){
   if(cursor.name!=='Image')return
   const node=cursor.node,raw=text.slice(node.from,node.to)
   const tokens=md.parseInline(raw,env)[0]?.children
   if(tokens?.length!==1||tokens[0].type!=='image')return false
   const token=tokens[0],src=normalize(token.attrGet('src'))
   if(!src)return false
   const url=node.getChild('URL')
   if(url){
     const angle=text[url.from]==='<'
     edits.push({src,from:url.from+Number(angle),to:url.to-Number(angle)})
   }else{
     const label=node.getChild('LinkLabel')
     const title=token.attrGet('title')
     const suffix=title?' "'+title.replace(/&/g,'&amp;').replace(/["\\]/g,'\\$&')+'"':''
     edits.push({src,from:label?.from??node.to,to:node.to,suffix})
   }
   urls.add(src)
   return false
 }})
 return {urls,apply(paths){
   const out=[]
   let pos=0
   for(const {src,from,to,suffix} of edits){
     if(!paths.has(src))continue
     const path=paths.get(src)
     out.push(text.slice(pos,from),suffix===undefined?path:'('+path+suffix+')')
     pos=to
   }
   out.push(text.slice(pos))
   return out.join('')
 }}
}
