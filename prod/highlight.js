import hl from 'highlight.js/lib/core'
import lang0 from 'highlight.js/lib/languages/javascript'
import lang1 from 'highlight.js/lib/languages/typescript'
import lang2 from 'highlight.js/lib/languages/python'
import lang3 from 'highlight.js/lib/languages/bash'
import lang4 from 'highlight.js/lib/languages/php'
import lang5 from 'highlight.js/lib/languages/json'
import lang6 from 'highlight.js/lib/languages/rust'
import lang7 from 'highlight.js/lib/languages/xml'
import lang8 from 'highlight.js/lib/languages/css'
import lang9 from 'highlight.js/lib/languages/sql'
import lang10 from 'highlight.js/lib/languages/go'
import lang11 from 'highlight.js/lib/languages/java'
import lang12 from 'highlight.js/lib/languages/c'
import lang13 from 'highlight.js/lib/languages/cpp'
import lang14 from 'highlight.js/lib/languages/csharp'
import lang15 from 'highlight.js/lib/languages/kotlin'
import lang16 from 'highlight.js/lib/languages/swift'
import lang17 from 'highlight.js/lib/languages/yaml'
import lang18 from 'highlight.js/lib/languages/ini'
import lang19 from 'highlight.js/lib/languages/lua'
import lang20 from 'highlight.js/lib/languages/ruby'
import lang21 from 'highlight.js/lib/languages/diff'
import lang22 from 'highlight.js/lib/languages/dockerfile'
import lang23 from 'highlight.js/lib/languages/nginx'
import lang24 from 'highlight.js/lib/languages/powershell'
import lang25 from 'highlight.js/lib/languages/markdown'
hl.registerLanguage('javascript',lang0)
hl.registerLanguage('typescript',lang1)
hl.registerLanguage('python',lang2)
hl.registerLanguage('bash',lang3)
hl.registerLanguage('php',lang4)
hl.registerLanguage('json',lang5)
hl.registerLanguage('rust',lang6)
hl.registerLanguage('xml',lang7)
hl.registerLanguage('css',lang8)
hl.registerLanguage('sql',lang9)
hl.registerLanguage('go',lang10)
hl.registerLanguage('java',lang11)
hl.registerLanguage('c',lang12)
hl.registerLanguage('cpp',lang13)
hl.registerLanguage('csharp',lang14)
hl.registerLanguage('kotlin',lang15)
hl.registerLanguage('swift',lang16)
hl.registerLanguage('yaml',lang17)
hl.registerLanguage('ini',lang18)
hl.registerLanguage('lua',lang19)
hl.registerLanguage('ruby',lang20)
hl.registerLanguage('diff',lang21)
hl.registerLanguage('dockerfile',lang22)
hl.registerLanguage('nginx',lang23)
hl.registerLanguage('powershell',lang24)
hl.registerLanguage('markdown',lang25)
export const languages=[["", "自动识别"], ["plaintext", "纯文本"], ["javascript", "JavaScript"], ["typescript", "TypeScript"], ["python", "Python"], ["bash", "Shell"], ["php", "PHP"], ["json", "JSON"], ["rust", "Rust"], ["xml", "HTML/XML"], ["css", "CSS"], ["sql", "SQL"], ["go", "Go"], ["java", "Java"], ["c", "C"], ["cpp", "C++"], ["csharp", "C#"], ["kotlin", "Kotlin"], ["swift", "Swift"], ["yaml", "YAML"], ["ini", "INI/TOML"], ["lua", "Lua"], ["ruby", "Ruby"], ["diff", "Diff"], ["dockerfile", "Dockerfile"], ["nginx", "Nginx"], ["powershell", "PowerShell"], ["markdown", "Markdown"]]

const auto=['python','javascript','typescript','json','php','bash','sql','xml','css','go','java','cpp','csharp','rust','yaml','ruby','lua','diff']
const cache=new Map()
export function normalize(s=''){
 const k=String(s||'').toLowerCase().trim().split(/\s/)[0]
 if(!k||k==='auto')return ''
 if(k==='text'||k==='txt'||k==='plain')return 'plaintext'
 return languages.find(([key])=>key&&key!=='plaintext'&&hl.getLanguage(key)===hl.getLanguage(k))?.[0]||k
}
function guess(text){
 const start=text.trimStart()
 if(/^<\?php\b/.test(start))return 'php'
 if(/^#![^\n]*(?:\bbash|\bsh)\b/.test(start))return 'bash'
 if(/^\s*(?:async\s+)?(?:def\s+\w+\s*\(|from\s+\S+\s+import\s+|import\s+\w+\s*$|print\s*\()/m.test(text))return 'python'
 if(/^(?:<\w+[\s>]|<!doctype|<\?xml)/i.test(start))return 'xml'
 if(/^[{[]/.test(start))try{JSON.parse(text);return 'json'}catch{}
 if(/^\s*(?:interface\s+\w+\s*[{<]|(?:const|let)\s+\w+\s*:\s*\w+|type\s+\w+\s*=)/m.test(text))return 'typescript'
 if(/\bconsole\.log\(|^\s*(?:const|let|var)\s+\w+\s*=/m.test(text))return 'javascript'
 if(/^package \w+\s+[\s\S]*?\bfunc\s/.test(start))return 'go'
 if(/^#include\s*[<"]/.test(start))return /std::|iostream/.test(text)?'cpp':'c'
 if(/^(SELECT\b.*\bFROM|CREATE TABLE |INSERT INTO )/is.test(start))return 'sql'
 return ''
}
export function paint(text,lang=''){
 const key=normalize(lang),id=key+'\0'+text
 if(cache.has(id))return cache.get(id)
 let name=key,result=null
 if(text.trim()&&text.length<=60000)try{
  if(!name){
   name=guess(text.slice(0,5000))
   if(!name){
    const best=hl.highlightAuto(text.slice(0,2500),auto)
    name=best.relevance>=2?best.language:''
   }
  }
  if(name&&name!=='plaintext'&&hl.getLanguage(name))result=hl.highlight(text,{language:name,ignoreIllegals:true})
 }catch{}
 const spans=[]
 if(result){
  let offset=0
  const walk=(node,scope)=>{
   if(typeof node==='string'){
    if(scope&&node)spans.push([offset,offset+node.length,'hljs-'+scope.split('.')[0]])
    offset+=node.length
   }else for(const child of node.children)walk(child,node.scope||scope)
  }
  walk(result._emitter.rootNode)
 }
 const item={name,label:languages.find(x=>name&&x[0]===name)?.[1]||name||'纯文本',html:result?.value,spans}
 if(text.length<16000){if(cache.size>=32)cache.delete(cache.keys().next().value);cache.set(id,item)}
 return item
}
