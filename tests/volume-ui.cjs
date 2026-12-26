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
 await run('确认移入连点',async()=>{
 await add('a','原书');render();initShelf();tap('info');tap('askTrash');tap('recycle');tap('recycle');await pause();const data=await backupData();console.log('trash',recycled.length,'backup',data.books.length,'db',(await dbOp('readonly',s=>s.getAll(),'books')).length);assert(data.books.length===1,'重复ID')
 })
 await run('恢复连点',async()=>{
 await add('a','原书');render();initShelf();await recycleBook('a');tap('tools');tap('trash');tap('recover');tap('recover');await pause();console.log('books',books.length);assert(books.length===1,'重复书')
 })
 await run('双击撤销',async()=>{
 await add('a','原书');render();initShelf();const g=await saveGroupName('测试');await relocate(['a'],g.id);await recycleBook('a');tap('tools');tap('undo');tap('undo');await pause();console.log(books[0]?.groupId,shelfHistory.length);assert(books[0]&&!books[0].groupId||shelfHistory.length===2,'少了一步')
 })
 await run('回收站重导同一文件',async()=>{
 const f=new File(['第一章 山\n青山绿水。'],'青山.txt');await importFiles([f]);const id=books[0].id;books[0].ratio=.71;await recycleBook(id);await importFiles([f]);assert(!books.length&&recycled.length===1);await recycleBook(id,true);assert((await readBooks())[0].ratio===.71)
 })
 await run('快速连续移入回收站',async()=>{
 await add('a','原书');await Promise.allSettled([recycleBook('a'),recycleBook('a')]);const data=await backupData();assert(data.books.length===1,'备份里有'+data.books.length+'本相同ID')
 })
 await run('快速切书后退出',async()=>{
 await add('a','第一本');await add('b','第二本');render();initShelf();tap('open',0);tap('open',1);await pause();assert(x('.chapter').textContent.includes('原来'));moyeVolumeBack();await pause();assert(x('.reader').hidden)
 })
 await run('还原无壁纸备份',async()=>{
 await add('a','原书');const old=await backupData(),changed=JSON.parse(JSON.stringify(old));changed.appearance.images.push(['wall','data:image/jpeg;base64,YWJj']);await restoreBackup(jsonFile(changed));assert(window.shelf23.backup(true).images.length===1);await restoreBackup(jsonFile(old));assert(window.shelf23.backup(true).images.length===0,'壁纸仍在')
 })
 await run('连续还原同一备份',async()=>{
 await add('a','原书');const data=await backupData();for(let i=0;i<3;i++)await restoreBackup(jsonFile(data));assert(books.length===1&&books[0].marks.length===1)
 })
 await run('超出控件范围的字号',async()=>{
 await add('a','原书');const data=await backupData();data.appearance.state.read.size=99;await restoreBackup(jsonFile(data));assert(window.shelf23.backup(true).state.read.size!==99,'接受了99号字')
 })
 await run('备份防重复',async()=>{const b=await add('a','原书');books.push(b);let caught=false;try{await backupData()}catch{caught=true}assert(caught)})
 await run('全架间断和重卷报告',async()=>{
  for(const [i,n] of [1,3,3].entries())await add('a'+i,'远途 第'+n+'卷')
  render();initShelf();tap('tools');tap('audit24');assert(x('dialog').textContent.includes('疑缺第 2 卷')&&x('dialog').textContent.includes('重复'));tap('issue24');assert(x('#label'))
 })
 await run('大书架按批展示且全局可搜',async()=>{
  const a=await add('a','底本');for(let n=0;n<165;n++)books.push({...a,id:'n'+n,title:'压力样本'+n})
  render();initShelf();assert(shelf.querySelectorAll('.book').length===80);tap('more24');assert(shelf.querySelectorAll('.book').length===160);fill('#search','压力样本164');assert(shelf.querySelectorAll('.book').length===1)
 })
 await run('字符锚点存储与完整恢复',async()=>{
  const b=await add('a','冬日');b.anchor24={chapter:0,row:0,offset:3,ratio:b.ratio};await saveState(b);const data=await backupData();await restoreBackup(jsonFile(data));assert(books[0].anchor24?.offset===3)
 })
 await run('交错操作不会误报成功',async()=>{
  await add('a','一');await add('b','二');const results=await Promise.allSettled([recycleBook('a'),recycleBook('b')]);assert(results[1].status==='rejected'&&books.length===1&&recycled.length===1)
 })
 await run('备份等待回收操作完成',async()=>{
  await add('a','一');const task=recycleBook('a'),data=await backupData();await task;assert(data.books.length===1&&data.books[0].trashedAt>0)
 })
 await run('插图跳过损坏图片与双指缩放',async()=>{
  const b=await add('a','图册');URL.createObjectURL=()=> 'blob:test';URL.revokeObjectURL=()=>{}
  b.gallery=[{chapter:0,href:'1',blob:async()=>{throw Error('损坏')}},{chapter:0,href:'1',blob:async()=>new Blob(['test'])}]
  render();initShelf();tap('open');await wait(()=>x('.inline24'));await pause();tap('zoom24');const box=x('#lens24')
  const pinch=d=>({touches:[{clientX:0,clientY:0},{clientX:d,clientY:0}],preventDefault(){}})
  box.ontouchstart(pinch(40));box.ontouchmove(pinch(120));assert(box.firstChild.style.transform.includes('scale(3)'));tap('cancel');tap('back')
 })
 await run('插图加载时退出',async()=>{
  const b=await add('a','图册');let finish;b.gallery=[{chapter:0,href:'1',blob:()=>new Promise(ok=>finish=ok)}]
  render();initShelf();tap('open');await wait(()=>finish);moyeVolumeBack();finish(new Blob(['test']));await pause();assert(x('.reader').hidden&&!x('.inline24'))
 })
 await run('20 MiB 导入、末章进度与完整恢复',async()=>{
 const f=new File(['第一章 初始\n'+'山河依旧。\n'.repeat(1310700)+'\n第二章 结尾\n终点标志。'],'压力.txt')
 await importFiles([f]);books=await readBooks();const b=books[0];b.chapter=b.chapters.length-1;b.ratio=.65;await saveState(b)
 const data=await backupData();await recycleBook(b.id);await restoreBackup(jsonFile(data));assert(books[0].ratio===.65&&books[0].chapter===b.chapter&&(await getTextChapter(books[0],b.chapter)).text.includes('终点标志'))
 })
 await run('两批备份逐批还原',async()=>{
 const a=await add('a','甲'),b=await add('b','乙');const x1=await backupData([a]),x2=await backupData([b]);assert(x1.books.length===1);await recycleBook('a');await recycleBook('b');await restoreBackup(jsonFile(x1));await restoreBackup(jsonFile(x2));assert(books.length===2&&!recycled.length)
 })
 await run('系列简介封面与合订保留原书',async()=>{
  await add('a','星河 第1卷');await add('b','星河 第2卷');render();initShelf();tap('hub25');tap('detail25');fill('#intro25','一段简介');fill('#cover25','b');fill('#missing25','3');tap('keep25');tap('detail25');assert(x('#cover25').value==='b'&&x('#intro25').value==='一段简介');tap('merge25');assert(books.length===2&&shelf.querySelectorAll('.book').length===2);moyeVolumeBack();assert(x('.folder'))
 })
 await run('多标签和状态跨组过滤',async()=>{
  const g=await saveGroupName('分组');await add('a','长夜');await add('b','星河',{groupId:g.id});enterFolder('');initShelf();tap('hub25');tap('filter25');tap('apply25');tap('tag25',1);fill('#tags25','轻小说，校园,轻小说');fill('#state25','搁置');tap('saveTags25');await pause();tap('hub25');tap('filter25');fill('#tag','校园');fill('#status','搁置');tap('apply25');assert(shelf.querySelectorAll('[data-a="read25"]').length===1&&x('[data-a="read25"]').textContent==='星河')
 })
 await run('摘录笔记与标签完整恢复',async()=>{
  await add('a','冬日');render();initShelf();tap('open');await pause();tap('quote25');fill('#memo25','心情');tap('saveNote25');tap('back');const data=await backupData();assert(data.appearance.state.desk.books.ka.notes[0].memo==='心情');tap('hub25');tap('notes25');tap('delete25');tap('cancel');await restoreBackup(jsonFile(data));tap('hub25');tap('notes25');assert(x('dialog').textContent.includes('心情'));tap('jump25');await pause();assert(x('.chapter p').style.background)
 })
 await run('首页组件排序与模糊保存',async()=>{
  await add('a','原书',{lastRead:Date.now()});render();initShelf();tap('hub25');tap('layout25');fill('#blur25','9');tap('down25');tap('keepLayout25');const o=window.shelf23.backup(false).state.desk;assert(o.blur===9&&o.blocks[1]==='最近')
 })
 await run('插图防剧透开关与收藏',async()=>{
  const b=await add('a','原书',{format:'EPUB'});b.gallery=[{href:'a',path:'a.jpg',chapter:0,blob:async()=>new Blob(['img'])}]
  URL.createObjectURL=()=> 'blob:test';URL.revokeObjectURL=()=>{};window.Image=class{set src(v){this.width=this.height=100;this.onload()}}
  HTMLCanvasElement.prototype.getContext=()=>({drawImage(){},getImageData(){return {data:[1,1,1,255]}},fillRect(){}})
  HTMLCanvasElement.prototype.toDataURL=()=> 'data:image/jpeg;base64,YWJj'
  render();initShelf();tap('hub25');tap('atlas25');tap('photos25');await pause();assert(!x('.photos25 img'));tap('atlas25');x('#guard25').click();tap('photos25');await pause();tap('view25');await pause();tap('star25');await pause();assert(window.shelf23.backup(false).state.desk.books.ka.stars[0]==='a.jpg');tap('origin25');await pause();assert(!x('.reader').hidden)
 })
 await run('损坏摘录不覆盖原书',async()=>{
  await add('a','原书');render();initShelf();const data=await backupData();data.appearance.state.desk.books.ka={tags:[],stars:[],notes:[{row:-1}]};data.books[0].title='破损';await restoreBackup(jsonFile(data));assert(books[0].title==='原书')
 })
 await run('拖动书籍与文件夹',async()=>{
  await add('a','春');await add('b','秋');await saveGroupName('一');await saveGroupName('二');enterFolder('');initShelf();tap('hub25');tap('drag25')
  const move=async sel=>{const rows=shelf.querySelectorAll(sel);assert(rows.length===2);const before=rows[1].textContent;shelf.elementFromPoint=()=>rows[1];rows[0].dispatchEvent(new MouseEvent('pointerdown',{bubbles:true}));rows[0].dispatchEvent(new MouseEvent('pointerup',{bubbles:true}));await pause();assert(x(sel).textContent===before,'排序不一致')}
  await move('.book');await move('.folder')
 })
 await run('分批导出与摘录导出',async()=>{
  await add('a','导出测试');render();initShelf();let file;window.MoyeAndroid={exportLocal:(token,name,data)=>file={name,data}}
  tap('hub25');tap('batch24');tap('savePart');await pause();assert(JSON.parse(file.data).books.length===1);tap('cancel');tap('open');await pause();tap('quote25');fill('#memo25','摘录一');tap('saveNote25');tap('back');tap('hub25');tap('notes25');tap('md25');await pause();assert(file.name.endsWith('.md')&&file.data.includes('摘录一'))
 })
 await run('沉浸亮度和退出恢复',async()=>{
  const calls=[];window.MoyeAndroid={readingDisplay:(t,full,brightness)=>calls.push([full,brightness])}
  await add('a','书');render();initShelf();tap('open');await pause();tap('reading');x('[data-k="immersive"]').click();fill('[data-k="light"]','38');tap('readSave');await pause();assert(x('.reader header').hidden&&calls.at(-1)[1]===38)
  window.moyePause26();assert(calls.at(-1)[1]===0);window.moyeResume26();assert(calls.at(-1)[0]);tap('back');assert(calls.at(-1)[1]===0)
 })
 await run('位置回溯与备份还原',async()=>{
  const a=await add('a','旅行',{chapters:[{title:'春',text:'甲'},{title:'夏',text:'乙'}]});render();initShelf();tap('open');await pause();tap('next');await pause();tap('history26');tap('past26');await pause();assert(a.chapter===0);tap('back');const data=await backupData();assert(data.appearance.state.desk.trail.length>=2);tap('hub25');tap('history26',1);tap('clear26');tap('cancel');await restoreBackup(jsonFile(data));tap('hub25');tap('history26',1);assert(x('[data-a="past26"]'))
 })
 await run('自动翻页跨章与休眠暂停',async()=>{
  const a=await add('a','旅行',{chapters:[{title:'春',text:'甲'},{title:'夏',text:'乙'}]});render();initShelf();tap('open');await pause();tap('reading');fill('[data-k="seconds"]','3');tap('readSave');await pause();tap('assistant26');tap('auto26')
  await new Promise(ok=>setTimeout(ok,3250));assert(a.chapter===1);window.moyePause26();assert(x('[data-a="auto26"]').textContent!=='停止自动')
 })
 await run('双页与卷曲网格、夜间切换',async()=>{
  await add('a','旅行');render();initShelf();const c=x('.chapter');Object.defineProperties(c,{clientWidth:{value:800},clientHeight:{value:410},scrollWidth:{value:2400}})
  Range.prototype.getBoundingClientRect=()=>({left:10,top:10,right:20,bottom:30});Element.prototype.animate=()=>({cancel(){}});tap('open');await pause();assert(c.classList.contains('dual26')&&c.style.columnWidth==='356px')
  c.getBoundingClientRect=()=>({left:0,top:0,width:800,height:410});c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:760,clientY:100}));assert(x('.mesh26')?.children.length===10);tap('assistant26');tap('night26');assert(window.shelf23.backup(false).state.read.paper==='dark')
 })
 await run('预读下卷且不修改下卷进度',async()=>{
  const a=await add('a','旅途 第1卷'),b=await add('b','旅途 第2卷');let seen=0;const old=getTextChapter;getTextChapter=async(x,i)=>{if(x===b)seen++;return old(x,i)}
  render();initShelf();[...shelf.querySelectorAll('.open')].find(el=>el.title===a.title).click();await pause();assert(seen===1&&b.ratio===.3);tap('next');await pause();assert(seen===1&&b.ratio===0)
 })
 await run('自动滚屏与夜间设置持久化',async()=>{
  await add('a','旅行');render();initShelf();tap('open');await pause();const c=x('.chapter');Object.defineProperty(c,'scrollHeight',{value:2000});tap('reading');fill('[data-k="flow"]','scroll');fill('[data-k="speed"]','90');tap('readSave');await pause();tap('assistant26');tap('auto26');await new Promise(ok=>setTimeout(ok,300));assert(c.scrollTop>0);window.moyePause26();const n=c.scrollTop;await pause();assert(c.scrollTop===n)
 })
 await run('翻回已读卷再从历史定位',async()=>{
  const a=await add('a','花园 第1卷'),b=await add('b','花园 第2卷');render();initShelf();[...shelf.querySelectorAll('.open')].find(el=>el.title===a.title).click();await pause();tap('next');await pause();tap('prev');await pause();assert(a.done);tap('history26');tap('past26');await pause();assert(x('#nowVol').textContent==='第2卷'&&a.done)
 })
 await run('沉浸退出和自动暂停',async()=>{
  await add('a','晨光');render();initShelf();tap('open');await pause();tap('reading');x('[data-k="immersive"]').click();tap('readSave');await pause();tap('exitFull26');assert(!x('.reader header').hidden);tap('assistant26');tap('auto26');assert(!x('.auto26').hidden);tap('stop26');assert(x('.auto26').hidden)
 })
 await run('无效自动间隔拒绝还原',async()=>{
  await add('a','晨光');render();initShelf();const data=await backupData();data.appearance.state.read.seconds=0;data.books[0].title='损坏';await restoreBackup(jsonFile(data));assert(books[0].title==='晨光')
 })
 await run('旧版阅读偏好迁移补齐默认设置',async()=>{
  await add('a','旧书');render();initShelf();const data=await backupData()
  for(const k of ['seconds','dual','light','strict','rest','immersive','preload','speed'])delete data.appearance.state.read[k]
  data.appearance.state.read.size=24;await restoreBackup(jsonFile(data));const r=window.shelf23.backup(true).state.read;assert(r.size===24&&r.seconds===20&&r.preload&&r.light===0)
 })
 await run('休息提醒打断自动阅读',async()=>{
  let pulse;const orig=window.setInterval;window.setInterval=(fn,ms)=>{if(ms===1000)pulse=fn;return orig(fn,ms)}
  await add('a','假日');render();initShelf();tap('open');await pause();tap('reading');fill('[data-k="rest"]','5');tap('readSave');await pause()
  let now=Date.now();Date.now=()=>now;for(let i=0;i<302;i++){now+=1000;pulse()}assert(x('dialog').open&&x('dialog').textContent.includes('休息一下'))
 })
 await run('旧版时长、闰月、年度和跨月导航',async()=>{
  mergeStats({'2024-02-29':3661,'2024-02-28':21})
  Foot27.render(new Date(2024,1,29),'2024-02-29')
  assert(document.querySelectorAll('.date27').length===29&&document.querySelectorAll('.heat').length===84)
  assert($('#dayDetail').textContent.includes('1 小时 1 分'))
  click('[data-month="1"]');assert(document.querySelectorAll('.date27').length===31);click('[data-year="-1"]');assert($('.fp27').textContent.includes('2023 年报告'))
 })
 await run('跨午夜分摊与后台暂停',async()=>{
  const b=await add('a','星河');let n=new Date(2024,11,31,23,59,57).getTime();Date.now=()=>n
  Foot27.begin(b,'正文',0);n+=5000;Foot27.tick();Foot27.pause();n+=5000;Foot27.tick();Foot27.resume();n+=2000;Foot27.leave()
  const log=readLog();assert(log['2024-12-31']===3&&log['2025-01-01']===4)
 })
 await run('闲置上限和自动阅读豁免',async()=>{
  const b=await add('a','星河');let n=Date.now(),auto=false;Date.now=()=>n;Foot27.begin(b,'正文',0,'星河',()=>auto)
  for(let i=0;i<26;i++){n+=5000;Foot27.tick()}assert(Object.values(readLog()).reduce((a,b)=>a+b,0)===120);auto=true;n+=5000;Foot27.tick();assert(Object.values(readLog()).reduce((a,b)=>a+b,0)===125)
 })
 await run('估读字数、重复翻页、阅读速度与剩余时间',async()=>{
  const b=await add('a','星河 第1卷',{chapters:[{title:'春',text:'春'.repeat(1200)}],ratio:0,author:'甲作家'})
  let n=Date.now();Date.now=()=>n;Foot27.begin(b,(await getTextChapter(b,0)).text,0,'星河');Foot27.move(b,.5);Foot27.move(b,.25);Foot27.move(b,.5)
  for(let i=0;i<12;i++){n+=5000;Foot27.tick()}
  assert(Foot27.eta(b,.5)==='1 分');Foot27.leave();renderStats()
  const out=$('.fp27').textContent;assert(out.includes('600 字/分')&&out.includes('甲作家')&&out.includes('星河'))
 })
 await run('每日目标与连续七日成就',async()=>{
  const d={};for(let i=1;i<=7;i++)d['2024-03-0'+i]=600;mergeStats(d);renderStats()
  $('#minutes27').value='10';$('#target27').dispatchEvent(new Event('submit',{cancelable:true}));assert(Foot27.export().goal===10&&$('.fp27').textContent.includes('连续 7 天')&&$('.fp27').textContent.includes('达标 7 天'))
 })
 await run('弹窗暂停与阅读助手预估',async()=>{
  await add('a','星河',{chapters:[{title:'甲',text:'春'.repeat(500)}]});render();initShelf();tap('open');await pause();tap('assistant26')
  assert(x('#eta27').textContent.includes('一分钟'));const old=JSON.stringify(readLog());Foot27.tick(Date.now()+5500);assert(JSON.stringify(readLog())===old)
 })
 await run('重复恢复两种备份不累加',async()=>{
  const b=await add('a','春');render();initShelf();let now=Date.now();Date.now=()=>now;Foot27.begin(b,'花'.repeat(1000),0);Foot27.move(b,.5);now+=5000;Foot27.tick();Foot27.leave()
  const data=await backupData(),small=progressData();assert(small.footprints&&data.footprints)
  for(const a of [data,small,data])await restoreBackup(jsonFile(a))
  const rows=Object.values(Foot27.export().days);assert(rows.reduce((n,r)=>n+r['b:a'][1],0)===500&&Object.values(readLog()).reduce((a,b)=>a+b,0)===5)
 })
 await run('拒绝损坏统计并保留原书',async()=>{
  await add('a','原书');render();const data=await backupData();data.books[0].title='损坏';data.footprints.days={'2026-02-31':{}};await restoreBackup(jsonFile(data));assert(books[0].title==='原书')
 })
 await run('实际书架入口和日历详情',async()=>{
  await add('a','新书');render();initShelf();tap('open');await pause();tap('back');tap('stats');assert($('.fp27')&&shelf.host.hidden);click('.date27');assert($('#dayDetail').textContent.includes('-01'))
 })
 await run('跳转不计字数与同章回读去重',async()=>{
  const b=await add('a','原书');Foot27.begin(b,'甲'.repeat(100),.8);Foot27.move(b,.9);Foot27.leave(false);Foot27.begin(b,'甲'.repeat(100),0);Foot27.move(b,.9);Foot27.leave()
  assert(Foot27.export().days[dayKey()]['b:a'][1]===10)
 })
 await run('跨章跳转、重排和标记已读不增加字数',async()=>{
  const a=await add('a','明天',{ratio:0,chapters:[{title:'一',text:'甲'.repeat(1200)},{title:'二',text:'乙'.repeat(1500)}]});render();initShelf();tap('open');await pause();tap('toc');fill('#jumpInput','2');tap('jump');await pause();assert(a.chapter===1);tap('reading');fill('[data-k="size"]','25');tap('readSave');await pause();tap('back')
  assert(Object.values(Foot27.export().days).every(day=>!day['b:a']?.[1]))
 })
 await run('2.6 备份保留足迹与自定义目标',async()=>{
  await add('a','花田');render();initShelf();const old=await backupData();delete old.footprints;old.activity={'2024-01-01':700}
  renderStats();$('#minutes27').value='35';$('#target27').dispatchEvent(new Event('submit',{cancelable:true}));await restoreBackup(jsonFile(old))
  assert(Foot27.export().goal===35&&readLog()['2024-01-01']===700)
 })
 await run('跨年年度报告与作者排序',async()=>{
  const x=await add('a','北风',{author:'甲'}),y=await add('b','南风',{author:'乙'});let now=new Date(2025,0,1,12).getTime();Date.now=()=>now
  for(const b of [x,y,y]){Foot27.begin(b,'字',0,b.title);now+=5000;Foot27.leave()}
  Foot27.render(new Date(2025,1,1));const text=$('.fp27').textContent;assert(text.indexOf('1　乙')>=0&&text.indexOf('2　甲')>=0);click('[data-year="-1"]');assert(!$('.fp27').textContent.includes('1　乙'))
 })
 await run('暂停时弹窗不得累计',async()=>{
  const b=await add('a','测试');let now=Date.now();Date.now=()=>now;Foot27.begin(b,'字',0,'测试',()=>false,()=>true);now+=4500;Foot27.pause();assert(!Object.keys(readLog()).length)
 })
 await run('慢章节加载失败保留上一次正文和进度',async()=>{
  const b=await add('a','书',{chapters:[{title:'一',text:'起点'},{title:'二',text:'中间'},{title:'三',text:'末段'}]})
  render();initShelf();await openBook(b.id);const old=getTextChapter;getTextChapter=async(x,i)=>{if(i===2)throw Error('测试失败');return old(x,i)}
  await goChapter(2);await pause();assert(active.chapter===0&&$('#readingContent').textContent.includes('起点'));closeReader();await pause();assert((await readBooks())[0].chapter===0)
 })
 await run('旧请求晚到不能覆盖新位置',async()=>{
  const b=await add('a','书',{chapters:[0,1,2,3].map(i=>({title:'章'+i,text:'内容'+i}))})
  render();initShelf();await openBook('a');let release;const old=getTextChapter;getTextChapter=(x,i)=>i===2?new Promise(resolve=>release=resolve):old(x,i)
  const stale=goChapter(2);await goChapter(3);release({title:'二',text:'迟到'});await stale;assert(b.chapter===3&&$('#readingContent').textContent.includes('内容3'));closeReader();await pause();assert((await readBooks())[0].chapter===3)
 })
 await run('退出时取消尚未提交的切章',async()=>{
  const b=await add('a','书',{chapters:[0,1,2].map(i=>({title:'章'+i,text:'内容'+i}))})
  render();initShelf();await openBook(b.id);let release;const old=getTextChapter;getTextChapter=(x,i)=>i===2?new Promise(resolve=>release=resolve):old(x,i)
  const pending=goChapter(2);closeReader();release({title:'三',text:'迟到'});await pending;await pause();assert(!active&&!$('#readingContent').textContent&&(await readBooks())[0].chapter===0)
 })
 await run('缓存区分同 ID 的不同正文版本',async()=>{
  const a=await tmp('same'),b=await tmp('same');await dbOp('readwrite',s=>s.put({bookId:b.textKey,index:0,text:'替换版'}),'textChapters')
  assert((await getTextChapter(a,0)).text==='更新正文');assert((await getTextChapter(b,0)).text==='替换版')
 })
 await run('超长章节不驻留在正文和排版缓存中',async()=>{
  const b=await add('a','书',{chapters:[{title:'章',text:'字'.repeat(270000)}]});const c=await getTextChapter(b,0)
  assert(chapterHTML(c).length>270000&&textCache.size===0&&chapterHTMLCache.size===0)
 })
 await run('两个阅读器退出后释放正文和格式缓存',async()=>{
  await add('a','书');render();initShelf();tap('open');await pause();assert(textCache.size&&chapterHTMLCache.size);tap('back');assert(!textCache.size&&!chapterHTMLCache.size)
  await openBook('a');assert(textCache.size&&chapterHTMLCache.size);closeReader();assert(!textCache.size&&!chapterHTMLCache.size&&!$('#readingContent').textContent)
 })
 await run('新版跨卷读取失败保留当前卷和未读标记',async()=>{
  const b=await add('a','旅途 第1卷');await add('b','旅途 第2卷');const old=getTextChapter;getTextChapter=async(x,i)=>{if(x.id==='b')throw Error('失败');return old(x,i)}
  render();initShelf();[...shelf.querySelectorAll('.open')].find(el=>el.title===b.title).click();await pause();tap('next');await pause();assert(!b.done&&x('#nowVol').textContent==='第1卷');tap('back')
 })
 await run('原书图文和正文请求互斥',async()=>{
  const b=await add('a','双模式');const old=ReaderCore.request('classic',b,0),next=ReaderCore.request('original',b,0)
  assert(!ReaderCore.commit(old,.92)&&b.ratio===.3);stopRich();assert(!ReaderCore.live(next))
  const live=ReaderCore.request('volume',b,0);stopRich();assert(ReaderCore.live(live));ReaderCore.release()
 })
 await run('首次开书未完成时返回留在书架',async()=>{
  await add('a','夜航');render();initShelf();let release;getTextChapter=()=>new Promise(ok=>release=ok);tap('open');await wait(()=>release)
  const handled=moyeVolumeBack();release({title:'一',text:'迟到'});await pause();assert(handled&&x('.reader').hidden&&!shelf.host.hidden,'返回键未被消费')
 })
 await run('手动续卷失败不提前标记读完',async()=>{
  const a=await add('a','远行 第1卷');await add('b','远行 第2卷');render();initShelf()
  const old=getTextChapter;getTextChapter=(b,i)=>b.id==='b'?Promise.reject(Error('失败')):old(b,i)
  tap('reading');x('[data-k="continuous"]').click();tap('readSave');await pause()
  ;[...shelf.querySelectorAll('.open')].find(o=>o.title===a.title).click();await pause();tap('next');tap('continue');await pause()
  assert(!a.done&&a.ratio===.3&&!(await readBooks()).find(b=>b.id==='a').done,'续卷失败改写了原卷进度')
 })
 await run('历史跳转失败后仍按原系列翻卷',async()=>{
  const a=await add('a','远行 第1卷');await add('b','远行 第2卷');const c=await add('c','另一部书');render();initShelf()
  const enter=b=>[...shelf.querySelectorAll('.open')].find(o=>o.title===b.title).click()
  enter(c);await pause();tap('back');enter(a);await pause()
  const old=getTextChapter;getTextChapter=(b,i)=>b===c?Promise.reject(Error('失败')):old(b,i)
  tap('history26');tap('past26');await pause();tap('next');await pause();assert(x('#nowVol').textContent==='第2卷','跳转失败后系列错乱')
 })

 await run('手动续卷成功后保存读完并沿用下卷位置',async()=>{
  const a=await add('a','夜风 第1卷'),b=await add('b','夜风 第2卷',{ratio:.68});render();initShelf()
  tap('reading');x('[data-k="continuous"]').click();tap('readSave');await pause()
  ;[...shelf.querySelectorAll('.open')].find(o=>o.title===a.title).click();await pause();tap('next');tap('continue');await pause()
  const saved=await readBooks();assert(saved.find(x=>x.id==='a').done&&saved.find(x=>x.id==='b').ratio===.68&&x('#nowVol').textContent==='第2卷')
 })
 console.log({passes,failed});process.exitCode=failed?1:0
})();