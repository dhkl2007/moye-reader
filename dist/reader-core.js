'use strict';
// One foreground chapter request. Renderers own DOM, never speculative progress.
const ReaderCore=(()=>{
 let latest=null,preload=null
 const live=t=>t===latest
 function request(mode,book,index){
  return latest={mode,book,index}
 }
 function cancel(mode){if(!mode||latest?.mode===mode){latest=null;preload=null}}
 function release(){cancel();clearTextCache();Foot27.leave()}
 function read(b,i){return getTextChapter(b,i)}
 function ahead(b,i){
  preload=null
  if(!b||!b.chapters[i])return
  const next={b,i,source:b.textKey}
  preload=next
  next.task=Promise.resolve().then(()=>preload===next?read(b,i):null).catch(()=>null)
 }
 async function load(ticket){
  const {book,index}=ticket,p=preload
  preload=null
  let data
  if(p&&p.b===book&&p.i===index&&p.source===book.textKey)data=await p.task
  if(!live(ticket))return
  if(!data)data=await read(book,index)
  if(!live(ticket))return
  if(typeof data?.text!=='string')throw Error('章节正文缺失')
  return data
 }
 function commit(ticket,ratio){
  if(!live(ticket))return false
  Object.assign(ticket.book,{chapter:ticket.index,ratio:Number.isFinite(ratio)?Math.max(0,Math.min(1,ratio)):0,lastRead:Date.now()})
  return true
 }
 function save(b){
  if(!books.includes(b))return Promise.resolve()
  return saveState(b)
 }
 function begin(b,text,fraction,auto,blocked){
  Foot27.begin(b,text,fraction,window.shelf23?.series27?.(b),auto,blocked)
 }
 return {request,live,cancel,release,load,commit,save,begin,ahead}
})()
