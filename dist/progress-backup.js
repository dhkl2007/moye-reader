'use strict';
// Recover progress independently from book contents. A new import can be matched by original file ID.
function progressData(){
 return {format:'moye-progress-v2',exportedAt:new Date().toISOString(),groups,activity:readLog(),footprints:Foot27.export(),
  books:checkedRows(books).map(b=>({...readingState(b),count:b.chapters.length}))};
}
async function exportProgress(){
 try{
  const json=JSON.stringify({...progressData(),appearance:await window.shelf23?.backup(false)});if(new Blob([json]).size>100*1024*1024)throw Error();
  if(window.MoyeAndroid){
   if(!window.moyeNativeToken)throw Error();
   MoyeAndroid.saveBackup(window.moyeNativeToken,json);return;
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
  a.download='墨页进度-'+dayKey()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 }catch{toast('未能导出进度，请稍后重试')}
}
async function restoreProgress(data){
 if(!Array.isArray(data.books)||data.books.some(s=>!s||typeof s.id!=='string'||!s.id.trim())||
    new Set(data.books.map(s=>s.id)).size!==data.books.length)throw Error('无效的进度');
 const byId=new Map(books.map(b=>[b.id,b])),updates=[];
 for(const state of data.books){
  const b=byId.get(state?.id);
  if(!b)continue;
  byId.delete(b.id);
  const n=b.chapters.length;
  const pos=p=>{
   const ratio=clamp(p.ratio,0,1,0),chapter=Math.floor(clamp(p.chapter,0,90000,0));
   if(!Number.isInteger(state.count)||n===state.count||state.count<1)return {chapter:Math.min(n-1,chapter),ratio};
   const offset=Math.min(n,n*(chapter+ratio)/state.count),idx=Math.min(n-1,Math.floor(offset));
   return {chapter:idx,ratio:offset-idx};
  };
  const marks=(Array.isArray(state.marks)?state.marks:[]).filter(m=>Number.isFinite(m?.time)).map(m=>({...pos(m),time:m.time,rich:b.original?validRichPosition(m.rich):undefined}));
  updates.push({...b,shelfOrder:Number.isSafeInteger(state.shelfOrder)?state.shelfOrder:b.shelfOrder,...pos(state),anchor24:validAnchor24(state),marks,done:!!state.done,groupId:typeof state.groupId==='string'?state.groupId:'',
    lastRead:Number.isFinite(state.lastRead)?state.lastRead:0,readerMode:b.original&&state.readerMode==='original'?'original':'text',
    richPosition:b.original?validRichPosition(state.richPosition):undefined});
 }
 const finish27=Foot27.prepare(data.footprints);const merged=prepareGroupRestore(data,updates);const extra=await window.shelf23?.prepare(data,merged,updates);
 await new Promise((ok,bad)=>{
  const tx=db.transaction(extra?['readingState','groups','appearance']:['readingState','groups'],'readwrite');
  tx.oncomplete=ok;tx.onabort=()=>bad(tx.error);
  if(extra)extra.write(tx);for(const b of updates)tx.objectStore('readingState').put(readingState(b));
  for(const g of merged)tx.objectStore('groups').put(g);
 });
 finish27?.();extra?.commit();shelfHistory=[];groups=merged;mergeStats(data.activity);books=await readBooks();selectedGroup='all';query='';sort='manual';filter='all';view='shelf';render();
 const missing=data.books.length-updates.length;
 modal('进度已恢复','<p>已匹配 '+updates.length+' 本书。</p>'+(missing?'<p>另有 '+missing+' 本未匹配，请先导入相同的原文件，再恢复这份进度备份。</p>':''));
}
function checkBackupSize(actualBytes){
 const total=[...books,...recycled].reduce((n,b)=>n+(b.sourceBytes||b.original?.data?.length||0),0);
 if(actualBytes===undefined?total>=100*1024*1024:actualBytes>100*1024*1024){
  modal('完整备份可能过大','<p>完整 JSON 上限为 100 MiB。请保留原书文件，并单独导出进度、书签、分组和阅读足迹。</p><button class="primary" id="onlyProgress">导出进度</button>');
  return false;
 }
 return true;
}
document.addEventListener('click',e=>{
 if(e.target.closest('#onlyProgress')){$('#dialog').close();exportProgress()}
});

