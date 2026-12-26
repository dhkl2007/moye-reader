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
 await run('新卷架切换、阅读、原书架进度持久化',async()=>{
  const b=await add('b','北海 第十二卷（下）',{chapters:[{title:'第一卷 海',text:'船'},{title:'第二卷 岸',text:'山'}],ratio:0});
  await add('a','北海 第三卷');render();
  const s=Array.from(document.querySelectorAll('body>div')).find(e=>e.shadowRoot)?.shadowRoot;
  assert(s,'卷架未载入'); const x=k=>s.querySelector(k),tap=k=>{let el=x(k);assert(el,'missing '+k);el.click()};
  click('#moyeVolumeShelf');await wait(()=>x('.book'));
  assert(s.querySelectorAll('.book').length===2,'旧书架未读取');
  for(const v of ['list','compact','wood','gallery']){tap('[data-a="mode"][data-v="'+v+'"]');assert(x('.grid.'+v),'切换 '+v)}
  tap('[data-a="open"][data-v="1"]');await wait(()=>!x('.reader').hidden);
  assert(x('#nowVol').textContent==='第1卷','卷1');
  await new Promise(r=>setTimeout(r,55));
  tap('[data-a="next"]');await wait(()=>x('#nowVol').textContent==='第2卷');
  await new Promise(r=>setTimeout(r,55));
  tap('[data-a="toc"]');assert(x('dialog').open,'目录');
  assert(moyeVolumeBack()&&!x('dialog').open,'关闭目录');
  assert(moyeVolumeBack()&&x('.reader').hidden,'退出阅读');
  assert(moyeVolumeBack()&&s.host.hidden,'退出卷架');
  assert((await readBooks()).find(t=>t.id==='b').chapter===1,'进度');
 });
 await run('卷册修改与合订本不移动或改写原书',async()=>{
  const b=await add('b','长夜 第七卷');render();click('#moyeVolumeShelf');
  const s=Array.from(document.querySelectorAll('body>div')).find(e=>e.shadowRoot).shadowRoot;
  const x=k=>s.querySelector(k),tap=k=>x('[data-a="'+k+'"]').click();
  await wait(()=>x('.book'));tap('info');x('#label').value='外传';tap('metadata');assert(x('.tag').textContent==='外传');
  tap('album');x('#albumTitle').value='精选';x('.choice input').click();tap('albumSave');
  assert(x('h1').textContent==='精选'&&x('.book'),'合订本');tap('album');tap('dissolve');tap('confirmDissolve');
  const re=(await readBooks())[0];assert(re.title==='长夜 第七卷'&&!re.groupId&&books.length===1);
  tap('settings');tap('apply');assert(!x('dialog').open,'外观');
 });
 console.log({passes,failed});process.exitCode=failed?1:0;
})();
