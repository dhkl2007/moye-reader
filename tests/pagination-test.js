'use strict';
(async()=>{
 const log=document.createElement('pre');log.id='pageResult';document.body.prepend(log)
 let n=0
 const test=(label,t)=>{if(!t)throw Error(label);log.textContent+=++n+' PASS '+label+'\n'}
 const wait=async f=>{for(let i=0;i<360;i++){if(f())return;await new Promise(r=>setTimeout(r,25))}throw Error('等待超时')}
 const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 try{
  await wait(()=>$('#bookGrid'))
  const shadow=Array.from(document.body.children).find(e=>e.shadowRoot).shadowRoot
  const x=s=>shadow.querySelector(s),tap=a=>x('[data-a="'+a+'"]').click()
  const sample='落日映在远处的屋檐上，云雾越过长长的山脊。'
  await importFiles([new File(['第一章 远程\n'+Array.from({length:170},(_,i)=>sample+i).join('\n')],'云边 第1卷.txt'),new File(['第一章 风\n村口有片槐树林。'],'云边 第2卷.txt')])
  const find=t=>Array.from(shadow.querySelectorAll('.open')).find(b=>b.title===t)
  test('统一首页',!!find('云边 第1卷')&&!shadow.host.hidden)
  find('云边 第1卷').click();await wait(()=>x('.chapter.paged'));await frame()
  const c=x('.chapter'),width=c.clientWidth
  test('真实分栏',width>250&&c.scrollWidth>width*2&&c.scrollTop===0)
  const rect=c.getBoundingClientRect()
  c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:rect.right-20,clientY:rect.top+60}))
  test('翻到下一页',Math.abs(c.scrollLeft-width)<3)
  test('纸张动画',!!x('.leaf')||matchMedia('(prefers-reduced-motion: reduce)').matches)
  await wait(()=>!x('.leaf'))
  const drag24=(k,x)=>{const e=new Event('touch'+k,{bubbles:true,cancelable:true});e.touches=e.changedTouches=[{clientX:x,clientY:180}];c.dispatchEvent(e)}
  drag24('start',300);drag24('move',190);drag24('end',295);await frame()
  test('中途取消',Math.abs(c.scrollLeft-width)<3&&!x('.leaf'))
  drag24('start',300);drag24('move',160);drag24('end',120);await wait(()=>!x('.leaf'))
  test('跟手提交',Math.abs(c.scrollLeft-width*2)<3)
  const saved24=books.find(b=>b.title==='云边 第1卷').anchor24
  test('正文位置',saved24&&saved24.row>=0)
  const fill=(e,t)=>{e.value=t;e.dispatchEvent(new Event('input'))}
  tap('reading');fill(x('[data-k="size"]'),'26');tap('readSave');await frame()
  test('字号变化重排',Math.abs(c.scrollLeft%c.clientWidth)<2&&c.scrollLeft>0)
  const p24=c.querySelectorAll('p')[saved24.row],r24=document.createRange()
  r24.setStart(p24.firstChild,saved24.offset);r24.setEnd(p24.firstChild,saved24.offset+1)
  const rect24=r24.getBoundingClientRect()
  test('字号变化后原字仍可见',rect24.left>=rect.left&&rect24.right<=rect.right)
  tap('toc');tap('searchSeries');fill(x('#needle'),'槐树');tap('searchRun');await wait(()=>x('.hit'));tap('result');await wait(()=>x('.chapter mark'));await frame()
  test('跨卷搜索',x('.chapter mark').textContent==='槐树'&&x('#nowVol').textContent==='第2卷')
  tap('prev');await wait(()=>x('#nowVol').textContent==='第1卷');await frame()
  const range=document.createRange(),last=c.querySelector('p:last-of-type').lastChild
  range.setStart(last,last.length-1);range.setEnd(last,last.length)
  const end=range.getBoundingClientRect(),box=c.getBoundingClientRect()
  test('向前跨卷在末页',c.scrollLeft>0&&end.width>0&&end.right<=box.right+1&&end.left>=box.left-1&&end.bottom<=box.bottom+1&&end.top>=box.top-1)
  await wait(()=>!x('.leaf'));tap('next');await wait(()=>x('#nowVol').textContent==='第2卷');await frame()
  test('向后跨卷',c.scrollLeft===0&&x('#nowPro').textContent.includes('系列'))
  tap('back');await frame()
  const z=new JSZip()
  z.file('mimetype','application/epub+zip')
  z.file('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
  let entries='',spine=''
  for(let i=1;i<=2;i++){
   const a=document.createElement('canvas');a.width=300;a.height=450;const ctx=a.getContext('2d');ctx.fillStyle=i===1?'red':'green';ctx.fillRect(0,0,300,450)
   z.file(i+'.png',a.toDataURL().split(',')[1],{base64:true})
   z.file(i+'.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><title>第'+i+'卷</title></head><body><h1>第'+i+'卷</h1><img src="'+i+'.png"/><p>故事第'+i+'卷的开头。</p></body></html>')
   entries+='<item id="c'+i+'" media-type="application/xhtml+xml" href="'+i+'.xhtml"/><item id="i'+i+'" media-type="image/png" href="'+i+'.png"/>'
   spine+='<itemref idref="c'+i+'"/>'
  }
  z.file('book.opf','<package version="3.0" xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>云海合集</dc:title></metadata><manifest>'+entries+'</manifest><spine>'+spine+'</spine></package>')
  const blob=await z.generateAsync({type:'blob',compression:'DEFLATE'})
  await importFiles([new File([blob],'云海合集.epub')]);await frame()
  const b=books.find(b=>b.title==='云海合集')
  test('双卷EPUB导入',!!b&&b.chapters.length===2)
  await wait(()=>window.shelf23.backup(true).images.filter(([k])=>k.startsWith(b.id+'#')).length===2)
  const m=new Map(window.shelf23.backup(true).images)
  test('分卷封面不同',m.get(b.id+'#0')!==m.get(b.id+'#1'))
  find('云海合集').click();await wait(()=>x('.inline24 img')?.naturalWidth>0);await frame()
  test('正文插图',x('.inline24 img').naturalHeight===450)
  tap('zoom24');await frame();tap('scale24');test('插图放大',x('#lens24 img').style.transform.includes('scale(2)'));tap('cancel')
  tap('reading');x('[data-k="illustrated"]').click();tap('readSave');await frame();await frame()
  test('关闭插图',!x('.inline24'));tap('back');await frame()
  const data=await backupData();await restoreBackup(new File([JSON.stringify(data)],'sum.json'));await frame()
  test('完整备份恢复图片',new Map(window.shelf23.backup(true).images).get(b.id+'#1')===m.get(b.id+'#1'))
  log.textContent+=n+' 项全部通过'
 }catch(e){log.textContent+='FAIL '+e.stack}
})();
