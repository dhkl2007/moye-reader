'use strict';
// Temporary chapter sets stay invisible until a single transaction publishes their metadata.
function stageKey(){return '\0moye:'+Date.now()+':'+Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-')}
function writeBatch(key,chapters,rows){
 return new Promise((ok,bad)=>{
  const tx=db.transaction('textChapters','readwrite'),s=tx.objectStore('textChapters');
  tx.oncomplete=ok;tx.onabort=()=>bad(tx.error||Error('空间不足'));
  for(const {text,...c} of rows){
   s.put({bookId:key,index:chapters.length,text});
   chapters.push({...c,length:text.length});
  }
 });
}
function discardStage(key){
 if(key?.startsWith('\0moye:'))return dbOp('readwrite',s=>s.delete(textRange(key)),'textChapters').catch(()=>{});
}
function sweepStages(){
 const tx=db.transaction(['books','textChapters'],'readwrite'),s=tx.objectStore('textChapters');
 const req=tx.objectStore('books').getAll();
 req.onsuccess=()=>{
  const used=new Set(req.result.map(b=>b.textKey));
  const cur=s.openKeyCursor(IDBKeyRange.bound(['\0moye:'],['\0moye;']));
  cur.onsuccess=()=>{
   const item=cur.result;if(!item)return;
   const key=item.key[0];
   if(!used.has(key)&&Date.now()-Number(key.split(':')[1])>86400000)s.delete(textRange(key));
   item.continue([key,Number.MAX_VALUE]);
  };
 };
}
async function stageText(file,mode){
 const textKey=stageKey(),chapters=[];
 let worker;
 const put=rows=>writeBatch(textKey,chapters,rows);
 const report=p=>toast('正在导入 '+file.name.slice(0,22)+' · '+Math.round(p)+'%');
 try{
  try{worker=new Worker('batch-worker.js')}catch{}
  const book=worker?await new Promise((ok,bad)=>{
   let timer;
   const tick=()=>{clearTimeout(timer);timer=setTimeout(()=>bad(Error('后台读取超时')),120000)};
   tick();
   worker.onerror=()=>{clearTimeout(timer);bad(Error('后台解析失败，请更新系统 WebView'))};
   worker.onmessage=async({data})=>{
    clearTimeout(timer);
    if(data.error)return bad(Error(data.error));
    if(data.book)return ok(data.book);
    if(data.rows){
     try{await put(data.rows);worker.postMessage({next:true})}catch(e){bad(e);return}
    }else report(data.progress);
    tick();
   };
   worker.postMessage({file,mode});
  }):await MoyeStream.parse(file,mode,put,report);
  return {...book,chapters,textStorage:1,textKey};
 }catch(e){await discardStage(textKey);throw new MoyeImport.ImportError(e.message||'无法写入书架')}
 finally{worker?.terminate()}
}
async function publishStage(book,old){
 if(!book.textKey?.startsWith('\0moye:')||book.textKey===old?.textKey||!book.chapters.length)throw Error('无效的暂存章节');
 try{
  await new Promise((ok,bad)=>{
   const tx=db.transaction(['books','readingState','textChapters'],'readwrite');
   tx.oncomplete=ok;tx.onabort=()=>bad(tx.error||Error('写入失败'));
   // writeBatch assigns contiguous integer indices. Check inside the publishing
   // transaction so a missing batch cannot replace a readable book.
   const rows=tx.objectStore('textChapters'),n=book.chapters.length;
   const count=rows.count(IDBKeyRange.bound([book.textKey,0],[book.textKey,n-1]));
   count.onsuccess=()=>{
    if(count.result!==n){tx.abort();return}
    if(old)rows.delete(textRange(old.textKey||old.id));
    tx.objectStore('books')[old?'put':'add'](book);
    tx.objectStore('readingState').delete(book.id);
   };
  });
  clearTextCache();
 }catch(e){await discardStage(book.textKey);throw e}
}
async function updateStage(old,parsed){
 const map=new Map();
 parsed.chapters.forEach((c,i)=>map.set(c.title,map.has(c.title)?-1:i));
 function locate(p){
  const match=map.get(old.chapters[p.chapter]?.title);
  if(match>=0)return {chapter:match,ratio:p.ratio||0};
  const n=((p.chapter||0)+(p.ratio||0))*parsed.chapters.length/old.chapters.length;
  const chapter=Math.min(parsed.chapters.length-1,Math.floor(n));
  return {chapter,ratio:n-chapter};
 }
 const updated={...old,...parsed,...locate(old),marks:(old.marks||[]).map(m=>({...m,...locate(m)}))};
 await publishStage(updated,old);return updated;
}

