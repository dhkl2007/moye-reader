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
  if(title.startsWith('旧卷架'))await new Promise((ok,bad)=>{
    const r=w.indexedDB.open('moye-appearance-22',1)
    r.onupgradeneeded=()=>r.result.createObjectStore('data')
    r.onerror=()=>bad(r.error)
    r.onsuccess=()=>{const t=r.result.transaction('data','readwrite'),a=t.objectStore('data')
      a.put({read:{size:27}},'state');a.put('data:image/jpeg;base64,/9j/2Q==','img:wall')
      t.oncomplete=()=>{r.result.close();ok()};t.onabort=()=>bad(t.error)}
  })
  for(const [filename,src] of codes)vm.runInContext(src,x,{filename});
  await vm.runInContext('('+setup.toString()+')()',x);
  await vm.runInContext('('+fn.toString()+')()',x);
  passes++;console.log('PASS',title);
 }catch(e){failed++;console.log('FAIL',title,'-',String(e.message),e.stack.split('\n')[1])}
 finally{w.close()}
}
async function setup(){
 const ui=()=>{
  const s=Array.from(document.querySelectorAll('body>div')).find(e=>e.shadowRoot)?.shadowRoot
  assert(s&&!s.host.hidden,'主书架未显示')
  window.x=k=>s.querySelector(k);window.tap=(n,i=0)=>{let btn=s.querySelectorAll('[data-a="'+n+'"]')[i];assert(btn,'不存在 '+n);btn.click()}
  window.pause=()=>new Promise(ok=>setTimeout(ok,65))
  window.fill=(sel,value)=>{x(sel).value=value;x(sel).dispatchEvent(new Event('input'))}
  window.shelf=s
 }
 window.initShelf=ui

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
 await run('旧卷架字号和图片迁入统一备份',async()=>{
   const payload=window.shelf23.backup(true)
   assert(payload.state.read.size===27&&new Map(payload.images).get('wall')==='data:image/jpeg;base64,/9j/2Q==','迁移缺失')
 })
 await run('同一书架切换四布局、跨组搜索与原生分组整理',async()=>{
  await add('a','无声 第三卷');let g=await saveGroupName('松林');await add('b','无声 第四卷',{groupId:g.id});enterFolder('')
  initShelf();assert(shelf.querySelectorAll('.book').length===1)
  for(let i=0;i<4;i++){tap('mode',i);assert(x('.grid.'+['gallery','wood','compact','list'][i]))}
  fill('#search','无声');assert(shelf.querySelectorAll('.book').length===2)
  tap('manage');assert($('#dialog').open&&document.querySelectorAll('.order-row').length===2)
  $('#dialog').close();fill('#search','');tap('scope');assert(x('h1').textContent==='松林');moyeVolumeBack();assert(x('h1').textContent==='我的书架')
 })
 await run('系列全文定位、统一目录、前后双向跨卷与持久化',async()=>{
  let b=await add('b','远途 第2卷',{chapters:[{title:'月',text:'桃花落了'}]})
  let a=await add('a','远途 第1卷',{chapters:[{title:'风',text:'船来了'}]})
  render();initShelf();tap('fullSearch');fill('#needle','桃花');tap('searchRun')
  await wait(()=>x('.hit'));tap('result');await pause();assert(x('.chapter mark')?.textContent==='桃花','定位未命中')
  tap('toc');tap('seriesToc');assert(shelf.querySelectorAll('[data-a="seqJump"]').length===2,'系列目录')
  tap('seqJump');await pause();assert(x('#nowVol').textContent==='第1卷')
  tap('next');await pause();assert(x('#nowVol').textContent==='第2卷'&&a.done,'自动跨卷')
  tap('prev');await pause();assert(x('#nowVol').textContent==='第1卷','反向跨卷')
  moyeVolumeBack();assert(!shelf.host.hidden&&(await readBooks()).find(b=>b.id==='a').done)
 })
 await run('合订本、封面、分卷、外观和回收站完整恢复',async()=>{
  await add('a','山中');render();initShelf();tap('album');fill('#albumTitle','我的合集');x('.choice input').click();tap('albumSave')
  tap('info');fill('#label','外传');tap('metadata')
  const data=await backupData();data.appearance.images.push(['a','data:image/jpeg;base64,YWJj'])
  data.appearance.state.meta.ka.cuts=[{i:0,label:'卷一'}];data.appearance.state.style.mode='list'
  data.books[0].trashedAt=5
  await restoreBackup(jsonFile(data));assert(recycled.length===1&&!books.length,'回收站恢复')
  await recycleBook('a',true);const out=await backupData()
  assert(out.appearance.images.length===1&&out.appearance.state.meta.ka.cuts[0].label==='卷一'&&out.appearance.state.style.mode==='list'&&Object.values(out.appearance.state.albums)[0].ids[0]==='a')
  assert((await getTextChapter(books[0],0)).text.includes('原来'))
 })
 await run('损坏的外观备份不能覆盖书籍',async()=>{
  await add('a','原书');const data=await backupData();data.books[0].title='破损';data.appearance.images=[['abc','javascript:1']]
  await restoreBackup(jsonFile(data));assert((await readBooks())[0].title==='原书')
 })
 await run('分组移动、移入回收站和连续撤销保留阅读记录',async()=>{
  const a=await add('a','月亮'),g=await saveGroupName('夜')
  await relocate(['a'],g.id);a.ratio=.74;await saveState(a);await recycleBook(a.id)
  assert((await readBooks()).length===0&&recycled.length===1)
  await undoShelf();await undoShelf();const b=(await readBooks())[0]
  assert(!b.groupId&&b.ratio===.74&&b.marks.length===1)
 })
 await run('去空白查重、不误删同名不同正文、手动恢复与清空',async()=>{
  await add('a','雾');await add('b','雾',{chapters:[{title:'夜',text:'不同内容'}]});await add('c','风',{chapters:[{title:'春',text:'这是 原来的文字。'}]})
  render();initShelf();tap('tools');tap('dups');await wait(()=>x('#dupProgress')?.textContent.includes('发现'))
  assert(shelf.querySelectorAll('[data-a="askTrash"]').length===2&&books.length===3)
  tap('askTrash');tap('recycle');await wait(()=>recycled.length===1);await pause();tap('tools');tap('trash');tap('recover');await wait(()=>recycled.length===0)
  await recycleBook('a');await purgeBook('a');assert((await readBooks()).length===2&&!recycled.length)
 })
 await run('排版切换、九宫格、书签、合订撤销和回到原阅读器',async()=>{
  await add('a','山海');render();initShelf();tap('album');fill('#albumTitle','全集');x('.choice input').click();tap('albumSave')
  tap('tools');tap('undoAlbum');assert(!Object.keys((await backupData()).appearance.state.albums).length)
  tap('open');await pause();assert(x('.chapter.paged'));tap('reading')
  assert(shelf.querySelectorAll('.zones select').length===9)
  fill('[data-k="flow"]','scroll');tap('readSave');assert(!x('.chapter.paged'))
  tap('bookmark');await pause();assert(books[0].marks.length===2);tap('classic');await wait(()=>active);assert(shelf.host.hidden)
  closeReader();assert(!shelf.host.hidden)
 })
 console.log({passes,failed});process.exitCode=failed?1:0
})();