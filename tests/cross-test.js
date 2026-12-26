'use strict';
(async()=>{
 const report=document.createElement('pre');report.id='crossResult';document.body.prepend(report);
 let n=0;
 const check=(ok,label)=>{if(!ok)throw Error(label);report.textContent+=++n+' PASS '+label+'\n'};
 const wait=async test=>{for(let i=0;i<400;i++){if(test())return;await new Promise(r=>setTimeout(r,15))}throw Error('超时')};
 try{
  await wait(()=>$('#bookGrid'));
  const file=new File(['第一章 开始\n'+'风起。\n'.repeat(120000)+'\n第二章 云来\n结束。'],'远行1.txt');
  await importFiles([file,new File(['第一章 雨\n天晴。'],'远行2.txt')]);
  const b=books.find(x=>x.title==='远行1');
  b.done=true;await saveState(b);filter='done';query='远行';render();arrange();$('#pickAll').click();
  check(document.querySelectorAll('#folderChoices input:checked').length===1&&!$('.handle'),'筛选下仅选可见书，禁止局部重排');
  $('#dialog').close();filter='all';query='';render();
  await importFiles([file]);const p=pendingChapterUpdates.get(b.id);
  $('#dialog').close();await wait(()=>!pendingChapterUpdates.size);
  const count=key=>dbOp('readonly',s=>s.count(textRange(key)),'textChapters');
  check((await count(p.textKey))===0&&(await count(b.textKey))===b.chapters.length,'取消后仅清除临时正文');
  await importFiles([file]);const staged=pendingChapterUpdates.get(b.id);
  await dbOp('readwrite',s=>s.delete([staged.textKey,0]),'textChapters');
  const button=$('[data-apply-chapters]');await applyChapterUpdate(b.id,button);
  const after=(await readBooks()).find(x=>x.id===b.id);
  clearTextCache();check(button.disabled&&after.textKey===b.textKey&&(await getTextChapter(after,0)).text.includes('风起'),'缺失一节时拒绝覆盖，原书可读');
  $('#dialog').close();
  await importFiles([file]);const task=applyChapterUpdate(b.id,$('[data-apply-chapters]'));$('#dialog').close();await task;
  const latest=(await readBooks()).find(x=>x.id===b.id);
  check(latest.textKey!==b.textKey&&(await count(latest.textKey))===latest.chapters.length&&(await count(b.textKey))===0,'重新导入后可更新，关窗不会删掉新书');
  await openBook(b.id,0,0);
  let replay=0;startVoice=()=>replay++;voice={queue:[],index:0};speakNext();$('#listen').click();await wait(()=>!restoring);
  await new Promise(r=>setTimeout(r,60));
  check(!replay&&!$('#dialog').open&&$('#listen').textContent==='朗读','跨章等待时可从界面停止朗读');
  closeReader();await deleteBook(b.id);
  report.textContent+=n+' 项全部通过';
 }catch(e){report.textContent+='FAIL '+e.stack}
})();
