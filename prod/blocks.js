import {ViewPlugin,Decoration} from '@codemirror/view'
import {syntaxTree} from '@codemirror/language'
import {Extension} from '@tiptap/core'
import {Plugin} from '@tiptap/pm/state'
import {Decoration as Mark,DecorationSet} from '@tiptap/pm/view'
import {paint} from './highlight.js'

export function fences(md,state){
 const doc=state.doc
 return md.parse(doc.toString(),{}).filter(t=>t.type==='fence').map(t=>{
  const [a,b]=t.map,first=doc.line(a+1),end=doc.line(b)
  const closed=b>a+1&&end.text.trim().startsWith(t.markup)
  return {from:first.from,to:end.to,start:first.to+1,lang:t.info.trim().split(/\s/)[0],
   info:t.info.trim(),markup:t.markup,code:t.content.replace(/\n$/,''),line:a+1,last:b-(closed?1:0),
   simple:first.text.startsWith(t.markup)&&doc.sliceString(first.to+1,closed?end.from:end.to).replace(/\n$/,'')===t.content.replace(/\n$/,'')}
 })
}
export function sourceColors(){
 function draw(view){
  const list=[],doc=view.state.doc
   // CodeMirror already maintains an incremental Markdown tree. Inspect only
   // visible fences and avoid reparsing the document on every edit or scroll.
   syntaxTree(view.state).iterate({from:view.viewport.from,to:view.viewport.to,enter(cursor){
    if(cursor.name!=='FencedCode')return
    const node=cursor.node,info=node.getChild('CodeInfo'),body=node.getChild('CodeText')
    if(!body||node.getChildren('CodeText').length!==1)return false
    const lang=info?doc.sliceString(info.from,info.to):''
    const {spans}=paint(doc.sliceString(body.from,body.to),lang)
    const last=doc.lineAt(body.to).number
    for(let n=doc.lineAt(body.from).number;n<=last;n++)list.push(Decoration.line({class:'sj-code-line'}).range(doc.line(n).from))
    for(const [start,end,cls] of spans)list.push(Decoration.mark({class:cls}).range(body.from+start,body.from+end))
    return false
   }})
  return Decoration.set(list,true)
 }
 return ViewPlugin.fromClass(class{
  constructor(view){this.decorations=draw(view)}
  update(u){if(u.docChanged||u.viewportChanged||syntaxTree(u.startState)!==syntaxTree(u.state))this.decorations=draw(u.view)}
 },{decorations:v=>v.decorations})
}
export const richColors=Extension.create({
 name:'sjColors',
 addProseMirrorPlugins(){
  const cache=new WeakMap()
  function blockMarks(node){
   if(cache.has(node))return cache.get(node)
   const marks=[]
   if(node.type.name==='paragraph'&&node.childCount===1&&node.firstChild.marks.some(m=>m.type.name==='link'&&/^#sj-pick-[\w.-]+$/.test(m.attrs.href))){
     marks.push(Mark.node(0,node.nodeSize,{class:'sj-ref'}))
   }
   if(node.type.name==='codeBlock'){
     const {label,spans}=paint(node.textContent,node.attrs.language)
     marks.push(Mark.node(0,node.nodeSize,{class:'sj-highlight','data-language':label}))
     for(const [start,end,cls] of spans)marks.push(Mark.inline(1+start,1+end,{class:cls}))
   }
   cache.set(node,marks)
   return marks
  }
  function draw(doc){
   const marks=[]
   doc.descendants((node,pos)=>{
    if(!node.isTextblock)return
    for(const mark of blockMarks(node))marks.push(mark.copy(pos+mark.from,pos+mark.to))
    return false
   })
   return DecorationSet.create(doc,marks)
  }
  return [new Plugin({
   state:{init:(_,state)=>draw(state.doc),apply:(tr,old)=>tr.docChanged?draw(tr.doc):old},
   props:{decorations(state){return this.getState(state)}}
  })]
 }
})
