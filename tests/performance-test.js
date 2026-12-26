/* Internal QA. prepare-performance.py creates an isolated copy of the app. */
const perfButton=document.createElement('button');perfButton.textContent='运行 20MB 性能与回归测试';perfButton.id='runPerformance';perfButton.style.cssText='position:fixed;right:10px;top:10px;z-index:10000;background:white;padding:20px';document.body.prepend(perfButton);
const perfOutput=document.createElement('pre');perfOutput.id='performanceResult';perfOutput.style.cssText='position:fixed;inset:80px 20px 20px 260px;z-index:10000;background:white;overflow:auto;pointer-events:none';document.body.prepend(perfOutput);
perfButton.onclick=async()=>{
 perfButton.disabled=true;const results=[];const check=(name,ok)=>{if(!ok)throw Error(name);results.push('PASS '+name);perfOutput.textContent=results.join('\n')};
 const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
 const timed=async(fn,n)=>{const times=[];for(let i=0;i<n;i++){const t=performance.now();await fn(i);times.push(performance.now()-t)}times.sort((a,b)=>a-b);return {median:times[Math.floor(n/2)],p95:times[Math.min(n-1,Math.floor(n*.95))]}};
 try{
  const line='这是一段用于性能测试的中文正文。风吹过山间，读者继续阅读下一段故事。\n';
  const chapterText=line.repeat(65);let parts=[],bytes=0;const target=20*1024*1024;
  for(let i=1;bytes<target-20000;i++){const part=`第${i}章 测试章节\n${chapterText}\n`;parts.push(part);bytes+=new Blob([part]).size}
  parts.push('尾'.repeat(Math.floor((target-bytes)/3))+' '.repeat((target-bytes)%3));
  const file=new File(parts,'performance-20MiB.txt',{type:'text/plain'});parts=null;
  perfOutput.textContent=`测试文件 ${file.size} 字节，正在后台解析…`;
  let ticks=0;const beat=setInterval(()=>ticks++,10);const parseStart=performance.now();
  const parsed=await MoyeImport.parseFile(file,parseText,{mode:'auto'});const parseMs=performance.now()-parseStart;clearInterval(beat);
  const b={...parsed,id:'qa-performance-20mb',chapter:0,ratio:0,marks:[],added:Date.now(),color:0};
  await saveBook(b);books=books.filter(x=>x.id!==b.id);books.push(b);render();
  check('20MiB 文本正确分章',file.size===target&&b.chapters.length>1000);
  check('正文独立存储，书架不持有正文',b.textStorage===1&&b.chapters.every(c=>!('text' in c)));
  const reloaded=(await readBooks()).find(x=>x.id===b.id);
  check('重启读取仅含目录',reloaded.textStorage===1&&reloaded.chapters.every(c=>!('text' in c)));
  const raw={...parsed,id:'qa-baseline',chapter:0,ratio:0,marks:[]};
  const old=await timed(i=>dbOp('readwrite',s=>s.put({...raw,ratio:i/100})),15);await deleteBook(raw.id);
  const optimized=await timed(i=>{b.ratio=i/100;return saveState(b)},30);
  const state=await dbOp('readonly',s=>s.get(b.id),'readingState');
  check('进度记录不包含正文',!('chapters' in state)&&!('original' in state));
  check('重读数据库保留最新进度',(await readBooks()).find(x=>x.id===b.id).ratio===.29);
  b.marks.push({chapter:42,ratio:.6,time:123});await saveState(b);
  check('书签保存不丢失',(await readBooks()).find(x=>x.id===b.id).marks[0].chapter===42);
  await openBook(b.id,0,0);await frames();
  const turns=await timed(i=>goChapter(i+1),30);
  check('切章后只显示当前章节',$('#readingContent h1').textContent===b.chapters[30].title);
  check('格式缓存限制为 3 章',chapterHTMLCache.size<=3);
  check('正文缓存限制为 5 章',textCache.size<=5);
  const residentTextBytes=(await Promise.all([...textCache.values()])).reduce((n,c)=>n+new Blob([c.text]).size,0);
  showTextTOC();check('大目录最多显示 100 项',document.querySelectorAll('[data-chapter]').length===100);$('#dialog').close();
  await goChapter(42);await frames();scroller.scrollTop=(scroller.scrollHeight-scroller.clientHeight)*.6;saveProgress();await saveState(b);
  closeReader();await openBook(b.id);await frames();check('关闭重开保留章节与位置',b.chapter===42&&Math.abs(b.ratio-.6)<.02);
  const pending=[goChapter(43),goChapter(44)];closeReader();await Promise.all(pending);await frames();check('快速切章关闭后没有失效回调',active===null&&!restoring);
  const full=await materializeBook(b);check('按需正文还原逐章一致',full.chapters.every((c,i)=>c.text===parsed.chapters[i].text));
  const backup=JSON.stringify(await backupData());b.ratio=.1;await saveState(b);
  await restoreBackup(new File([backup],'backup.json',{type:'application/json'}));
  check('旧格式备份恢复清除过期状态',!(await dbOp('readonly',s=>s.get(b.id),'readingState')));
  const restored=books.find(x=>x.id===b.id);
  check('备份恢复后仍为按需存储',restored.textStorage===1&&restored.chapters.every(c=>!('text' in c)));
  check('备份恢复末章完整',(await getTextChapter(restored,restored.chapters.length-1)).text===parsed.chapters.at(-1).text);
  let failed=false;try{await writeBooks([{...full,chapters:[{}]}])}catch{failed=true}
  check('失败写入回滚且保留原书',failed&&(await dbOp('readonly',s=>s.get(b.id))).chapters.length===parsed.chapters.length);
  for(const text of ['第一章 编码\n正文。\n第二章 结束\n尾声。','无标题\n'+line.repeat(500)]){
   const small=new File([text],'compare.txt');const [worker,foreground]=await Promise.all([MoyeImport.parseFile(small,null),MoyeImport.parseFile(small,null,{inWorker:true})]);
   check('后台与前台解析及文件 ID 一致',JSON.stringify(worker)===JSON.stringify(foreground));
  }
  for(const encoding of ['utf-16le','gb18030']){
   const encoded=Uint8Array.from(atob(encodingFixtures[encoding]),c=>c.charCodeAt(0));const f=new File([encoded],encoding+'.txt');
   const worker=await MoyeImport.parseFile(f,null),front=await MoyeImport.parseFile(f,null,{inWorker:true});check(encoding+' 后台解析一致',JSON.stringify(worker)===JSON.stringify(front)&&worker.chapters[0].text.includes('正文'));
  }
  await saveState(restored);await deleteBook(b.id);
  check('删除书籍同时删除进度和正文',!(await dbOp('readonly',s=>s.get(b.id),'readingState'))&&(await dbOp('readonly',s=>s.count(textRange(b.id)),'textChapters'))===0);
  books=books.filter(x=>x.id!==b.id);render();
  perfOutput.textContent=JSON.stringify({fileBytes:file.size,chapters:parsed.chapters.length,parseWorkerMs:parseMs,mainThreadHeartbeatTicks:ticks,metadataBytes:new Blob([JSON.stringify(reloaded)]).size,cachedTextBytes:residentTextBytes,stateBytes:new Blob([JSON.stringify(state)]).size,oldWriteMs:old,newWriteMs:optimized,chapterReadAndDOMMs:turns,results},null,2);
 }catch(e){perfOutput.textContent=results.join('\n')+'\nFAIL '+e.stack}finally{perfButton.disabled=false}
};
