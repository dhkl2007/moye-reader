'use strict';
async function testEdition(){
 const report=document.createElement('pre');report.id='report';document.body.prepend(report);
 const log=s=>{report.textContent+=s+'\n';parent.postMessage({status:report.textContent},location.origin)};
 const check=(name,ok)=>{if(!ok)throw Error(name);log('PASS '+name)};
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 try{
  while(!document.querySelector('#bookGrid'))await wait(50);
  const samples=[20,100];
  for(const mb of samples){
   const target=mb*1024*1024,chunk='山海来信。秋风轻轻地拂过绿意未褪的山岗，松涛漫过山脊。\r\n'.repeat(90);
   let bytes=0,n=0,parts=[];
   while(bytes<target-16000){
    const t='第'+(++n)+'章 风声\r\n'+chunk;parts.push(t);bytes+=new Blob([t]).size;
   }
   parts.push('第'+(++n)+'章 终点\n'+'终'.repeat(Math.floor((target-bytes-new Blob(['第'+n+'章 终点\n']).size)/3)));
   parts.push(' '.repeat(target-new Blob(parts).size));
   const file=new File(parts,'长篇'+mb+'.txt');parts=null;
   const start=performance.now();let beats=0;
   const timer=setInterval(()=>beats++,20);await importFiles([file]);clearInterval(timer);
   const imported=performance.now()-start,b=books.find(x=>x.title==='长篇'+mb);
   if(!b)throw Error('导入失败 '+$('#dialogBody').innerText);
   log('MiB='+mb+' chapters='+b.chapters.length+' import_ms='+Math.round(imported)+' ticks='+beats);
   check('分块解析与目录',file.size===target&&b.textKey&&b.chapters.length>=n&&b.chapters.every(c=>!('text'in c)));
   const expected=chunk.replace(/\r/g,'').trim();
   for(const i of [0,1,Math.floor(n/2),n-2]){
    const c=await getTextChapter(b,i);
    check('校验第 '+(i+1)+' 章',c.title==='第'+(i+1)+'章 风声'&&c.text===expected);
   }
   check('末章', (await getTextChapter(b,b.chapters.length-1)).text.endsWith('终'));
   await openBook(b.id,5,0);prefs.pageAnimation='paper';applyPrefs();
   await pageTurn(1);check('仿真翻页',scroller.scrollTop>0&&!document.querySelector('.paper-sheet'));
   await pageTurn(-1);check('往回翻页',scroller.scrollTop===0);
   const stats=[];
   for(let i=0;i<20;i++){const t=performance.now();await goChapter(50+i);stats.push(performance.now()-t)}
   stats.sort((a,b)=>a-b);log('chapter_ms median='+stats[10].toFixed(1)+' p95='+stats[18].toFixed(1));
   check('按需缓存',textCache.size<=5&&chapterHTMLCache.size<=3);
   $('#addMark').click();closeReader();const re=(await readBooks()).find(x=>x.id===b.id);
   check('书签与进度',re.chapter===69&&re.marks.length===1);
   await openBook(b.id);showTextTOC();const q=$('#tocSearch');q.value='终点';q.dispatchEvent(new Event('input',{bubbles:true}));
   check('目录搜索',$('.toc-list button').textContent.includes('终点'));$('#dialog').close();closeReader();
   if(mb===20){
    await importFiles([file]);check('重复导入不覆盖原书',pendingChapterUpdates.has(b.id)&&books.find(x=>x.id===b.id).chapter===69);
    await applyChapterUpdate(b.id,$('[data-apply-chapters]'));$('#dialog').close();
    check('更新后保留书签',books.find(x=>x.id===b.id).marks[0].chapter===69);
    const full=await materializeBook(books.find(x=>x.id===b.id));
    check('备份首尾',!full.textKey&&full.chapters[1].text===expected&&full.chapters.at(-1).text.endsWith('终'));
   }
   const progress=progressData();
   check('轻量进度备份',JSON.stringify(progress).length<50000);
   const original=books.find(x=>x.id===b.id);original.chapter=1;original.marks=[];await saveState(original);
   await restoreProgress(progress);$('#dialog').close();
   const matched=books.find(x=>x.id===b.id);
   check('轻量恢复匹配原书',matched.chapter===69&&matched.marks.length===1&&(await getTextChapter(matched,0)).text===expected);
   const key=books.find(x=>x.id===b.id).textKey;
   await deleteBook(b.id);books=books.filter(x=>x.id!==b.id);
   check('移除大书释放正文',(await dbOp('readonly',s=>s.count(textRange(key)),'textChapters'))===0);
  }
  let refused=false;try{await stageText(new File([new Blob(['a'.repeat(1024*1024)]).slice(0,0),'   '],'empty.txt'),'auto')}catch{refused=true}
  check('空文本回滚',refused&&!books.some(x=>x.title==='empty'));
  renderStats();check('84 天热力图',document.querySelectorAll('.heat').length===84);
  log('全部通过');
 }catch(e){log('FAIL '+e.stack)}
}
testEdition();

