// Run under Node 24 with jsdom@26.1.0 and fake-indexeddb@6.2.4 installed in the test environment.
'use strict';
const {JSDOM}=require('jsdom'),{IDBFactory,IDBKeyRange}=require('fake-indexeddb');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'../dist'));
const read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const html=read('index.html');
const codes=[...html.matchAll(/<script src="([^"]+)"/g)].map(m=>[m[1],read(m[1])]);
let passes=0,failed=0;
async function run(title,fn){
 const dom=new JSDOM(html,{url:'https://moye.test/assets/index.html',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window,x=dom.getInternalVMContext();
 Object.assign(w,{indexedDB:new IDBFactory(),IDBKeyRange,Blob,File,TextDecoder,TextEncoder,structuredClone,
  scrollTo(){},matchMedia:()=>({matches:false}),ResizeObserver:class {observe(){} disconnect(){}}});
 w.HTMLElement.prototype.scrollIntoView=function(){};
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
 w.Range.prototype.getClientRects=()=>[];
 w.localStorage.setItem('moye-initialized','1');
 try{
  for(const [filename,src] of codes)vm.runInContext(src,x,{filename});
  await vm.runInContext('('+setup.toString()+')()',x);
  await vm.runInContext('('+fn.toString()+')()',x);
  passes++;console.log('PASS',title);
 }catch(e){failed++;console.log('FAIL',title,'-',String(e.message),e.stack.split('\n')[1])}
 finally{w.close()}
}
async function setup(){
 window.assert=(t,msg='unexpected result')=>{if(!t)throw Error(msg)};
 window.wait=async f=>{for(let i=0;i<350;i++){if(f())return;await new Promise(r=>setTimeout(r,5))}throw Error('等待超时')};
 await wait(()=>$('#bookGrid'));
 window.add=async(id,title,opts={})=>{
  const b={id,title,format:'TXT',author:'我',marks:[{time:11,chapter:0,ratio:.4}],chapter:0,ratio:.3,added:Date.now(),chapters:[{title:'第一章',text:'这是原来的文字。'}],...opts};
  await saveBook(b);books.push(b);return b
 };
 window.click=s=>{const el=$(s);if(!el)throw Error('未找到 '+s);el.click()};
 window.jsonFile=o=>new File([JSON.stringify(o)],'test.json',{type:'application/json'});
 window.tmp=async id=>{const textKey=stageKey(),chapters=[];await writeBatch(textKey,chapters,[{text:'更新正文',title:'第一章'}]);return {id,format:'TXT',title:'系列',textKey,textStorage:1,chapters}};
}
(async()=>{
 await run('已读完筛选与批量整理一致',async()=>{
  await add('a','甲',{done:true});await add('b','乙');filter='done';render();arrange();
  assert(document.querySelectorAll('.book-open').length===1&&document.querySelectorAll('.order-row').length===1,'已读完只显示 1 本，整理页却有 '+document.querySelectorAll('.order-row').length+' 本');
 });
 await run('跨组搜索叠加正在读筛选',async()=>{
  const g=await saveGroupName('组');await add('a','姐妹一',{lastRead:1,groupId:g.id});await add('b','姐妹二',{done:true});
  enterFolder('');query='姐妹';filter='reading';render();arrange();click('#pickAll');
  assert(document.querySelectorAll('#folderChoices input:checked').length===1,'全选夹带了隐藏书籍');
 });
 await run('书名排序与整理列表同序',async()=>{
  await add('a','A卷',{shelfOrder:1});await add('b','B卷',{shelfOrder:0});sort='title';render();arrange();
  assert($('.order-row label span').textContent===$('.book-info h3').textContent,'整理页忽略书名排序');
 });
 await run('按条件筛选时不能覆盖整架排序',async()=>{
  await add('a','读过',{done:true});await add('b','未读');filter='done';render();arrange();
  assert(!$('.handle'),'局部列表仍允许改写全局位置');
 });
 await run('分组名和手动系列归属冲突时不指定错误目标',async()=>{
  const a=await saveGroupName('风之谷'),b=await saveGroupName('收藏');await add('a','风之谷1',{groupId:b.id});await add('b','风之谷2');
  assert(!findSeries().some(s=>s.target===a.id),'同名分组压过了已有手动归属');
 });
 await run('完整恢复后清除筛选和关键词',async()=>{
  const b=await add('a','春天');const data=await backupData();
  filter='done';query='查不到';sort='title';await restoreBackup(jsonFile(data));
  assert($('.book-open')&&filter==='all'&&!query&&sort==='manual','已恢复的书仍被筛选隐藏');
 });
 await run('进度恢复后清除筛选和关键词',async()=>{
  await add('a','春天');const data=progressData();filter='reading';query='无法找到';await restoreProgress(data);
  assert($('.book-open')&&filter==='all'&&!query,'恢复后书架空白');
 });
 await run('异常备份中重复书籍 ID 不可覆盖当前内容',async()=>{
  await add('a','保留原书');const data=await backupData();data.books.push({...data.books[0],title:'重复项'});await restoreBackup(jsonFile(data));
  assert(books[0].title==='保留原书','被最后一个重复项覆盖');
 });
 await run('旧版轻量备份缺分组字段时保留当前归属',async()=>{
  const g=await saveGroupName('保留');await add('a','雨',{groupId:g.id});await restoreProgress({books:[{id:'missing',groupId:'other'},{id:'a',chapter:0,ratio:.8,marks:[]}]});
  assert(books[0].groupId===g.id,'按数组下标错配分组');
 });
 await run('大书更新遇到写入失败，重试后正文仍可读',async()=>{
  const b=await add('a','原书'),p=await tmp(b.id);pendingChapterUpdates.set(b.id,p);modal('导入结果',chapterUpdateHTML());
  const button=$('[data-apply-chapters]'),real=db.transaction.bind(db);
  let fail=true;
  db.transaction=(names,mode,...rest)=>{const tx=real(names,mode,...rest);if(fail&&mode==='readwrite'&&Array.isArray(names)&&names.includes('books')){fail=false;queueMicrotask(()=>tx.abort())}return tx};
  await applyChapterUpdate(b.id,button);db.transaction=real;
  assert(!fail&&await dbOp('readonly',s=>s.count(textRange('a')),'textChapters')===1,'第一次失败未保住原书');
  if(!button.disabled)await applyChapterUpdate(b.id,button);
  const after=(await readBooks())[0];clearTextCache();
  assert((await getTextChapter(after,0)).text.length>0,'重试后出现空正文');
 });
 await run('缺失临时章节时禁止发布残缺目录',async()=>{
  const b=await add('a','本地原书'),p=await tmp(b.id);await discardStage(p.textKey);
  let rejected=false;try{await updateStage(b,p)}catch{rejected=true}
  const after=(await readBooks())[0];assert(rejected&&(await getTextChapter(after,0)).text.includes('原来'),'发布空目录时丢失原文');
 });
 await run('取消重新分章后立即回收临时正文',async()=>{
  const b=await add('a','本地原书'),p=await tmp(b.id);pendingChapterUpdates.set(b.id,p);modal('导入结果',chapterUpdateHTML());
  $('#dialog').close();await new Promise(r=>setTimeout(r,30));
  assert((await dbOp('readonly',s=>s.count(textRange(p.textKey)),'textChapters'))===0,'临时章节仍占用存储');
 });
 await run('大书分章后保留分组、顺序和书签',async()=>{
  const g=await saveGroupName('大书');const b=await add('a','系列',{groupId:g.id,shelfOrder:3});
  const p=await tmp(b.id);await updateStage(b,p);const fresh=(await readBooks())[0];
  assert(fresh.groupId===g.id&&fresh.shelfOrder===3&&fresh.marks.length===1&&fresh.ratio===.3);
 });
 await run('切换到图文时撤销未完成的纯文字加载',async()=>{
  const book=await add('a','双模式');book.original={type:'html',data:'YWJj'};book.readerMode='text';startRich=async()=>{};
  const loading=openBook('a');click('#readerMode');await loading;
  assert(isRich()&&!restoring,'图文页被纯文字加载锁卡住');
 });
 await run('动画中拖动进度条，以最后一次跳转为准',async()=>{
  const b=await add('a','阅读',{chapters:[0,1,2,3].map(i=>({title:'章'+i,text:'段落'}))});
  await openBook(b.id);prefs.pageAnimation='none';
  const pending=pageTurn(1);$('#progressRange').value='50';$('#progressRange').dispatchEvent(new Event('change'));
  await pending;await wait(()=>!restoring);
  assert(b.chapter===2,'跳到第 3 章却落到第 '+(b.chapter+1)+' 章');
 });
 await run('朗读跨章等待期间点停止，不会自行重启',async()=>{
  const b=await add('a','朗读',{chapters:[0,1].map(i=>({title:'章'+i,text:'段落'}))});await openBook(b.id);
  let replay=0;startVoice=()=>replay++;voice={queue:[],index:0};speakNext();stopVoice();await wait(()=>!restoring);await new Promise(r=>setTimeout(r,20));
  assert(!replay,'停止后又触发了朗读');
 });
 await run('书签位置未变时不应重复添加',async()=>{
  const b=await add('a','书签',{marks:[]});await openBook(b.id);click('#addMark');click('#addMark');assert(b.marks.length===1);
 });
 await run('大书完整备份恢复后仍能重开',async()=>{
  const b=await add('a','正文');const p=await tmp('a');books[0]=await updateStage(b,p);
  const data=await backupData();await restoreBackup(jsonFile(data));
  assert((await getTextChapter(books[0],0)).text==='更新正文'&&!books[0].textKey);
 });
 await run('添加书籍时搜索不会夹带之前隐藏的勾选项',async()=>{
  const g=await saveGroupName('新组');await add('a','A');await add('b','B');enterFolder(g.id);addBooks();click('.choose-book input');
  $('#pickSearch').value='找不到';$('#pickSearch').dispatchEvent(new Event('input'));
  assert(!$('.choose-book[hidden] input:checked')&&$('#foldSave').disabled);
 });
 await run('轻量备份重复 ID 整批拒绝',async()=>{
  await add('a','甲');const data=progressData();data.books.push({...data.books[0],ratio:.9});
  let rejected=false;try{await restoreProgress(data)}catch{rejected=true}
  assert(rejected&&(await readBooks())[0].ratio===.3);
 });
 await run('关闭窗口时已提交的更新仍然可读',async()=>{
  const b=await add('a','原书'),p=await tmp(b.id);pendingChapterUpdates.set(b.id,p);modal('导入结果',chapterUpdateHTML());
  const task=applyChapterUpdate(b.id,$('[data-apply-chapters]'));$('#dialog').close();await task;clearTextCache();
  assert((await getTextChapter((await readBooks())[0],0)).text==='更新正文');
 });
 await run('朗读正常跨章时只接读一次',async()=>{
  const b=await add('a','朗读',{chapters:[0,1].map(i=>({title:'章'+i,text:'段落'}))});await openBook(b.id);
  let replay=0;startVoice=()=>replay++;voice={queue:[],index:0};speakNext();await wait(()=>!restoring);await new Promise(r=>setTimeout(r,20));
  assert(replay===1&&b.chapter===1);
 });
 await run('网页版阻止生成超过恢复上限的完整备份',async()=>{
  let offered=false;URL.createObjectURL=()=>{offered=true;return 'blob:test'};HTMLAnchorElement.prototype.click=()=>{};
  const RealBlob=Blob;window.Blob=class extends RealBlob{get size(){return 100*1024*1024+1}};
  await exportBackup();
  assert(!offered&&$('#dialog').open&&$('#onlyProgress'),'生成了超过恢复上限的备份');
 });
 await run('网页版仍可导出正常大小的完整备份',async()=>{
  await add('a','测试');let backup;URL.createObjectURL=b=>{backup=b;return 'blob:test'};HTMLAnchorElement.prototype.click=()=>{};
  await exportBackup();assert(backup&&JSON.parse(await backup.text()).books[0].chapters[0].text.includes('原来'));
 });
 console.log('RESULT',{passes,failed});process.exitCode=failed?1:0;
})();

