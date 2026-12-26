(function(){
'use strict';
function engine(){
const digits='零一二三四五六七八九'
function number(t){
 let s=String(t).normalize('NFKC').toUpperCase().replace(/两/g,'二').replace(/〇/g,'零')
 if(/^\d+(?:\.\d+)?$/.test(s))return Number(s)
 if(/^[IVXLCDM]+$/.test(s)&&/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)){
  const nums=[...s].map(c=>({I:1,V:5,X:10,L:50,C:100,D:500,M:1000})[c])
  return nums.reduce((a,x,i)=>a+(x<nums[i+1]?-x:x),0)
 }
 if(!/^[零一二三四五六七八九十百千]+$/.test(s))return NaN
 let a=0,v=0
 for(const c of s){let unit={十:10,百:100,千:1000}[c];if(unit){a+=(v||1)*unit;v=0}else v=v*10+digits.indexOf(c)}
 return a+v
}
const num='(\\d{1,4}(?:\\.\\d{1,2})?|[〇零一二两三四五六七八九十百千]+|[IVXLCDM]+)'
const exp=[new RegExp('(?:第\\s*)?'+num+'\\s*[卷册部](?!分)','i'),new RegExp('(?:vol(?:ume)?\\.?|卷|册)\\s*'+num+'(?![a-z0-9章回])','i'),new RegExp('第\\s*'+num+'(?=\\s*[（(]?[上中下]册)','i'),/(?:^|[\s_\-·(【\[])(\d{1,3}(?:\.\d{1,2})?|[IVXLCDM]+)(?=$|[)】\]\s:：·-])/i]
function parse(t){
 const raw=String(t||'').replace(/\.(txt|epub|html?|md)$/i,'').trim(),s=raw.normalize('NFKC'),clean=x=>x.replace(/^[\s\[\]《》【】()·:—_-]+|[\s\[\]《》【】()·:—_-]+$/g,'')
 let m,n
 for(let i=0;i<exp.length;i++){
  const hit=exp[i].exec(s)
  if(!hit)continue
  n=number(hit[1])
  if(!Number.isFinite(n)||n>9999)continue
  if(i===3&&(!clean(s.slice(0,hit.index))||/^\d+\s*(章|回)/.test(s.slice(hit.index).trim())))continue
  m=hit;break
 }
 if(!m){
  const suffix=/(番外|外传|特别篇|[上中下]册)(?:\s*(\d+))?(?=$|[)】\s:·-])/.exec(s)
  if(suffix)return {series:clean(s.slice(0,suffix.index))||raw,label:suffix[0],sub:clean(s.slice(suffix.index+suffix[0].length)),order:({'上册':1,'中册':2,'下册':3}[suffix[1]]??10000+Number(suffix[2]||0))}
  return {series:raw,label:'',sub:'',order:20000}
 }
 let sub=clean(s.slice(m.index+m[0].length)),part=/^([上中下])(?:册|(?=$|[)\s·:—-]))/.exec(sub)
 if(part)sub=clean(sub.slice(part[0].length))
 return {series:clean(s.slice(0,m.index))||sub||raw,label:'第'+n+'卷'+(part?' · '+part[1]:''),sub,order:n,n,part:part?('上中下'.indexOf(part[1])+1):0}
}
function scan(chapters){
 let items=[],started=false,max=0,restarts=[]
 for(let i=0;i<chapters.length;i++){
  let title=String(chapters[i].title||'').normalize('NFKC').trim()
  const heading=/^(?:[【\[(《]\s*)?(?:第\s*)?(?:[零〇一二两三四五六七八九十百千\d.IVXLCDM]+\s*[卷部册](?!分)|卷\s*[一二两三四五六七八九十百千\d]+|vol(?:ume)?\.?\s*\d+|番外|外传)/i.test(title)
  if(heading){let p=parse(title);if(p.label&&p.label!==items.at(-1)?.label)items.push({i,label:p.label,name:p.sub,source:'标题'})}
  const m=/^第\s*([\d一二三四五六七八九十百千零〇两]+)\s*[章节回]/.exec(title)
  if(m){const x=number(m[1]);if(x===1){if(started&&max>=3)restarts.push(i);started=true;max=0}max=Math.max(max,x)}
 }
 if(!items.length&&restarts.length)items=[0,...restarts].map((i,k)=>({i,label:'第'+(k+1)+'卷',source:'推测',name:''}))
 if(items.length&&items[0].i)items.unshift({i:0,label:'卷前',name:''})
 return items
}
function locate(cuts,i,total,ratio=0){
 const k=cuts.reduce((a,b,j)=>b.i<=i?j:a,-1)
 const cut=cuts[k],start=cut?.i||0,end=cuts[k+1]?.i??total
 return {cut,start,end,percent:Math.round(Math.max(0,Math.min(1,(i-start+ratio)/Math.max(1,end-start)))*100)}
}
function audit(list){
 let counts=new Map(),gaps=[],duplicates=[]
 for(const v of list)if(Number.isInteger(v.n)){
  const key=v.n+':'+(v.part||0)
  if(counts.has(key))duplicates.push(v.label)
  counts.set(key,v.n)
 }
 let nums=Array.from(new Set(counts.values())).sort((a,b)=>a-b)
 for(let i=1;i<nums.length;i++){let a=nums[i-1]+1,b=nums[i]-1;if(b>=a)gaps.push(a===b?String(a):a+'–'+b)}
 return {gaps,duplicates:[...new Set(duplicates)]}
}
return {number,parse,scan,locate,audit}
}
function archiveSupport(){
 const u8=new TextDecoder()
 async function unzip(blob){
  if(blob.size>150*1024*1024)throw Error('EPUB 超过 150 MiB')
  const bytes=new Uint8Array(await blob.arrayBuffer()),d=new DataView(bytes.buffer)
  const u=i=>d.getUint16(i,true),v=i=>d.getUint32(i,true)
  let i=bytes.length-22
  for(;i>=Math.max(0,bytes.length-65557);i--)if(v(i)===0x06054b50&&i+22+u(i+20)===bytes.length)break
  if(i<0||i<bytes.length-65557||u(i+10)>12000)throw Error('无法识别 EPUB 文件目录')
  let n=u(i+10),pos=v(i+16),map=new Map(),sum=0
  for(let k=0;k<n;k++){
   if(v(pos)!==0x02014b50)throw Error('EPUB 目录异常')
   const name=u8.decode(bytes.subarray(pos+46,pos+46+u(pos+28)))
   if(!name.endsWith('/'))map.set(name,{off:v(pos+42),packed:v(pos+20),len:v(pos+24),method:u(pos+10),locked:u(pos+8)&1})
   pos+=46+u(pos+28)+u(pos+30)+u(pos+32)
  }
  async function get(name){
   const f=map.get(name)
   if(!f||f.locked||f.len>24*1024*1024||v(f.off)!==0x04034b50)throw Error('缺失、加密或过大的资源')
   const st=f.off+30+u(f.off+26)+u(f.off+28)
   if(st+f.packed>bytes.length)throw Error('资源不完整')
   const part=blob.slice(st,st+f.packed)
   if(!f.method&&part.size===f.len)return part
   if(f.method!==8||!window.DecompressionStream)throw Error('请使用支持 EPUB 解压的新版浏览器')
   const reader=part.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
   const chunks=[];let len=0
   try{while(true){
    let {value,done}=await reader.read();if(done)break
    len+=value.length;sum+=value.length
    if(len>f.len||sum>384*1024*1024)throw Error('解压内容过大')
    chunks.push(value)
   }}finally{await reader.cancel().catch(()=>{})}
   if(len!==f.len)throw Error('资源不完整')
   return new Blob(chunks)
  }
  return {get,map}
 }
 function resolve(base,path){
  if(!path||/^(?:[a-z]+:|\/\/)/i.test(path))return ''
  const parts=base.split('/').slice(0,-1)
  if(path.startsWith('/'))parts.length=0
  for(let v of path.split(/[?#]/)[0].split('/')){
   try{v=decodeURIComponent(v)}catch{}
   if(v==='..')parts.pop();else if(v&&v!=='.')parts.push(v)
  }
  return parts.join('/')
 }
 const xml=s=>new DOMParser().parseFromString(s,'application/xml')
 const all=(x,name)=>Array.from(x.getElementsByTagNameNS('*',name))
 const attr=(a,k)=>a?.getAttribute(k)||''
 async function epub(file,text=true,inline=false){
  const z=await unzip(file),doc=async path=>xml((await(await z.get(path)).text()).replace(/&nbsp;/g,' '))
  const root=attr(all(await doc('META-INF/container.xml'),'rootfile')[0],'full-path')
  const opf=await doc(root),manifest=new Map(),images=[],seen=new Set(),chapters=[],navLabels=new Map()
  const main=attr(all(opf,'meta').find(x=>attr(x,'name')==='cover'),'content')
  let nav='',ncx=''
  for(const el of all(opf,'item')){
   const id=attr(el,'id'),path=resolve(root,attr(el,'href')),properties=attr(el,'properties')
   manifest.set(id,path)
   if(properties.includes('cover-image')||main===id)images.unshift({path,official:true,chapter:0})
   if(properties.split(/\s/).includes('nav'))nav=path
   if(attr(el,'media-type').includes('ncx'))ncx=path
  }
  if(nav||ncx)try{
   const docNav=await doc(nav||ncx)
   for(const a of all(docNav,nav?'a':'navPoint')){
    const path=resolve(nav||ncx,nav?attr(a,'href'):attr(all(a,'content')[0],'src'))
    const label=(nav?a:all(a,'text')[0])?.textContent.trim()
    if(path&&label&&!navLabels.has(path))navLabels.set(path,label)
   }
  }catch{}
  for(const ref of all(opf,'itemref')){
   const path=manifest.get(attr(ref,'idref'));if(!path||!z.map.has(path))continue
   const d=await doc(path)
   const title=navLabels.get(path)||d.querySelector('h1,h2,h3,title')?.textContent.trim()||'第 '+(chapters.length+1)+' 节'
   for(const el of [...all(d,'img'),...all(d,'image')]){
    const image=resolve(path,attr(el,'src')||attr(el,'href')||attr(el,'xlink:href'))
    if(image){
     let prev=el,next=el
     for(let n=0;n<5&&!prev.previousElementSibling&&prev.parentElement;n++)prev=prev.parentElement
     for(let n=0;n<5&&!next.nextElementSibling&&next.parentElement;n++)next=next.parentElement
     images.push({path:image,chapter:chapters.length,href:path,before:prev.previousElementSibling?.textContent.trim().slice(-24),after:next.nextElementSibling?.textContent.trim().slice(0,24)})
    }
   }
   if(text){
    const body=all(d,'body')[0];if(!body)continue
    body.querySelectorAll('style,script,noscript').forEach(x=>x.remove())
    body.querySelectorAll('br,p,div,li,h1,h2,h3').forEach(x=>x.append('\n'))
    const content=body.textContent.replace(/\n\s*\n/g,'\n').trim()
    if(content)chapters.push({title,text:content,sourceHref:path})
   }else chapters.push({title,sourceHref:path})
  }
  for(const path of z.map.keys())if(/cover/i.test(path))images.push({path,chapter:0})
  const gallery=[]
  for(const item of images){
   if((inline?!item.href:seen.has(item.path))||!z.map.has(item.path)||!/\.(jpe?g|png|webp|avif|gif)$/i.test(item.path))continue
   seen.add(item.path)
   gallery.push({...item,blob:async()=>z.get(item.path)})
  }
  return {title:all(opf,'title')[0]?.textContent.trim(),author:all(opf,'creator')[0]?.textContent.trim(),chapters,gallery}
 }
 function txt(s){
  let chapters=[],title='卷首',buf=[],size=0
  function flush(){if(size||title!=='卷首')chapters.push({title,text:buf.join('\n').trim()});buf=[];size=0}
  for(let line of s.replace(/^\uFEFF/,'').split(/\r\n?|\n/)){
   let x=line.trim()
   if(!x)continue
   if(x.length<95&&/^(?:第\s*[零〇一二三四五六七八九十百千万两\d.]+\s*[卷部册章节回]|卷[一二三四五六七八九十\d]+|vol(?:ume)?\.?\s*\d|序章|终章|尾声|番外|外传)/i.test(x)){flush();title=x}
   else{if(size>36000){flush();title='接上节'}buf.push(x);size+=x.length}
  }
  flush();return chapters
 }
 return {epub,txt,resolve,unzip}
}
const STYLE=":host{all:initial;position:fixed;inset:0;z-index:2147483000;display:block;color:#253f38;background:#f6f5ee;font:15px/1.6 system-ui,\"Microsoft Yahei\",sans-serif;--green:#185c4b;--ink:#193c31;--dim:#62756c;--hair:#244b391e;--leaf:#e5efe7;color-scheme:light}\n:host([hidden]),[hidden]{display:none!important}*{box-sizing:border-box}button,select,input{font:inherit;color:inherit}button,select,input:not([type=range]){border-radius:11px;border:1px solid var(--hair);background:#ffffffb8;padding:9px 13px;min-width:0}button{cursor:pointer;line-height:1.36}button:hover,button.active{background:var(--leaf);border-color:#91ae9e}button:disabled{opacity:.46;cursor:default}button.primary,.active.primary{color:white;background:var(--green);border-color:transparent}button.bare{border:0;background:transparent;padding:6px}input{accent-color:var(--green);max-width:100%}input[type=range]{min-width:0;width:100%}input[type=text]{width:100%}h1,h2,h3,p{margin:0}h1,h2,.serif{font-family:\"Songti SC\",\"SimSun\",serif}h1{font-size:32px;letter-spacing:.04em}h2{font-size:23px;line-height:1.35}h3{font-size:16px}small,.dim{color:var(--dim);font-size:13px}.row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}.between{justify-content:space-between}.grow{flex:1;min-width:0}.stack{display:grid;gap:14px}.page{height:100%;overflow:auto;overscroll-behavior:contain;background-position:center;background-size:cover}.wrap{max-width:1230px;padding:calc(24px + env(safe-area-inset-top)) 5vw 96px;margin:auto}.seal{display:inline-grid;place-items:center;color:#f9f7ef;background:var(--green);font:bold 23px serif;width:42px;height:46px;border-radius:5px 13px 5px 13px}.brand{letter-spacing:.19em;font-size:12px;font-weight:600}.hero{margin:30px 0 18px}.pills{display:flex;overflow:auto;gap:8px;padding:6px 0 12px;scrollbar-width:none}.pills button{white-space:nowrap;font-size:14px;border-radius:24px}.pills button.on{background:#205b49;color:white}.folders{display:flex;overflow:auto;gap:12px;margin:4px 0 18px;padding:4px 0}.folder{display:flex;align-items:center;gap:11px;text-align:left;flex:0 0 auto;max-width:220px}.folder b{max-width:130px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.minis{position:relative;display:grid;grid-template-columns:repeat(2,1fr);gap:2px;width:42px;height:54px;overflow:hidden;border-radius:4px;background:#dbe5da}.minis img{width:100%;height:100%;min-height:0;object-fit:cover}.minis.one img{position:absolute;inset:0}.minis.fan img{position:absolute;width:74%;height:90%;box-shadow:-2px 1px 3px #0004;bottom:1px}\n.grid{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));column-gap:var(--gap);row-gap:calc(var(--gap) + 12px);margin:16px 0;touch-action:pan-y}.book{min-width:0;position:relative}.book .open{appearance:none;display:block;text-align:left;padding:0;width:100%;border:0;background:none}.pic{width:100%;position:relative;display:block;background:#dde4d8;overflow:hidden;border-radius:var(--radius);aspect-ratio:var(--ratio);box-shadow:var(--shadow)}.pic img{display:block;width:100%;height:100%;object-fit:cover}.natural .pic img{height:auto}.book{display:grid;grid-template-columns:minmax(0,1fr);align-content:start}.book>.open{grid-area:1/1}.book>.more{grid-area:1/1;justify-self:end;align-self:end;position:static;transform:none;padding:6px 1px;background:transparent}.book .cap{padding-right:2px}.book .progress{padding-right:19px}.book>.more:focus-visible{outline:2px solid #185c4b}.compact .book>.more{position:static!important}.compact .book .cap{padding-bottom:0}.list .book>.more{align-self:center}.book .meta{min-height:32px}.blur img{filter:blur(10px);transform:scale(1.25)}.tag{position:absolute;max-width:100%;top:6px;right:5px;padding:3px 6px;border-radius:6px;line-height:1.3;font-weight:600;color:#fff;overflow-wrap:anywhere;background:var(--tag);font-size:var(--tagSize);opacity:var(--alpha)}.tag.left{left:5px;right:auto}.tag.low{bottom:6px;top:auto}.wood .pic:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#0005,#fff2 3%,#1113 6%,transparent 9%,transparent 97%,#fff5);pointer-events:none}.wood .pic:before{content:'';position:absolute;inset:auto 0 0;height:7px;background:linear-gradient(#dfc09b,#af825f);z-index:1}.meta{display:block;padding:11px 23px 0 0}.title,.sub{display:-webkit-box;overflow:hidden;-webkit-box-orient:vertical;-webkit-line-clamp:var(--lines);font-weight:600;font-size:15px;word-break:break-word}.sub{-webkit-line-clamp:1;font-weight:400;font-size:13px;color:var(--dim)}.more{position:absolute;right:-3px;top:0;transform:translateY(7px);letter-spacing:-1px}.cap{display:block;position:relative}.progress{display:flex;color:var(--dim);align-items:center;gap:7px;font-size:11px;padding-top:7px}.bar{flex:1;height:3px;border-radius:9px;background:#15392b17}.bar i{display:block;height:100%;background:#548977;border-radius:inherit}.compact .meta{padding-top:6px}.compact .title{font-size:13px}.compact .sub{font-size:11px}.compact .more{transform:none}.list .open{display:flex;align-items:center;gap:14px}.list .pic{width:78px;flex-shrink:0}.list .cap{flex:1;min-width:0}.list .title{-webkit-line-clamp:unset}.list .book{padding-bottom:12px;border-bottom:1px solid var(--hair)}.list .meta{padding-top:0}.list .more{transform:none}.empty{padding:40px 12px;text-align:center}.hint{padding:10px 14px;background:#ede7d6;color:#765223;border-radius:10px;font-size:13px}\ndialog{border:1px solid var(--hair);width:min(490px,96vw);max-height:90dvh;margin:auto;padding:0;background:#fffcf5;color:var(--ink);border-radius:20px;box-shadow:0 20px 100px #18312826;overscroll-behavior:contain}dialog::backdrop{background:#10282160}dialog header{position:sticky;top:0;z-index:3;padding:14px 18px;background:#fffcf5;border-bottom:1px solid var(--hair)}.body{padding:17px 18px 24px;overflow-wrap:anywhere}label.field{display:grid;grid-template-columns:100px minmax(0,1fr);gap:9px;align-items:center}fieldset{border:1px solid var(--hair);border-radius:13px;padding:12px;min-width:0;margin:0}legend{font-weight:bold;font-size:14px}summary{cursor:pointer;padding:8px 0}details button.entry{display:block;text-align:left;width:100%;margin-bottom:5px}.preview{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:var(--gap);pointer-events:none}.preview .pic{max-height:120px}.gallery{display:grid;gap:8px;grid-template-columns:repeat(3,minmax(0,1fr))}.gallery button{padding:4px}.gallery img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover}canvas{max-width:100%;max-height:38vh;margin:auto;border-radius:7px}.reader{background:#f6f1e3;color:#393126;position:absolute;inset:0;display:grid;grid-template-rows:auto 1fr auto}.reader header,.reader footer{font-size:13px;padding:9px 5vw;display:flex;gap:12px;align-items:center}.reader header{padding-top:calc(9px + env(safe-area-inset-top))}.reader footer{padding-bottom:calc(8px + env(safe-area-inset-bottom));justify-content:space-between}.reader .chapter{overflow:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:none;max-width:880px;width:100%;margin:auto;height:100%;padding-block:12px}.chapter p{margin:0}.chapter h2{margin:1em 0}.reader button{color:var(--ink);font-size:14px;background:#fcfaf4} .reader .chapter h2{color:inherit}.reader .rail{position:absolute;bottom:44px;left:50%;transform:translateX(-50%);width:min(94vw,520px);background:#faf8ef;padding:12px;border-radius:15px;box-shadow:0 6px 28px #23332e29;justify-content:center}.note{position:fixed;inset:auto 50% 12% auto;transform:translateX(50%);width:max-content;max-width:90%;background:#203c32;color:white;padding:10px 16px;border-radius:13px;z-index:99}.ellipsis{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.small{font-size:13px}.sample{height:96px;overflow:auto;border-radius:8px;background:#f6f1e3}\n@media(max-width:620px){.wrap{padding:calc(15px + env(safe-area-inset-top)) 16px 80px}.hero{margin:23px 0 11px}h1{font-size:27px}.row{gap:6px}button,select{font-size:14px;padding:9px 10px}.title{font-size:14px}.brand{letter-spacing:.06em}.seal{width:32px;height:37px}.reader footer{gap:4px;font-size:12px}.meta{padding-right:21px}.tag{padding:3px 4px}.folder{padding:7px 10px}.body{padding:14px}.compact .meta{padding-right:0}.compact .more{position:static;padding:1px 7px}.compact .cap{padding-bottom:18px}.compact .book>.bare{position:absolute;bottom:0;right:0}.compact .progress{padding-right:19px}.compact .cap .more{display:none}}";
function start(host){
 const real=!!host,E=engine(),A=archiveSupport()
 const mount=document.createElement('div'),root=mount.attachShadow({mode:'open'})
 document.body.append(mount)
 const q=s=>root.querySelector(s),qa=s=>Array.from(root.querySelectorAll(s))
 const h=t=>String(t??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x])
 const btn=(a,t,c='',v='')=>'<button type="button" data-a="'+a+'" class="'+c+'" data-v="'+h(v)+'">'+h(t)+'</button>'
 const modes={gallery:'画廊',wood:'实体',compact:'极简',list:'列表'}
 const defaults={mode:'gallery',cols:0,ratio:'2/3',radius:8,gap:16,shadow:2,lines:2,progress:'both',pos:'right',size:12,color:'#183f36',opacity:94,bg:'paper',folder:'quad',guard:'free',lite:false,short:true}
 const readDefaults={dual:true,immersive:false,light:0,rest:0,seconds:20,speed:28,preload:true,strict:true,illustrated:true,flow:'pages',motion:'curl',continuous:true,watch:true,zones:'prev,menu,next,prev,menu,next,prev,menu,next',size:21,line:1.85,weight:400,font:'serif',indent:2,margin:22,space:0,paragraph:.7,paper:'cream',header:true,foot:true,flip:'both',left:28,right:72}
 const fresh=()=>({style:{...defaults},by:{},meta:{},order:{},custom:{},read:{...readDefaults},themes:{},albums:{}})
 let state=fresh(),db,library=[],folders=[],scope='',term='',list=[],all=[],current,notice,timer,saveTimer,importing=false,editing,images=[],chosen,photo,cache=new Map(),urls=[],scanCache=new WeakMap(),artCache=new Map(),ready=false
 const key=id=>'k'+id
 const meta=b=>state.meta[key(b.id)]||{}
 const attrs=(b,x)=>{state.meta[key(b.id)]={...meta(b),...x};persist()}
 const titleCache=new WeakMap()
 const parsed=b=>{const m=meta(b),old=titleCache.get(b)
  if(old&&old.title===b.title&&old.label===m.label&&old.series===m.series&&old.sub===m.sub)return old.value
  const p=E.parse(b.title),v=m.label==null?p:E.parse(m.label),value={...v,label:m.label??p.label,series:m.series||p.series,sub:m.sub??p.sub}
  titleCache.set(b,{value,title:b.title,label:m.label,series:m.series,sub:m.sub});return value}
 function cuts(b){
  if(meta(b).cuts)return meta(b).cuts
  if(!scanCache.has(b.chapters))scanCache.set(b.chapters,E.scan(b.chapters))
  return scanCache.get(b.chapters)
 }
 const progress=b=>b.done?100:Math.min(99,Math.floor(((b.chapter||0)+(b.ratio||0))/b.chapters.length*100))
 const group=b=>b.groupId?'g'+b.groupId:''
 const groupLabel=()=>folders.find(g=>g.id===scope)?.name||'全部藏书'
 const getStyle=()=>({...defaults,...state.style,...state.by[key(scope)]})

 function storeDB(id,value){return new Promise((ok,bad)=>{if(!db)return bad(Error('浏览器未允许持久保存'))
  const tx=db.transaction('appearance',value===undefined?'readonly':'readwrite'),s=tx.objectStore('appearance')
  const req=value===undefined?s.get(id):value===null?s.delete(id):s.put(value,id)
  tx.oncomplete=()=>ok(req.result);tx.onabort=()=>bad(tx.error||Error('写入失败'))
 })}
 function persist(){if(db)storeDB('state',state).catch(()=>msg('设置保存失败，请检查存储空间'))}
 function msg(t){clearTimeout(timer);let n=q('.note');if(!n){n=document.createElement('div');n.className='note';n.setAttribute('role','status')} (q('dialog').open?q('dialog'):root).append(n);n.textContent=t;n.hidden=false;timer=setTimeout(()=>n.hidden=true,3200)}
 const dlg=()=>q('dialog')
 function panel(title,html){
  if(current)Foot27.tick();const showing25=dlg().open
  dlg().innerHTML='<header class="row between"><h2>'+h(title)+'</h2>'+btn('cancel','关闭','bare')+'</header><div class="body stack">'+html+'</div>'
  if(!showing25)dlg().showModal();dlg().scrollTop=0
 }
 function art(b){
  const p=parsed(b),idx=Array.from(b.id).reduce((v,c)=>(v*31+c.codePointAt(0))%6,0)
  const palette=[['#264d5b','#a5c2b0','#f8cf83'],['#9e4f34','#e79965','#f6e3b8'],['#413f5d','#9e99b7','#f2ccc6'],['#315646','#a4ae78','#f4e4a3'],['#894a5d','#da9485','#ffe6ba'],['#284572','#77a5ae','#f5d7ae']][idx]
  const [a,c,d]=palette
  const title=Array.from(p.series).slice(0,18).join(''),lines=title.match(/.{1,6}/gu)||[]
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="540" viewBox="0 0 360 540"><rect width="360" height="540" fill="'+a+'"/><rect x="15" y="15" width="330" height="510" stroke="'+d+'" fill="none" opacity=".56"/><circle cx="'+(90+idx*28)+'" cy="315" r="76" fill="'+d+'"/><path d="M0 419 Q92 283 202 353 T360 314V540H0Z" fill="'+c+'"/><path d="M0 420 Q160 472 360 344V540H0Z" fill="'+a+'" opacity=".68"/><path d="M0 495Q215 350 360 477V540H0Z" fill="'+a+'"/><g fill="#fff8eb" font-family="serif" font-size="41" font-weight="bold">'+lines.map((s,i)=>'<text x="34" y="'+(94+52*i)+'">'+h(s)+'</text>').join('')+'</g><text x="36" y="495" fill="'+d+'" font-size="17" letter-spacing="5">墨 页  ·  藏 书</text></svg>')
 }
 function cover(b,s){
  const unread=!b.done&&!b.lastRead&&!b.chapter&&!b.ratio
  const start=E.locate(cuts(b),b.chapter||0,b.chapters.length).start
  let src=(meta(b).manual?cache.get(b.id):null)||cache.get(b.id+'#'+start)||cache.get(b.id)
  if(s.guard==='series'&&unread)src=''
  return {src:src||art(b),blur:s.guard==='blur'&&unread&&!!src}
 }
 const pic=(b,s)=>{const m=cover(b,s),p=parsed(b),vol=E.locate(cuts(b),b.chapter||0,b.chapters.length).cut?.label||p.label
  return '<span class="pic '+(m.blur?'blur':'')+'"><img loading="lazy" alt="" src="'+h(m.src)+'">'+(vol?'<span class="tag '+s.pos+'">'+h(vol)+'</span>':'')+'</span>'}
 function vars(el,s,w){
  let min=s.mode==='compact'?57:s.mode==='wood'?84:90,gap=Number(s.gap),max=Math.max(1,Math.floor((w+gap)/(min+gap)))
  let n=s.mode==='list'?1:Math.min(max,Number(s.cols)||Math.max(1,Math.round((w+gap)/({compact:89,wood:142,gallery:151}[s.mode]+gap))))
  if(!s.cols&&w<490&&s.mode!=='list')n=Math.min(max,s.mode==='compact'?5:s.mode==='wood'?3:3)
  const values={cols:n,gap:gap+'px',radius:s.radius+'px',ratio:s.ratio,lines:s.lines===9?'unset':s.lines,shadow:s.lite?'none':['none','0 3px 8px #263a3020','0 5px 14px #263a3033','-4px 9px 16px #172e2745'][s.shadow],tag:s.color,tagSize:Math.min(s.size,Math.max(10,(w/n-gap)/6))+'px',alpha:s.opacity/100}
  for(const k in values)el.style.setProperty('--'+k,values[k])
  el.dataset.cols=n;return n
 }
 function getBooks(){
  let set=scope.startsWith('a')?new Set(state.albums[key(scope)]?.ids||[]):null
  const subset=library.filter(b=>set?set.has(b.id):group(b)===scope)
  const order=state.order[key(scope)],rank=new Map((order||[]).map((id,i)=>[id,i]))
  const infos=new Map(subset.map(b=>[b,parsed(b)]))
  subset.sort((a,b)=>{
   const x=infos.get(a),y=infos.get(b)
   return (rank.get(a.id)??1e7)-(rank.get(b.id)??1e7)||x.series.localeCompare(y.series,'zh')||x.order-y.order||(x.part||0)-(y.part||0)||a.title.localeCompare(b.title,'zh',{numeric:true})
  })
  return subset
 }
 let byGroup24=new Map()
 function loadLibrary(){
  if(real){library=host.books();folders=host.groups().map(g=>({id:'g'+g.id,name:g.name}))}
  else folders=[...new Set(library.map(b=>b.groupId).filter(Boolean))].map(g=>({id:'g'+g,name:g}))
  folders=folders.concat(Object.values(state.albums).map(g=>({id:g.id,name:g.name})))
  if(!folders.some(g=>g.id===scope))scope=''
  byGroup24.clear()
  const lookup=new Map()
  for(const b of library){const k=group(b);lookup.set(b.id,b);if(!byGroup24.has(k))byGroup24.set(k,[]);byGroup24.get(k).push(b)}
  for(const a of Object.values(state.albums))byGroup24.set(a.id,a.ids.map(id=>lookup.get(id)).filter(Boolean))
  const rank25=new Map(desk().folders.map((id,i)=>[id,i]))
  folders.sort((a,b)=>(rank25.get(a.id)??1e9)-(rank25.get(b.id)??1e9))
  all=getBooks()
 }
 function members(f){return byGroup24.get(f.id)||[]}
 function folderHTML(f,s){
  let bb=members(f),set=bb.slice(0,4),mode=s.folder
  if(mode==='one')set=bb.slice().sort((a,b)=>(b.lastRead||0)-(a.lastRead||0)).slice(0,1)
  const chosen25=f.id.startsWith('a')&&bb.find(b=>b.id===desk().series[key(f.name)]?.cover)
  if(chosen25)set=[chosen25]
  const own=cache.get('folder:'+f.id)
  const mini=own?'<img src="'+own+'" alt="">':set.map((b,i)=>{const m=cover(b,s);return '<img loading="lazy" alt="" src="'+h(m.src)+'" style="'+(mode==='fan'?'left:'+i*8+'%;':'')+(m.blur?'filter:blur(7px)':'')+'">'}).join('')
  return '<button class="folder" data-a="scope" data-v="'+h(f.id)+'"><span class="minis '+(own||chosen25?'one':mode)+'">'+mini+'</span><span><b>'+h(f.name)+'</b><small>'+bb.length+(f.id.startsWith('a')?' 卷 · 合订':' 本')+'</small></span></button>'
 }
 function draw(){
  loadLibrary()
  const s=getStyle(),wrap=q('.wrap'),page=q('.page')
  page.style.backgroundColor=({paper:'#f6f5ee',white:'#fcfcfb',mint:'#e6efe9',wood:'#e7d8c5',gradient:'#f4eee5'})[s.bg]||'#f6f5ee'
  page.style.backgroundImage=s.bg==='gradient'?'linear-gradient(140deg,#dbeae0,#faf5e7 50%,#efe2d7)':s.bg==='wood'?'repeating-linear-gradient(2deg,#a0633510 0px,transparent 4px,transparent 11px)':s.bg==='photo'&&cache.get('wall')?'linear-gradient(#fff9,#fff9),url('+cache.get('wall')+')':'none'
  page.classList.toggle('arrange25',arranging25)
  wrap.innerHTML=top23(s)
  home25()
  q('#search').oninput=e=>{term=e.target.value;sync23()}
  q('#status23').onchange=e=>{status23=e.target.value;sync23()}
  q('#status23').value=status23
  if(q('#sorting')){q('#sorting').value=sorting;q('#sorting').onchange=e=>{sorting=e.target.value;sync23()}}





  grid()
 }
 let limit24=80
 function grid(more=false){
  if(more!==true)limit24=80
  if(!q('.grid'))return
  const s=getStyle(),el=q('.grid');el.className='grid '+s.mode+(s.ratio==='auto'?' natural':'')
  vars(el,s,el.clientWidth)
  list=scope.startsWith('a')?all.filter(b=>status23==='all'||(status23==='done'?b.done:b.lastRead&&!b.done)).filter(b=>[b.title,b.author,parsed(b).series,parsed(b).label,parsed(b).sub].join(' ').toLowerCase().includes(term.trim().toLowerCase())):host.ordered()
  const series=new Set(all.map(b=>parsed(b).series))
  const report=E.audit(all.map(parsed)),notes=[report.gaps.length?'可能缺卷 '+report.gaps.join('、'):'',report.duplicates.length?'可能重复 '+report.duplicates.join('、'):''].filter(Boolean)
  q('.audit').innerHTML=scope&&series.size===1&&notes.length?'<p class="hint">'+h(notes.join('　'))+'</p>':''
  el.innerHTML=list.slice(0,limit24).map((b,i)=>{
   const p=parsed(b),pr=progress(b),short=s.short&&scope&&series.size===1&&p.label
   return '<div class="book"><button class="open" data-a="open" data-v="'+i+'" title="'+h(b.title)+'" aria-label="'+h(b.title)+'">'+pic(b,s)+'<span class="cap"><span class="meta">' + (!scope&&term&&b.groupId?'<small>'+h(folders.find(f=>f.id===group(b))?.name)+'</small>':'')+''+(s.lines?'<span class="title">'+h(short?p.sub||p.label:p.series)+'</span>':'')+(s.mode==='list'?'<span class="sub">'+h(b.author||'本地书籍')+' · '+b.chapters.length+' 章</span>':'')+(!short&&p.sub?'<span class="sub">'+h(p.sub)+'</span>':'')+'</span>'+(s.progress==='off'?'':'<span class="progress">'+(s.progress!=='number'?'<span class="bar"><i style="width:'+pr+'%"></i></span>':'')+(s.progress!=='bar'?pr+'%':'')+'</span>')+'</span></button>'+btn('info','•••','bare more',i)+'</div>'
  }).join('')||'<div class="empty">暂时没有匹配的书籍</div>'
  if(list.length>limit24)el.insertAdjacentHTML('beforeend',btn('more24','再显示 '+Math.min(80,list.length-limit24)+' 本 · 共 '+list.length+' 本'))
  qa('.book').forEach(el=>{const o=el.querySelector('.open'),m=el.querySelector('.more');m.setAttribute('aria-label','编辑 '+o.title);})
  if(!scope&&q('.folders'))q('.folders').hidden=!!term.trim()
  if(q('#status23'))q('#status23').options[0].text=scope?'全部':term.trim()?'全架搜索':'未分组'
  if(!list.length)el.innerHTML='<p class="empty" style="grid-column:1/-1">'+(!scope&&!term&&!all.length?'书都在上面的分组里':'没有匹配的书籍')+'</p>'
 }

 function fields(o,defs){
  return defs.map(([k,label,opt,hi,step])=>'<label class="field"><span>'+label+'</span>'+(
   opt==='check'?'<input data-k="'+k+'" type="checkbox" '+(o[k]?'checked':'')+'>':
   opt==='color'?'<input type="color" data-k="'+k+'" value="'+o[k]+'">':
   typeof opt==='object'?'<select data-k="'+k+'">'+Object.entries(opt).map(([v,t])=>'<option value="'+v+'" '+(String(o[k])===v?'selected':'')+'>'+t+'</option>').join('')+'</select>':
   '<div class="row"><input type="range" class="grow" data-k="'+k+'" min="'+opt+'" max="'+hi+'" step="'+(step||1)+'" value="'+o[k]+'"><output>'+o[k]+'</output></div>')+'</label>').join('')
 }
 function bind(o,change){
  qa('[data-k]').forEach(x=>x.oninput=()=>{
   const k=x.dataset.k;o[k]=x.type==='checkbox'?x.checked:typeof o[k]==='number'?Number(x.value):x.value
   if(x.nextElementSibling?.tagName==='OUTPUT')x.nextElementSibling.textContent=o[k]
   change()
  })
 }
 let draft,themeId
 function settings(s=getStyle()){
  draft={...s}
  panel(scope?'外观 · '+groupLabel():'书架外观',
  '<div class="preview"></div><div class="dim" id="colinfo"></div>'+
  fields(draft,[['mode','书架布局',modes],['cols','每行本数',{0:'自动',2:'2 本',3:'3 本',4:'4 本',5:'5 本',6:'6 本',7:'7 本'}],['ratio','封面比例',{'2/3':'2 ∶ 3','3/4':'3 ∶ 4',auto:'原图'}],['gap','间距',4,28],['radius','圆角',0,24],['shadow','阴影',{0:'关闭',1:'轻微',2:'标准',3:'立体'}],['lines','书名',{0:'隐藏',1:'单行',2:'双行',9:'完整显示'}],['short','系列内简写','check'],['progress','进度',{both:'进度条和数字',bar:'进度条',number:'百分比',off:'隐藏'}],['folder','分组封面',{quad:'四宫格',one:'最近阅读',fan:'堆叠'}],['guard','未读封面',{free:'显示原图',blur:'模糊处理',series:'文字封面'}],['lite','低性能模式','check']])+
  '<fieldset class="stack"><legend>卷数角标</legend>'+fields(draft,[['pos','位置',{right:'右上',left:'左上',low:'右下'}],['color','底色','color'],['size','字号',10,20],['opacity','透明度',40,100]])+'</fieldset>'+
  fields(draft,[['bg','背景',{paper:'暖纸',mint:'青瓷',white:'素白',wood:'浅木',gradient:'渐变',photo:'自选图片'}]])+
  '<div class="row">'+btn('wall','选择共用背景图')+(scope?btn('folderPic','更换本组封面')+btn('folderClear','还原组封面'):'')+'</div>'+
  '<div class="row"><select id="theme" class="grow"><option value="">我的方案</option>'+Object.keys(state.themes).map(k=>'<option value="'+h(k)+'">'+h(k.slice(1))+'</option>').join('')+'</select>'+btn('useTheme','载入')+btn('saveTheme','另存')+'</div>'+
  '<div class="row">'+btn('default','恢复默认')+(scope?btn('inherit','跟随全局'):'')+btn('apply',scope?'应用到本组':'全局应用','primary grow')+'</div>')
  function preview(){
   const box=q('.preview');box.className='preview '+draft.mode
   const n=vars(box,draft,box.clientWidth)
   box.innerHTML=(all.length?all:library).slice(0,n).map(b=>pic(b,draft)).join('')
   q('#colinfo').textContent='当前窗口每行 '+vars(q('.grid'),draft,q('.grid').clientWidth)+' 本 · 小屏自动限制列数'
   vars(q('.grid'),getStyle(),q('.grid').clientWidth)
  }
  bind(draft,preview);preview()
 }
 function setStyle(s){
  if(scope)state.by[key(scope)]={...s};else state.style={...s}
  persist();draw()
 }
 let auto26=false,tick26=0,carry26=0,elapsed26=0,rest26=0,last26=0,prefetch26=null,return26=false
 const spreads26=()=>paged()&&state.read.dual&&scroll().clientWidth>=600&&scroll().clientWidth>scroll().clientHeight
 function device26(exit=false){
  const r=state.read,on=!exit&&!!current&&!document.hidden
  window.MoyeAndroid?.readingDisplay?.(window.moyeNativeToken,!!(on&&r.immersive),on?r.light:0)
  q('.reader').classList.toggle('immersive26',on&&r.immersive)
 }
 function control26(){
  const el=q('[data-a="auto26"]')
  if(el)el.textContent=auto26?'停止自动':paged()?'定时翻页':'自动滚动'
 }
 function halt26(){if(q('.auto26'))q('.auto26').hidden=true;auto26=false;elapsed26=carry26=0;clock26();control26()}
 function start26(){
  if(auto26){halt26();return}
  if(!current||loading||document.hidden)return
  q('.auto26').hidden=false;auto26=true;elapsed26=carry26=0;last26=Date.now();clock26();control26();q('.rail').hidden=true
  msg(paged()?'每 '+state.read.seconds+' 秒翻页，点按正文暂停':'自动滚动中，点按正文暂停')
 }
 function pulse26(dt){
  if(!current||loading||document.hidden||dlg().open||dt<=0||dt>1500)return
  const r=state.read
  rest26+=dt
  if(r.rest&&rest26>=r.rest*60000){
   rest26=0;halt26();record(current);panel('休息一下','<p>已连续阅读 '+r.rest+' 分钟。可以看看远处，再继续阅读。</p>'+btn('back','返回书架'));return
  }
  if(!auto26||animation)return
  if(paged()){
   elapsed26+=dt
   if(elapsed26>=r.seconds*1000){elapsed26=0;turn(1)}
  }else{
   const el=scroll()
   if(el.scrollTop+el.clientHeight>=el.scrollHeight-1){carry26=0;transition(1);return}
   carry26+=r.speed*dt/1000;const pixels=Math.floor(carry26);carry26-=pixels;el.scrollTop+=pixels
  }
 }
 function clock26(){
  clearInterval(tick26);tick26=0
  if(!current||!auto26&&!state.read.rest)return
  last26=Date.now()
  tick26=setInterval(()=>{const now=Date.now();pulse26(now-last26);last26=now},auto26?50:1000)
 }
 function suspend26(){
  if(!current)return
  halt26();clearInterval(tick26);tick26=0;stopFold();scroll().scrollLeft=pageNo*stride();record(current);device26(true)
 }
 window.moyePause26=()=>{Foot27.pause();suspend26()}
 window.moyeResume26=()=>{Foot27.resume();if(current){device26();clock26()}}
 document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend26();else if(current)window.moyeResume26()})
 function ahead26(){
  prefetch26=null
  if(!current||!real||!state.read.preload||getStyle().lite)return
  const i=current.chapter+1,b=i<current.chapters.length?current:state.read.continuous&&sequence[sequence.indexOf(current)+1]
  if(!b)return
  const index=b===current?i:0
  const item={b,index}
  item.promise=Promise.resolve().then(()=>host.text(b,index)).catch(()=>null);prefetch26=item
 }
 function trail26(){
  if(!current||loading||return26)return
  capture24(current)
  const entry={id:current.id,i:current.chapter,r:current.ratio||0,anchor:current.anchor24,time:Date.now()}
  const old=desk().trail||[],last=old[0]
  if(last&&last.id===entry.id&&last.i===entry.i&&Math.abs(last.r-entry.r)<.0001)return
  desk().trail=[entry,...old].slice(0,40);persist()
 }
 let past26=[]
 function history26(){
  const lookup=new Map(library.map(b=>[b.id,b]))
  past26=(desk().trail||[]).filter(x=>lookup.get(x.id)?.chapters[x.i])
  panel('阅读位置记录','<small>保留最近 40 次章节切换、跳转和退出前的位置。</small>'+ (past26.map((x,i)=>btn('past26',lookup.get(x.id).title+' · '+lookup.get(x.id).chapters[x.i].title+' · '+Math.round(x.r*100)+'%','',i)).join('')||'<p>还没有记录</p>')+btn('clear26','清空位置记录'))
 }
 async function go26(j){
  const x=past26[j],b=library.find(b=>b.id===x.id);if(!b)return
  trail26();dlg().close();if(!sequence?.includes(b))sequence=seq25(b);return26=true
  try{await open(b,x.i,x.r,null,0,null,x.anchor)}finally{return26=false}
 }
 function configure26(){
  const r=state.read
  panel('阅读助手','<p class="hint" id="eta27"></p><div class="row">'+btn('auto26',auto26?'停止自动阅读':paged()?'开始定时翻页':'开始自动滚动','primary')+btn('history26','历史位置')+'</div>'+btn('night26',r.paper==='dark'?'切回日间':'夜间阅读')+btn('reading','自动速度、亮度与排版'));estimate27()
 }
 function mesh26(leaf,c,dir){
  const count=10,width=c.clientWidth/count,h=c.clientHeight
  if(!width||!h||c.querySelectorAll('img').length>3||c.childElementCount>180||c.textContent.length>26000)return false
  const pieces=[]
  leaf.style.overflow='visible';leaf.style.background='transparent';leaf.style.perspective='1400px';leaf.classList.add('mesh26')
  for(let i=0;i<count;i++){
   const x=width*i,node=document.createElement('div'),copy=c.cloneNode(true)
   node.style.cssText='position:absolute;top:0;left:0;overflow:hidden;transform-origin:0 50%;width:'+(width+.55)+'px;height:100%;background:'+q('.reader').style.backgroundColor
   copy.style.cssText+=';position:absolute;top:0;left:'+(-x)+'px;width:'+c.clientWidth+'px;height:'+h+'px;max-width:none;margin:0'
   node.append(copy);leaf.append(node);copy.scrollLeft=c.scrollLeft;pieces.push(node)
  }
  const draw=t=>{
   let x=dir>0?0:width*count,z=0
   for(let k=0;k<count;k++){
    const n=pieces[dir>0?k:count-1-k],angle=Math.PI*(t+.27*Math.sin(Math.PI*t)*(k/count-.35))
    const dx=width*Math.cos(angle),dz=width*Math.sin(angle)
    n.style.transform='translate3d('+(dir>0?x:x-dx)+'px,0,'+(dir>0?z:z+dz)+'px) rotateY('+(-dir*angle)+'rad)'
    n.style.filter='brightness('+(1-.34*Math.abs(Math.sin(angle)))+')'
    x+=dir*dx;z+=dz
   }
   leaf.style.opacity=String(Math.min(1,(1-t)*3))
  }
  let pos=0,id=0,paused=false
  const play=()=>{paused=false;const since=performance.now()-pos;const frame=now=>{
   if(paused||!leaf.isConnected)return
   pos=Math.max(0,Math.min(390,now-since));draw(pos/390)
   if(pos>=390){leaf.remove();if(animation===api)animation=null}else id=requestAnimationFrame(frame)
  };id=requestAnimationFrame(frame)}
  const pause=()=>{paused=true;cancelAnimationFrame(id)}
  const api={play,pause,cancel:pause,effect:{getTiming:()=>({duration:390})},get playState(){return paused?'paused':'running'},set currentTime(ms){pos=ms;draw(ms/390)}}
  animation=api;draw(0);play();return true
 }
 function font(el,r){
  Object.assign(el.style,{fontFamily:r.font==='local'?'MoyeLocal,serif':r.font==='kai'?'KaiTi,STKaiti,serif':r.font,fontSize:r.size+'px',lineHeight:r.line,fontWeight:r.weight,letterSpacing:r.space+'px',paddingInline:r.margin+'px'})
  for(const p of el.querySelectorAll('p')){p.style.lineBreak=r.strict?'strict':'auto';p.style.orphans=p.style.widows=r.strict?'2':'1';p.style.wordBreak='normal';p.style.overflowWrap='anywhere';p.style.textIndent=r.indent+'em';p.style.marginBottom=r.paragraph+'em'}
 }
 function reading(){
  draft={...readDefaults,...state.read}
  panel('阅读偏好',btn('font26','导入 TTF / OTF')+'<small id="font26">'+h(typeof faceName==='string'&&faceName||'字体仅保存在本机，最大 32 MiB')+'</small><div class="sample"><p>月光洒在静静的海面，远方的灯塔亮了起来。</p><p>他翻开下一卷。</p></div>'+fields(draft,[['dual','横屏双页（宽度 ≥ 600）','check'],['immersive','沉浸全屏','check'],['strict','标点避头尾与孤行控制','check'],['preload','预读下一章与下一卷','check'],['light','亮度 % · 0 跟随系统',0,100],['rest','休息提醒 · 分钟，0 关闭',0,90,5],['seconds','自动翻页 · 秒',3,90],['speed','滚动速度 · 像素/秒',5,100],['flow','阅读方式',{pages:'按页阅读',scroll:'上下滚动'}],['motion','翻页效果',{curl:'纸张翻页',slide:'滑动',off:'关闭'}],['illustrated','正文插图','check'],['continuous','自动跨卷','check'],['watch','时钟与电量','check'],['font','字体',{local:'自选字体',serif:'宋体 / 衬线',kai:'楷体（需系统支持）','sans-serif':'黑体 / 无衬线'}],['size','字号',14,36],['weight','字重',300,800,100],['line','行距',1.2,2.6,.1],['space','字距',0,5,.25],['indent','首行缩进',0,4,.5],['paragraph','段间距',0,2,.1],['margin','页边距',8,54,2],['paper','纸张',{cream:'米色',mint:'豆绿',white:'纯白',dark:'夜间'}],['header','显示卷章','check'],['foot','阅读进度','check'],['flip','翻页手势',{both:'点按与横滑',tap:'仅点按',swipe:'仅横滑',none:'仅滚动'}],['left','左区结束 %',10,42],['right','右区开始 %',58,90]])+'<small>九宫格触控 · 正中央保留菜单入口。分页下仅滚动手势会自动切回上下滚动。</small><div class="zones">'+draft.zones.split(',').map((z,j)=>'<select aria-label="触控区域 '+(j+1)+'" '+(j===4?'disabled':'')+'>'+Object.entries({prev:'上一页',next:'下一页',menu:'菜单',toc:'目录',mark:'书签',none:'无动作'}).map(([k,t])=>'<option value="'+k+'" '+(k===z?'selected':'')+'>'+t+'</option>').join('')+'</select>').join('')+'</div>'+btn('readSave','应用排版','primary'))
  bind(draft,()=>font(q('.sample'),draft));font(q('.sample'),draft)
 }
 function album(){
  const a=state.albums[key(scope)],selected=new Set(a?.ids||all.filter(b=>term&&list.includes(b)).map(b=>b.id))
  panel(a?'编辑合订本':'创建合订本','<input type="text" id="albumTitle" maxlength="48" placeholder="合订本名称" value="'+h(a?.name||'')+'"><small>只保存引用，不会移动、删除或复制原书。可在卷序中手动调整。</small><input type="text" placeholder="筛选书名" id="filter">'+library.map((b,i)=>'<label class="choice"><input type="checkbox" value="'+i+'" '+(selected.has(b.id)?'checked':'')+'> '+h(b.title)+'</label>').join('')+'<div class="row">'+(a?btn('splitAlbum','解散合订本'):'')+btn('albumSave','保存','primary grow')+'</div>')
  q('#filter').oninput=e=>qa('.choice').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))
 }
 let ordering
 function sortPanel(){
  panel('调整卷序','<small>仅影响本卷架，不更改原书和原分组。</small>'+ordering.map((b,i)=>'<div class="row"><span class="grow">'+h(b.title)+'</span>'+btn('up','↑','',i)+btn('down','↓','',i)+'</div>').join('')+'<div class="row">'+btn('auto','按卷数排序')+btn('orderSave','保存顺序','primary')+'</div>')
 }
 function info(b){
  editing=b;const p=parsed(b)
  panel('管理书籍','<div class="row"><div style="width:90px"><img width="90" alt="" src="'+h(cover(b,getStyle()).src)+'"></div><div class="grow"><b>'+h(b.title)+'</b><p class="dim">'+h(b.author||'本地书籍')+' · '+b.chapters.length+' 章</p></div></div><div class="row">'+btn('detail25','系列详情','',b.id)+btn('tag25','标签与状态','',b.id)+btn('gallery','插图与封面')+btn('upload','从相册选择')+btn('resetCover','恢复封面')+'</div>'+
  '<label>系列名<input type="text" id="series" maxlength="150" value="'+h(p.series)+'"></label><label>卷数角标<input type="text" id="label" maxlength="22" value="'+h(p.label)+'"></label><label>副标题<input type="text" id="sub" maxlength="160" value="'+h(p.sub)+'"></label>'+
  '<div class="row">'+btn('metadata','保存书名','primary')+btn('boundaries','分卷管理')+btn('resetMeta','恢复识别')+'</div>'+
  '<div class="row">'+btn('manageBook','分组与状态')+btn('bookSeries','系列目录')+btn('native','图文与朗读')+btn('askTrash','移入回收站','danger',b.id)+'</div><small>只修改书架信息，原文件保持不变。插图可能含有剧透。</small>')
 }
 let working=[]
 function boundaries(){
  const b=editing
  panel('分卷管理','<p class="dim">按目录标记卷首。移除分界可合并到上一卷，标成“推测”的卷由章号重启推断。</p>'+
  working.map((c,i)=>'<div class="row"><span class="grow">'+h(c.label)+' · 第 '+(c.i+1)+' 节 '+h(c.source==='推测'?'（推测）':'')+'</span>'+btn('editCut','修改','',i)+btn('minus','移除','',i)+'</div>').join('')+
  '<label>卷首章节序号（共 '+b.chapters.length+' 节）<input id="at" type="number" min="1" max="'+b.chapters.length+'" value="'+((b.chapter||0)+1)+'"></label><p id="sampleAt" class="dim"></p><input id="cutLabel" type="text" placeholder="例如 第3卷" maxlength="28">'+
  btn('plus','添加或替换该卷首')+'<div class="row">'+btn('rescan','重新识别')+btn('cutSave','保存分卷','primary grow')+'</div>')
  q('#at').oninput=()=>q('#sampleAt').textContent=b.chapters[Number(q('#at').value)-1]?.title||'无效位置';q('#at').oninput()
 }

 async function savePhoto(id,jpg){
  if(db)await storeDB('img:'+id,jpg)
  if(jpg)cache.set(id,jpg);else cache.delete(id)
 }
 function decode(blob){
  return new Promise((ok,bad)=>{
   const im=new Image(),url=URL.createObjectURL(blob)
   im.onload=()=>{URL.revokeObjectURL(url);if(im.naturalWidth*im.naturalHeight>44000000)bad(Error('图片像素过高'));else ok(im)}
   im.onerror=()=>{URL.revokeObjectURL(url);bad(Error('图片无法解码'))}
   im.src=url
  })
 }
 function paint(im,canvas,w,ht,z=1,x=.5,y=.5){
  canvas.width=w;canvas.height=ht
  const a=canvas.getContext('2d'),scale=Math.max(w/im.width,ht/im.height)*z
  a.fillStyle='#fff';a.fillRect(0,0,w,ht)
  a.drawImage(im,(w-im.width*scale)*x,(ht-im.height*scale)*y,im.width*scale,im.height*scale)
  return canvas.toDataURL('image/jpeg',.84)
 }
 const thumb=(im,w=360)=>paint(im,document.createElement('canvas'),w,Math.min(1600,Math.max(1,Math.round(w*im.height/im.width))))
 async function original(b){
  let file=b.file||b.original?.data
  if(file instanceof Blob)return file
  if(typeof file==='string'){
   const x=atob(file.slice(file.indexOf(',')+1)),bytes=new Uint8Array(x.length)
   for(let i=0;i<x.length;i++)bytes[i]=x.charCodeAt(i)
   return new Blob([bytes])
  }
  if(file instanceof ArrayBuffer||ArrayBuffer.isView(file))return new Blob([file])
  return null
 }
 async function galleryFor(b,inline=false){
  if(b.gallery)return b.gallery
  if(!/epub/i.test(b.format||b.original?.type||''))return []
  const f=await original(b);if(!f)return []
  const {gallery,chapters}=await A.epub(f,false,inline)
  let links=new Map()
  b.chapters.forEach((c,i)=>{if(c.sourceHref&&!links.has(c.sourceHref))links.set(c.sourceHref.split('#')[0],i)})
  return gallery.map(item=>({...item,chapter:links.get(item.href)??Math.min(b.chapters.length-1,Math.floor(item.chapter*b.chapters.length/Math.max(1,chapters.length)))}))
 }
 async function pick(b,arr){
  let best=-1,src
  for(const item of arr.slice(0,10)){
   if(/logo|button|icon|banner|ornament/i.test(item.path)&&!item.official)continue
   try{
    const im=await decode(await item.blob()),r=im.width/im.height
    if(im.width<160||im.height<210||r>1.7||r<.32)continue
    const score=(item.official?100:0)+(item.chapter===0?2:0)+Math.min(4,im.width*im.height/270000)-Math.abs(.69-r)*5
    if(score>best){src=thumb(im);best=score}
    if(item.official)break
   }catch{}
  }
  return src
 }
 let busyCover=false
 async function autoArt(){
  if(busyCover)return;busyCover=true
  try{
   for(const b of library.slice()){
    if(getStyle().lite||mount.hidden)break
    if(artCache.has(b.id)||!/epub/i.test(b.format))continue
    artCache.set(b.id,true)
    try{
     const revision=artRevision,arr=await galleryFor(b),cs=cuts(b)
     const allowed=()=>revision===artRevision&&library.includes(b)&&!mount.hidden
     async function assign(id,subset){
      if(!allowed()||cache.has(id)||!subset.length)return
      const src=await pick(b,subset)
      if(src&&allowed()&&!cache.has(id)){await savePhoto(id,src);if(!dlg().open&&!current&&q('.grid'))grid(true)}
     }
     await assign(b.id,arr)
     for(let k=0;k<cs.length&&allowed();k++){
      if(cs[k].label==='卷前')continue
      const start=cs[k].i,end=cs[k+1]?.i??b.chapters.length
      if(getStyle().guard!=='free'&&!b.done&&start>(b.chapter||0))continue
      await assign(b.id+'#'+start,arr.filter(a=>a.chapter>=start&&a.chapter<end))
     }




    }catch{}
   }
  }finally{busyCover=false}
 }
 async function gallery(b){
  panel('插图画廊','<p>正在读取本书的插图…</p>')
  images=await galleryFor(b)
  if(!dlg().open||editing!==b)return
  const cs=cuts(b)
  panel('插图画廊','<p class="dim">选择插图可预览、裁剪或设为分卷封面。防剧透开启时仅展示已读部分。</p>'+
   (images.length?'<select id="volumeFilter"><option value="-1">全部插图 · '+images.length+'</option>'+cs.map((c,i)=>'<option value="'+i+'">'+h(c.label)+'</option>').join('')+'</select><div class="gallery"></div>'+btn('morePics','加载更多'):'<p>未找到可读取的插图。可以手选图片，旧版纯文本书也可从原书架重新导入带资源的 EPUB。</p>')+btn('upload','从相册选择'))
  if(images.length){
   if(getStyle().guard!=='free'&&!b.done)images=images.filter(x=>b.lastRead&&x.chapter<=b.chapter);let items,offset
   const refresh=()=>{const k=Number(q('#volumeFilter').value);items=images.map((x,i)=>({x,i})).filter(({x})=>k<0||x.chapter>=cs[k].i&&x.chapter<(cs[k+1]?.i??Infinity));offset=0;q('.gallery').innerHTML='';return more()}
   async function more(){
    const g=q('.gallery'),next=q('[data-a="morePics"]');next.disabled=true
    for(const {x,i} of items.slice(offset,offset+12)){
     if(!g.isConnected)return
     try{const src=thumb(await decode(await x.blob()),170)
      g.insertAdjacentHTML('beforeend','<button data-a="photo" data-v="'+i+'"><img alt="插图" src="'+src+'"><small>'+(x.official?'原封面':'插图 '+(i+1))+'</small></button>')
     }catch{}
    }
    offset+=12;next.disabled=false;next.hidden=offset>=items.length
    if(!g.childElementCount)g.textContent='本页没有可显示的插图'
   }
   q('#volumeFilter').onchange=refresh;q('[data-a="morePics"]').onclick=more;await refresh()
  }
 }
 async function crop(blob,id){
  photo=await decode(blob);chosen=id
  const isBook=editing&&id===editing.id
  const v={zoom:1,x:50,y:50},cs=isBook?cuts(editing):[]
  panel('调整封面','<canvas></canvas>'+fields(v,[['zoom','放大',1,3,.05],['x','水平位置',0,100],['y','垂直位置',0,100]])+
  (cs.length?'<select id="target"><option value="">全书封面</option>'+cs.map(c=>'<option value="#'+c.i+'">'+h(c.label)+'</option>').join('')+'</select>':'')+
  '<div class="row">'+btn('full','看原图')+btn('uncrop','保留原比例')+btn('crop','保存裁剪','primary')+'</div>')
  function update(){paint(photo,q('canvas'),400,600,v.zoom,v.x/100,v.y/100)}
  bind(v,update);update()
 }
 function chooseFile(type,fn,multiple=false){
  const input=document.createElement('input');input.type='file';input.accept=type;input.multiple=multiple
  input.onchange=()=>{if(input.files?.length)Promise.resolve(fn(multiple?[...input.files]:input.files[0])).catch(e=>msg(e.message))}
  input.click()
 }
 async function importLocal(files){
  if(importing)return;importing=true
  let added=0,errors=[]
  try{
   for(const f of files){
    try{
     const ep=/\.epub$/i.test(f.name)
     if(!ep&&!/\.txt$/i.test(f.name))throw Error('仅支持 TXT、EPUB')
     if(!ep&&f.size>25*1024*1024)throw Error('体验页 TXT 限制为 25 MiB')
     const id='local-'+f.name+'-'+f.size+'-'+f.lastModified
     if(library.some(x=>x.id===id))throw Error('本次已导入')
     let data
     if(ep)data=await A.epub(f)
     else{
      const raw=await f.arrayBuffer();let str
      try{str=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{str=new TextDecoder('gb18030').decode(raw)}
      data={chapters:A.txt(str)}
     }
     if(!data.chapters.length)throw Error('没有可读正文')
     const name=f.name.replace(/\.[^.]+$/,'')
     const title=E.parse(name).label?name:data.title||name
     const b={...data,title,id,groupId:E.parse(title).series||'本地导入',format:ep?'EPUB':'TXT',chapter:0,ratio:0,...meta({id}).position}
     b.chapter=Math.min(b.chapter,b.chapters.length-1)
     library.push(b);added++
    }catch(e){errors.push(f.name+' · '+e.message)}
   }
   scope='';term='';draw();autoArt()
   if(errors.length)panel('导入结果','<p>已加入 '+added+' 本</p>'+errors.map(x=>'<p>'+h(x)+'</p>').join(''))
   else msg('已加入 '+added+' 本，原文件保留在本机')
  }finally{importing=false}
 }

 let epoch=0,loading=false,sequence=[],lastWidth=0
 const scroll=()=>q('.chapter')
 function record(b){
  capture24(b)
  const pos={chapter:b.chapter,ratio:b.ratio,done:!!b.done,lastRead:b.lastRead}
  if(real)host.save(b).catch(()=>msg('进度保存失败'))
  else attrs(b,{position:pos})
 }
 function fraction27(){return paged()?pageNo/Math.max(totalPages,1):current?.ratio||0}
 function estimate27(){
  const a=q('#eta27');if(!a||!current)return
  const left=Foot27.eta(current,fraction27())
  a.textContent=left?'预计读完本书还需 '+left:'阅读满一分钟且估读达到 100 字后显示剩余时间'
 }
 function track(){
  clearTimeout(saveTimer)
  if(!current||loading||paged())return
  const el=scroll(),span=el.scrollHeight-el.clientHeight
  current.ratio=span>0?Math.min(1,Math.max(0,el.scrollTop/span)):0
  Foot27.move(current,current.ratio);footer();saveTimer=setTimeout(()=>{if(current&&!loading)record(current)},240)
 }
 function footer(){
  if(!current)return
  const b=current,loc=E.locate(cuts(b),b.chapter,b.chapters.length,b.ratio),p=parsed(b)
  q('#nowVol').textContent=loc.cut?.label||p.label||'正文'
  q('#nowChapter').textContent=b.chapters[b.chapter].title
  q('#nowVol').title=b.title
  q('#nowPro').textContent=(loc.cut?'本卷 '+loc.percent+'% · ':'')+'全书 '+progress(b)+'%'+(sequence.length>1?' · 系列 '+seriesProgress(sequence)+'%':'')
  q('#nowNum').textContent=paged()?(pageNo+1)+' / '+totalPages+' 页':(b.chapter+1)+' / '+b.chapters.length+' 节';updateClock()
 }
 const mediaCache=new Map(),mediaUrls=new Set()
 async function mediaFor(b){
  if(!mediaCache.has(b)){
   mediaCache.clear()
   if(!b)return []
   mediaCache.set(b,galleryFor(b,true).catch(()=>[]))
  }
  return mediaCache.get(b)
 }
 function releaseMedia(){
  for(const url of mediaUrls)URL.revokeObjectURL(url)
  mediaUrls.clear()
 }
 let plates=[],photoIndex=0
 async function insertArt(b,i,ticket){
  releaseMedia();plates=[]
  if(!state.read.illustrated){mediaCache.clear();return}
  if(!(/epub/i.test(b.format)||b.gallery))return
  const rows=await mediaFor(b)
  if(ticket!==epoch)return
  const candidates=rows.filter(it=>it.chapter===i&&it.href)
  const c=scroll(),ps=[...c.querySelectorAll('p')]
  let limit=0
  for(const it of candidates){
   const n=plates.length
   if(ticket!==epoch)return
   try{
    const blob=await it.blob()
    if(ticket!==epoch)return
    if((limit+=blob.size)>32*1024*1024){msg('本节图片过大，剩余插图请用原书图文模式查看');break}
    const img=document.createElement('img'),url=URL.createObjectURL(blob)
    mediaUrls.add(url);img.src=url;img.alt='插图 '+(n+1);img.decoding='async';img.loading='lazy'
    const el=document.createElement('button');el.type='button';el.className='inline24';el.dataset.a='zoom24';el.dataset.v=n
    el.style.cssText='display:block;width:100%;height:'+Math.max(60,Math.floor(c.clientHeight*.66))+'px;break-inside:avoid;background:transparent;padding:0;border:0;margin:5px auto'
    img.style.cssText='width:100%;height:100%;object-fit:contain;display:block'
    el.append(img);plates.push(it)
    let at=it.before?ps.findIndex(p=>p.textContent.trim().endsWith(it.before)):-1
    if(at<0&&it.after){const j=ps.findIndex(p=>p.textContent.trim().startsWith(it.after));if(j>=0)at=j-1}
    c.insertBefore(el,ps[at+1]||c.lastElementChild)
   }catch{}
  }
 }
 function zoom24(n){
  if(!plates.length)return msg('本节没有插图')
  photoIndex=(n+plates.length)%plates.length
  const src=q('.inline24[data-v="'+photoIndex+'"] img')?.src
  if(!src)return msg('图片未加载')
  panel('本节插图 '+(photoIndex+1)+' / '+plates.length,'<div id="lens24" style="overflow:hidden;touch-action:none;height:58vh;background:#181a19;display:grid;place-items:center"><img alt="插图" draggable="false" style="width:100%;height:58vh;object-fit:contain" src="'+h(src)+'"></div><div class="row">'+btn('prevPic','上一张')+btn('scale24','放大 / 复位')+btn('nextPic','下一张')+'</div>')
  const box=q('#lens24'),img=box.firstChild
  let z=1,x=0,y=0,base
  function paint(){
   const clamp=(a,w)=>Math.max(-w,Math.min(w,a))
   x=clamp(x,box.clientWidth*(z-1)/2);y=clamp(y,box.clientHeight*(z-1)/2)
   img.style.transform='translate('+x+'px,'+y+'px) scale('+z+')'
  }
  q('[data-a="scale24"]').onclick=e=>{e.stopPropagation();z=z>1?1:2;paint()}
  const point=ts=>{let a=ts[0],b=ts[1]||a;return [(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1]}
  box.ontouchstart=e=>{base=[...point(e.touches),x,y,z]}
  box.ontouchmove=e=>{if(!base)return;e.preventDefault();const [a,b,d]=point(e.touches);z=Math.max(1,Math.min(5,base[5]*d/base[2]));x=base[3]+a-base[0];y=base[4]+b-base[1];paint()}
  box.ontouchend=e=>{if(e.touches.length)box.ontouchstart(e);else base=null}
 }
 function capture24(b){
  if(!b||b!==current||loading)return
  const c=scroll(),frame=c.getBoundingClientRect()
  if(!frame.width||!document.createRange||animation?.playState==='paused')return
  const nodes=c.querySelectorAll('p'),r=document.createRange()
  function visible(rect){return paged()?rect.right>frame.left+1:rect.bottom>frame.top+1}
  let lo=0,hi=nodes.length
  while(lo<hi){const m=(lo+hi)>>1;if(visible(nodes[m].getBoundingClientRect()))hi=m;else lo=m+1}
  const p=nodes[lo];if(!p||!visible(p.getBoundingClientRect())){delete b.anchor24;return}
  if(paged()&&p.getBoundingClientRect().left>=frame.right||!paged()&&p.getBoundingClientRect().top>=frame.bottom){delete b.anchor24;return}
  const walker=document.createTreeWalker(p,4);let node,offset=0
  while(node=walker.nextNode()){
   if(!node.length)continue
   let a=0,e=node.length
   while(a<e){const m=(a+e)>>1;r.setStart(node,m);r.setEnd(node,m+1);if(visible(r.getBoundingClientRect()))e=m;else a=m+1}
   if(a<node.length){b.anchor24={chapter:b.chapter,row:lo,offset:offset+a,ratio:b.ratio};return}
   offset+=node.length
  }
 }
 function restore24(a){
  if(!a||a.chapter!==current.chapter||a.ratio!==current.ratio||a.ratio===0)return
  const c=scroll(),p=c.querySelectorAll('p')[a.row]
  if(!p||!p.firstChild||p.firstChild.nodeType!==3||a.offset>=p.firstChild.length)return
  const r=document.createRange();r.setStart(p.firstChild,a.offset);r.setEnd(p.firstChild,a.offset+1)
  if(!r.getBoundingClientRect)return
  const rect=r.getBoundingClientRect(),frame=c.getBoundingClientRect()
  if(paged()){pageNo=Math.min(totalPages-1,Math.max(0,Math.floor((rect.left-frame.left+c.scrollLeft)/stride())));c.scrollLeft=pageNo*stride()}
  else c.scrollTop+=rect.top-frame.top-parseFloat(getComputedStyle(c).paddingTop)
  current.ratio=cursorRatio();footer()
 }
 function paper(){
  const r=state.read,reader=q('.reader'),c=scroll()
  reader.style.background=({white:'#fff',mint:'#e0ebdf',cream:'#f6f1e3',dark:'#1f2826'})[r.paper]
  reader.style.color=r.paper==='dark'?'#c6ceca':'#352e24'
  q('.exitFull26').hidden=!r.immersive;device26();control26();reader.querySelector('header').hidden=!r.header||r.immersive
  reader.querySelector('footer').hidden=!r.foot||r.immersive
  c.style.gridRow='2';reader.querySelector('footer').style.gridRow='3'
  c.style.touchAction=paged()?'pan-y pinch-zoom':'auto';c.classList.toggle('paged',paged());font(c,r)
 }
 async function open(b,i=b.chapter||0,ratio=b.ratio||0,hit=null,direction=0,finish=null,anchor26=null){
  if(!b)return
  if(i<0){msg('已经是第一节');return}
  if(i>=b.chapters.length){endBook();return}
  if(current&&!loading){if(current!==b||i!==b.chapter||hit||ratio!==b.ratio)trail26();record(current)}
  Foot27.tick();clearTimeout(saveTimer);const ticket=++epoch;loading=true
  const c=scroll()
  let result
  try{
   const cached=prefetch26;prefetch26=null
   if(cached?.b===b&&cached.index===i)result=await cached.promise
   if(!result)result=real?await host.text(b,i):b.chapters[i]
  }catch(e){if(ticket===epoch){loading=false;halt26();msg('无法读取本章，已保留原进度')}return}
  if(ticket!==epoch)return
  stopFold();if(direction&&current)fold(direction)
  if(finish){finish.done=true;finish.ratio=1;record(finish)}
  selection25='';selectedRow25=-1;current=b;b.chapter=i;b.ratio=ratio;b.lastRead=Date.now()
  q('.page').hidden=true;q('.reader').hidden=false;q('.rail').hidden=true
  c.innerHTML='<h2>'+h(result.title||b.chapters[i].title)+'</h2>'+String(result.text||'').split(/\r?\n/).filter(x=>x.trim()).map(x=>'<p>'+h(x.trim())+'</p>').join('')+'<div class="row between" style="margin:25px 0">'+btn('prev','上一节')+btn('next',i+1===b.chapters.length?'读完此书':'下一节')+'</div>'
  if(read25(b).status==='未读'&&!b.done){record25(b).status='在读';persist()}
  mark25();paper();footer()
  await insertArt(b,i,ticket)
  if(ticket!==epoch)return
  requestAnimationFrame(()=>{if(ticket!==epoch)return;position(ratio);if(hit)findOnPage(hit);else restore24(anchor26||b.anchor24);loading=false;Foot27.begin(b,result.text,fraction27(),parsed(b).series,()=>auto26,()=>loading||dlg().open||mount.hidden);record(b);clock26();ahead26();estimate27()})
 }
 function endBook(){
  halt26()
  const b=current;if(!b)return
  const next=sequence[sequence.indexOf(b)+1]
  panel('读到末尾了','<p>'+h(b.title)+'</p>'+(next?'<p class="dim">下一本 · '+h(next.title)+'</p>'+btn('continue','标为读完并继续下一本','primary'):'')+btn('done','标为读完并返回书架')+btn('back','返回书架'))
 }
 function back(){
  trail26();halt26();device26(true);clearInterval(tick26);tick26=0;rest26=0;prefetch26=null
  Foot27.leave();clearMarks25();mediaCache.clear();releaseMedia();plates=[]
  stopFold();epoch++;clearTimeout(saveTimer);if(current)record(current);current=null;loading=false
  q('.page').hidden=false;q('.reader').hidden=true;scroll().replaceChildren();draw();autoArt()
 }







 let tocPage=0
 function toc(){
  const b=current,cs=cuts(b),pages=Math.ceil(b.chapters.length/80)
  panel('卷章目录','<b>'+h(b.title)+'</b><small>点击卷名展开。长目录每页最多展示 80 节。</small>'+
  '<div class="row">'+btn('tocPrev','上一页')+'<span class="grow">'+(tocPage+1)+' / '+pages+'</span>'+btn('tocNext','下一页')+'</div>'+
  '' +btn('seriesToc','全系列目录')+btn('searchSeries','搜索系列正文')+'<div class="row"><input class="grow" id="jumpInput" type="number" min="1" max="'+b.chapters.length+'" placeholder="章节序号">'+btn('jump','跳转')+'</div><select id="jumpCut"><option value="">跳到卷首</option>'+cs.map(c=>'<option value="'+c.i+'">'+h(c.label+' '+(c.name||''))+'</option>').join('')+'</select><div id="toc"></div>')
  q('#jumpCut').onchange=e=>{if(e.target.value!==''){dlg().close();open(b,+e.target.value,0)}}
  const groups=new Map()
  b.chapters.slice(tocPage*80,tocPage*80+80).forEach((c,k)=>{
   const i=tocPage*80+k,cut=E.locate(cs,i,b.chapters.length).cut,section=cut?.i??-1
   if(!groups.has(section))groups.set(section,{cut,rows:[]})
   groups.get(section).rows.push(btn('to',(i+1)+'　'+c.title,'entry '+(i===b.chapter?'active':''),i))
  })
  q('#toc').innerHTML=Array.from(groups.values()).map(({cut,rows})=>'<details open><summary>'+h(cut?cut.label+' '+(cut.name||'')+(cut.source==='推测'?'（推测）':''):'正文')+'</summary>'+rows.join('')+'</details>').join('')
 }
 function gestures(){
  const c=scroll()
  c.onscroll=track
  let pausedTap26=false
  c.addEventListener('pointerdown',()=>{pausedTap26=auto26;if(auto26){halt26();q('.rail').hidden=false}})
  c.addEventListener('wheel',()=>{if(auto26)halt26()},{passive:true})
  let start,touched=false
  let drag=0
  function cancelDrag(){if(drag){c.scrollLeft=pageNo*stride();stopFold();drag=0}start=null}
  c.addEventListener('touchstart',e=>{
   cancelDrag();touched=false;if(pausedTap26)return
   if(!animation&&!loading&&e.touches.length===1&&!e.target.closest('button'))start=e.touches[0]
  },{passive:true})
  c.addEventListener('touchmove',e=>{
   if(drag&&!animation)return cancelDrag()
   if(!start||!paged()||!['swipe','both'].includes(state.read.flip)||window.getSelection()?.toString())return
   const x=e.touches[0].clientX-start.clientX,y=e.touches[0].clientY-start.clientY
   if(!drag&&Math.abs(y)>12&&Math.abs(y)>Math.abs(x))return cancelDrag()
   if(!drag&&Math.abs(x)>10){
    const dir=x<0?1:-1
    if(pageNo+dir<0||pageNo+dir>=totalPages)return
    fold(dir);if(!animation)return
    drag=dir;animation.pause();c.scrollLeft=(pageNo+dir)*stride()
   }
   if(!drag||!animation)return
   if(e.cancelable)e.preventDefault()
   touched=true
   animation.currentTime=animation.effect.getTiming().duration*Math.max(0,Math.min(.98,-drag*x/stride()))
  },{passive:false})
  c.addEventListener('touchend',e=>{
   if(!start||loading)return cancelDrag()
   const x=e.changedTouches[0].clientX-start.clientX,y=e.changedTouches[0].clientY-start.clientY
   start=null
   if(drag){
    if(!animation||-drag*x<Math.min(90,stride()*.22)||Math.abs(y)>Math.abs(x))return cancelDrag()
    pageNo+=drag;drag=0;animation.play();current.ratio=cursorRatio();Foot27.move(current,fraction27());footer();record(current);return
   }
   if(Math.abs(x)>55&&Math.abs(y)<Math.abs(x)*.52&&['swipe','both'].includes(state.read.flip)){touched=true;turn(x<0?1:-1)}
  },{passive:true})
  c.ontouchcancel=cancelDrag
  c.onclick=e=>{
   if(pausedTap26){pausedTap26=false;return}
   if(auto26){halt26();q('.rail').hidden=false;return}
   if(touched){touched=false;return}
   if(e.target.closest('button')||window.getSelection()?.toString())return
   const frame=c.getBoundingClientRect(),x=(e.clientX-frame.left)/frame.width*100
   if(q('.rail').hidden&&['both','tap'].includes(state.read.flip)){
    const k=Math.min(2,Math.max(0,Math.floor((e.clientY-frame.top)*3/frame.height)))*3+(x<state.read.left?0:x>state.read.right?2:1)
    const z=state.read.zones.split(',')[k]
    if(z==='prev'||z==='next')return turn(z==='prev'?-1:1)
    if(z==='toc')return toc()
    if(z==='mark')return act('bookmark').catch(e=>msg(e.message))
    if(z==='none')return

   }
   q('.rail').hidden=!q('.rail').hidden
  }
  let pinch,hold
  const page=q('.page'),dist=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)
  page.addEventListener('touchstart',e=>{
   if(arranging25)return
   clearTimeout(hold)
   if(e.touches.length===2&&e.target.closest('.grid')&&getStyle().mode!=='list'){pinch=dist(e);e.preventDefault();return}
   let el=e.target.closest('.open')
   if(el&&e.touches.length===1)hold=setTimeout(()=>{if(!dlg().open&&!arranging25)preview25(list[+el.dataset.v])},550)
  },{passive:false})
  page.addEventListener('touchmove',e=>{clearTimeout(hold);if(pinch&&e.touches.length===2){
   e.preventDefault();const d=dist(e);if(Math.abs(d-pinch)>38){
    const n=Number(q('.grid').dataset.cols);setStyle({...getStyle(),cols:Math.max(2,Math.min(7,n+(d>pinch?-1:1)))});pinch=d
   }
  }},{passive:false})
  page.ontouchend=page.ontouchcancel=()=>{clearTimeout(hold);pinch=0}
  page.oncontextmenu=e=>{const o=e.target.closest('.open');if(o){e.preventDefault();clearTimeout(hold);if(!arranging25)preview25(list[+o.dataset.v])}}
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&current)record(current)})
  window.addEventListener('pagehide',()=>{if(current)record(current)})
  window.addEventListener('resize',()=>{if(!current&&!mount.hidden&&q('.grid'))grid()})
 }

 const pendingActions=new Set()
 async function act(a,v,el){
  const k=['undo','purge','recycle','recover','undoAlbum'].includes(a)?'shelf':a
  if(!['saveTags25','saveNote25','merge25','savePart','shelf','undoAlbum','albumSave','bookmark','cutSave','crop','metadata','readSave'].includes(k))return dispatch24(a,v,el)
  if(pendingActions.has(k))return
  pendingActions.add(k)
  try{return await dispatch24(a,v,el)}finally{pendingActions.delete(k)}
 }
 async function dispatch24(a,v,el){
  if(arranging25&&a!=='drag25'&&!dlg().open)return msg('请先完成排序')
  if(auto26&&a!=='auto26'&&a!=='assistant26')halt26()
  const b=list[Number(v)],j=Number(v),val=id=>q('#'+id).value.trim()
  switch(a){
   case 'stop26':halt26();q('.rail').hidden=false;break
   case 'exitFull26':state.read.immersive=false;persist();paper();break
   case 'assistant26':configure26();break
   case 'auto26':dlg().close();start26();break
   case 'history26':history26();break
   case 'past26':await go26(j);break
   case 'clear26':desk().trail=[];persist();history26();break
   case 'night26':state.read.paper=state.read.paper==='dark'?'cream':'dark';persist();dlg().close();paper();break
   case 'font26':chooseFile('.ttf,.otf,.woff,.woff2',async file=>{
    if(!/\.(ttf|otf|woff2?)$/i.test(file.name))throw Error('请选择字体文件')
    await loadFace(file,true)
    if(q('#font26')&&dlg().open){q('#font26').textContent=file.name;draft.font='local';q('[data-k="font"]').value='local';font(q('.sample'),draft)}
   });break
   case 'hub25':hub25();break
   case 'detail25':detail25(library.find(b=>b.id===v));break
   case 'keep25':desk().series[key(parsed(current25).series)]={intro:val('intro25'),cover:val('cover25'),missing:val('missing25')};persist();hub25();break
   case 'merge25':{
    const name=parsed(current25).series,id=Object.values(state.albums).find(a=>a.name===name)?.id||'a'+Date.now()
    albumSnapshot();state.albums[key(id)]={id,name,ids:[...new Set([...(state.albums[key(id)]?.ids||[]),...group25.map(x=>x.id)])]}
    persist();dlg().close();enter(id);break
   }
   case 'tag25':tags25(library.find(x=>x.id===v));break
   case 'saveTags25':{
    const status=val('state25'),x=current25,tagText=val('tags25')
    await host.save({...x,done:status==='读完'})
    x.done=status==='读完';Object.assign(record25(x),{status,tags:[...new Set(tagText.split(/[,，、]/).map(t=>t.trim()).filter(Boolean))]})
    persist();dlg().close();draw();break
   }
   case 'filter25':filters25();break
   case 'apply25':for(const k of ['author','format','tag','status'])filter25[k]=val(k);results25();break
   case 'read25':case 'recent25':{const book=(a==='recent25'?recent25:group25)[j];dlg().close();sequence=seq25(book);await open(book);break}
   case 'layout25':layout25();break
   case 'up25':case 'down25':case 'keepLayout25':{
    const s=desk();s.blur=+val('blur25')
    if(a!=='keepLayout25'){const k=j+(a==='up25'?-1:1);if(s.blocks[k])[s.blocks[k],s.blocks[j]]=[s.blocks[j],s.blocks[k]];layout25()}else dlg().close()
    persist();draw();break
   }
   case 'drag25':sort25();break
   case 'quote25':quote25();break
   case 'saveNote25':{
    const quote=val('quote25');if(!quote)return msg('请选择原文')
    record25(current).notes.push({...pending25,quote,memo:val('memo25'),color:q('#color25').selectedIndex,time:Date.now()})
    persist();dlg().close();mark25();msg('已保存到摘录');break
   }
   case 'notes25':notes25();break
   case 'delete25':{const {b,n}=rows25[j];record25(b).notes=read25(b).notes.filter(x=>x!==n);persist();notes25();break}
   case 'jump25':{const {b,n}=rows25[j];dlg().close();sequence=seq25(b);await open(b,Math.min(b.chapters.length-1,n.chapter),n.ratio);break}
   case 'card25':await card25(rows25[j]);break
   case 'txt25':case 'md25':await exportLocal('墨页摘录.'+(a==='md25'?'md':'txt'),rows25.map(({b,n})=>(a==='md25'?'## ':'')+b.title+' · '+(b.chapters[n.chapter]?.title||'')+'\n\n'+(a==='md25'?'> ':'')+n.quote+'\n\n'+n.memo).join('\n\n'));break
   case 'atlas25':atlas25(library);break
   case 'seriesArt25':atlas25(group25);break
   case 'photos25':await photos25(books25[j]);break
   case 'view25':await view25(j);break
   case 'pair25':await view25(at25,!!v);break
   case 'last25':case 'next25':await view25((at25+pics25.length+(a==='last25'?-1:1))%pics25.length);break
   case 'left25':case 'right25':page25=Math.max(0,Math.min(Math.ceil(pics25.length/12)-1,page25+(a==='left25'?-1:1)));await renderPics25();break
   case 'return25':await renderPics25();break
   case 'star25':{const id=pics25[at25].path,r=record25(plate25);r.stars=r.stars.includes(id)?r.stars.filter(x=>x!==id):r.stars.concat(id);persist();await view25(at25);break}
   case 'origin25':{const b=plate25,i=pics25[at25].chapter;dlg().close();sequence=seq25(b);await open(b,i,0);break}
   case 'image25':{const row=pics25[at25];await exportLocal('墨页插图-'+(at25+1)+'.'+row.path.split('.').pop().toLowerCase().replace('jpeg','jpg'),await row.blob());break}
   case 'tools':tools23();break
   case 'more24':limit24+=80;grid(true);break
   case 'batch24':batch24();break
   case 'savePart':await part24(j);break
   case 'audit24':audit24();break
   case 'issue24':dlg().close();info(library[j]);break
   case 'import':case 'settingsApp':case 'marks':case 'stats':case 'new':case 'smart':case 'folders':case 'add':case 'rename':case 'dissolve':case 'about':case 'manage':
    if(dlg().open)dlg().close()
    if(a==='folders'&&host.groups().length<2)return msg('至少需要两个分组')
    if(a==='manage'&&sorting==='volume')return msg('请切换到手动排序后再整理')
    host.action(a==='settingsApp'?'settings':a);break
   case 'manageBook':dlg().close();host.manage(editing.id);break
   case 'askTrash':panel('移入回收站？','<p>'+h(library.find(x=>x.id===v)?.title)+'</p><small>保留正文和阅读进度，可从管理菜单恢复。</small>'+btn('recycle','确认移入','primary',v));break
   case 'recycle':await host.recycle(v);dlg().close();msg('已移入回收站');break
   case 'trash':trash();break
   case 'recover':{const r=host.hiddenBooks()[j];if(r){await host.recycle(r.id,true);trash()}break}
   case 'erase':{const r=host.hiddenBooks()[j];if(r)panel('彻底删除？','<b>'+h(r.title)+'</b>此操作不可撤销。手机里的原文件不受影响。'+btn('purge','彻底删除本地副本','danger',r.id));break}
   case 'purge':{
    await host.purge(v);artRevision++;artCache.delete(v);delete state.meta[key(v)];delete desk().books[key(v)]
    albumUndo=[];for(const x of Object.values(state.albums))x.ids=x.ids.filter(id=>id!==v)
    for(const id of Object.keys(state.order))state.order[id]=state.order[id].filter(x=>x!==v)
    persist()
    for(const id of [...cache.keys()])if(id===v||id.startsWith(v+'#'))await savePhoto(id,null)
    draw();trash();break
   }
   case 'undo':await host.undo();dlg().close();msg('已撤销上次整理');break
   case 'undoAlbum':if(!albumUndo.length)return msg('没有可撤销的合订操作');Object.assign(state,albumUndo.pop());persist();dlg().close();draw();break
   case 'dups':await duplicates();break
   case 'series':sequence=all.slice();unifiedToc();break
   case 'seriesToc':unifiedToc();break
   case 'bookSeries':sequence=targetSeries(editing);unifiedToc();break
   case 'seqPrev':unifiedToc(sequencePage-1);break
   case 'seqNext':unifiedToc(sequencePage+1);break
   case 'seqJump':{const [id,k]=v.split('/').map(Number);dlg().close();await open(sequence[id],k,0);break}
   case 'fullSearch':searchPanel(scope?all:library);break
   case 'searchSeries':searchPanel(sequence);break
   case 'searchRun':await searchRun();break
   case 'result':{const hit=findings[j];if(!hit)return;scanId++;dlg().close();sequence=targetSeries(hit.b);await open(hit.b,hit.i,0,hit);break}
   case 'bookmark':await host.bookmark(current);msg('已保存书签');break
   case 'classic':{const selected=current;back();host.native(selected);break}
   case 'manualSort':sorting='manual';host.sync(scope.slice(1),'','all','manual');term='';draw();break
   case 'cancel':dlg().close();break
   case 'scope':enter(v);break


   case 'mode':setStyle({...getStyle(),mode:v,cols:0});break
   case 'zoom24':zoom24(+v);break
   case 'prevPic':zoom24(photoIndex-1);break
   case 'nextPic':zoom24(photoIndex+1);break
   case 'info':info(b);break
   case 'album':album();break
   case 'albumSave':{
    const name=val('albumTitle'),ids=qa('.choice input:checked').map(i=>library[+i.value].id)
    if(!name||!ids.length){msg('请输入名称并选择书籍');break}
    albumSnapshot();scope=scope.startsWith('a')?scope:'a'+Date.now()
    state.albums[key(scope)]={id:scope,name,ids};term='';status23='all';host.sync('','','all','manual');persist();dlg().close();draw();break
   }
   case 'splitAlbum':panel('确认解散合订本？','仅移除合订关系，原书与进度不变。'+btn('confirmDissolve','确认解散'));break
   case 'confirmDissolve':albumSnapshot();delete state.albums[key(scope)];delete state.order[key(scope)];delete state.by[key(scope)];scope='';persist();dlg().close();draw();break
   case 'sort':if(term||status23!=='all')return msg('请先清除搜索并选择全部');ordering=scope.startsWith('a')?all.slice():list.slice();sortPanel();break
   case 'up':case 'down':{
    let n=j+(a==='up'?-1:1)
    if(n>=0&&n<ordering.length){const t=dlg().scrollTop;[ordering[j],ordering[n]]=[ordering[n],ordering[j]];sortPanel();dlg().scrollTop=t}
    break
   }
   case 'auto':if(scope.startsWith('g')){await host.order(all.slice().sort(volumeCompare).map(b=>b.id))}else albumSnapshot();delete state.order[key(scope)];persist();dlg().close();draw();break
   case 'orderSave':if(scope.startsWith('g')){await host.order(ordering.map(b=>b.id));delete state.order[key(scope)]}else{albumSnapshot();state.order[key(scope)]=ordering.map(b=>b.id)};persist();dlg().close();draw();break
   case 'settings':settings();break
   case 'apply':setStyle(draft);dlg().close();autoArt();break
   case 'inherit':delete state.by[key(scope)];persist();dlg().close();draw();break
   case 'default':settings(defaults);break
   case 'saveTheme':panel('保存当前方案','<input id="themeName" type="text" maxlength="28" placeholder="方案名称">'+btn('saveName','保存','primary'));break
   case 'saveName':if(val('themeName')){state.themes[key(val('themeName'))]={...draft};persist();settings(draft)}break
   case 'useTheme':if(state.themes[val('theme')])settings(state.themes[val('theme')]);break
   case 'metadata':attrs(editing,{series:val('series'),label:val('label'),sub:val('sub')});dlg().close();draw();break
   case 'resetMeta':attrs(editing,{series:null,label:null,sub:null});info(editing);draw();break
   case 'boundaries':working=cuts(editing).map(x=>({...x}));boundaries();break
   case 'editCut':q('#at').value=working[j].i+1;q('#at').oninput();q('#cutLabel').value=working[j].label;q('#cutLabel').focus();q('#cutLabel').dataset.was=String(working[j].i);break
   case 'minus':working.splice(j,1);boundaries();break
   case 'rescan':working=E.scan(editing.chapters);boundaries();break
   case 'plus':{
    const i=Number(val('at'))-1,label=val('cutLabel')
    if(!Number.isInteger(i)||!editing.chapters[i]||!label){msg('请检查卷首节号和名称');break}
    const old=q('#cutLabel').dataset.was
    working=working.filter(c=>c.i!==i&&String(c.i)!==old);working.push({i,label,source:'手动'});working.sort((x,y)=>x.i-y.i);boundaries();break
   }
   case 'cutSave':attrs(editing,{cuts:working});dlg().close();draw();break
   case 'native':dlg().close();mount.hidden=true;document.body.style.overflow=before;host.native(editing);break
   case 'gallery':await gallery(editing);break
   case 'upload':chooseFile('image/*',file=>crop(file,editing.id));break
   case 'photo':await crop(await images[j].blob(),editing.id);break
   case 'full':{
    const im=photo;const pop=document.createElement('dialog');pop.style.cssText='width:96vw;max-width:1100px';im.style.cssText='display:block;width:100%;height:auto'
    pop.append(im);root.append(pop);pop.onclick=()=>pop.close();pop.onclose=()=>pop.remove();pop.showModal();break
   }
   case 'crop':case 'uncrop':{
    const id=chosen+(q('#target')?.value||'')
    await savePhoto(id,a==='crop'?q('canvas').toDataURL('image/jpeg',.88):thumb(photo,420));if(editing&&chosen===editing.id)attrs(editing,{manual:id===chosen})
    dlg().close();draw();msg('封面已保存');break
   }
   case 'resetCover':{
    const id=editing.id
    for(const k of [...cache.keys()])if(k===id||k.startsWith(id+'#'))await savePhoto(k,null)
    artRevision++;attrs(editing,{manual:false});artCache.delete(id);dlg().close();draw();autoArt();break
   }
   case 'folderPic':chooseFile('image/*',file=>crop(file,'folder:'+scope));break
   case 'folderClear':await savePhoto('folder:'+scope,null);dlg().close();draw();break
   case 'wall':chooseFile('image/*',async file=>{const im=await decode(file);await savePhoto('wall',paint(im,document.createElement('canvas'),900,1350));settings({...draft,bg:'photo'})});break
   case 'reading':reading();break
   case 'readSave':{
    capture24(current);const toggle=state.read.illustrated!==draft.illustrated
    const r=current?.ratio||0
    draft.zones=qa('.zones select').map(x=>x.value).join(',');if(draft.flip==='none')draft.flow='scroll'
    state.read={...draft};persist();dlg().close();if(current){rest26=0;clock26();stopFold();paper();position(r);restore24(current.anchor24);Foot27.align(current,fraction27());if(toggle)await open(current,current.chapter,current.ratio);else record(current);ahead26()}break

   }
   case 'resume':case 'open':{
    const book=a==='resume'?library.slice().sort((a,b)=>(b.lastRead||0)-(a.lastRead||0))[0]:b
    if(!book){msg('书架为空');break}
    sequence=targetSeries(book)
    await open(book);break
   }
   case 'back':if(dlg().open)dlg().close();back();break
   case 'prev':case 'next':if(!loading)await transition(a==='next'?1:-1);break
   case 'toc':tocPage=Math.floor(current.chapter/80);toc();break
   case 'tocPrev':if(tocPage>0){tocPage--;toc()}break
   case 'tocNext':if((tocPage+1)*80<current.chapters.length){tocPage++;toc()}break
   case 'to':case 'jump':{
    let i=a==='to'?j:+val('jumpInput')-1
    if(!Number.isInteger(i)||!current.chapters[i]){msg('无效章节');break}
    dlg().close();await open(current,i,0);break
   }
   case 'continue':case 'done':{
    const next=sequence[sequence.indexOf(current)+1]
    current.done=true;current.ratio=1;dlg().close()
    if(a==='continue'&&next)await open(next);else back()
    break
   }
  }
 }
 const before=document.body.style.overflow
 root.innerHTML='<style>' +STYLE+".tools{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}.footnav{position:fixed;inset:auto 0 0;justify-content:space-evenly;background:#fbfaf5f7;border-top:1px solid #dddcd4;padding:11px 8px calc(11px + env(safe-area-inset-bottom));z-index:5}.row.recent{width:100%;text-align:left;background:#205344;color:#fffbeb;padding:16px;margin:0 0 12px}.suggestion{width:100%;text-align:left;margin-bottom:10px;color:#775326;background:#f7ebcf}.hit{text-align:left}.hit mark{background:#f4dd86}.danger{color:#a43a2a}.hero{margin:16px 0}.hero h1{overflow-wrap:anywhere}.reader{grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden}.reader header{grid-row:1}.reader .chapter{min-height:0;width:100%;height:100%;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box}.reader .paged{column-fill:auto;overflow:hidden;touch-action:none;orphans:1;widows:1;scroll-behavior:auto}.chapter.paged h2{break-after:avoid}.paged>.between{display:none}.reader .leaf{position:absolute;pointer-events:none;z-index:2;overflow:hidden;backface-visibility:hidden}.leaf:after{content:\"\";position:absolute;inset:0;background:linear-gradient(90deg,#14090022,transparent 9%,transparent 64%,#fff6 89%,#30180733)}.reader .rail{z-index:4}.reader footer{flex-wrap:wrap;row-gap:0}.reader #nowVol{max-width:37%;overflow-wrap:anywhere}.reader #nowPro{font-size:12px}.reader .chapter mark{background:#ffe595;color:#161910}.zones{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.zones select{width:100%;padding:8px 3px}.page .wrap{padding-top:calc(12px + env(safe-area-inset-top))}.wood .book:after{content:\"\";position:absolute;bottom:-10px;left:calc(var(--gap)*-.5);right:calc(var(--gap)*-.5);height:8px;background:linear-gradient(#eac49b,#bf8f63 50%,#9f724a);box-shadow:0 6px 7px #43230635}.wood .pic{border-left:3px solid #31190938}.wood .pic:before{display:none}.reader .chapter h2{overflow-wrap:anywhere}.tools button{min-height:46px} .page .grid{padding-bottom:12px} .reader .chapter .between{break-inside:avoid} #found{overflow-wrap:anywhere} .notice23{display:block;padding:6px 0;font-size:12px;color:#63786f}"+'</style><main class="page"><div class="wrap"></div></main><section class="reader" hidden><header>'+btn('back','返回')+'<b id="nowVol"></b><span id="nowChapter" class="grow ellipsis"></span>'+btn('toc','目录')+'</header><article class="chapter"></article><footer><span id="nowPro"></span><span id="nowNum"></span><span id="watch"></span>'+btn('reading','排版')+'</footer><div class="row rail" hidden>'+btn('back','书架')+btn('assistant26','阅读助手')+btn('exitFull26','退出沉浸','exitFull26')+btn('history26','历史')+btn('quote25','摘录')+btn('bookmark','书签')+btn('classic','朗读/图文')+btn('prev','上一节')+btn('toc','目录')+btn('reading','排版')+btn('next','下一节')+'</div></section><dialog></dialog>'
 root.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]')
  if(!el||el.disabled||dlg().open&&!dlg().contains(el))return
  act(el.dataset.a,el.dataset.v,el).catch(err=>msg(err.message||'操作失败'))
 })
 root.addEventListener('keydown',e=>e.stopPropagation())
 gestures()

 const copy=v=>JSON.parse(JSON.stringify(v))
 let albumUndo=[],busy=false,scanId=0,artRevision=0
 function check(obj){if(!obj)throw Error('卷架备份格式错误')}
 async function init23(main){
  db=main
  const getAll=database=>new Promise((ok,bad)=>{
   const table=database===db?'appearance':'data'
   if(!database.objectStoreNames.contains(table))return ok([])
   const tx=database.transaction(table),r=tx.objectStore(table).openCursor(),out=[]
   r.onsuccess=()=>{const c=r.result;if(c){out.push([c.key,c.value]);c.continue()}}
   tx.oncomplete=()=>ok(out);tx.onabort=()=>bad(tx.error)
  })
  try{
   let entries=await getAll(db)
   if(!entries.some(([k])=>k==='migration23')){
    const legacy=await new Promise((ok,bad)=>{
     const r=indexedDB.open('moye-appearance-22',1)
     r.onupgradeneeded=()=>r.result.createObjectStore('data')
     r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)
    })
    let old;try{old=await getAll(legacy)}finally{legacy.close()}
    const combined=new Map([...old,...entries]);entries=[...combined]
    await new Promise((ok,bad)=>{
     const tx=db.transaction('appearance','readwrite'),s=tx.objectStore('appearance')
     tx.oncomplete=ok;tx.onabort=()=>bad(tx.error)
     for(const [k,v] of entries)s.put(v,k)
     s.put(true,'migration23')
    })
   }
   for(const [k,v] of entries){
    if(k==='state')state={...fresh(),...v,read:{...readDefaults,...v.read},style:{...defaults,...v.style}}
    if(k.startsWith('img:'))cache.set(k.slice(4),v)
   }
   ready=true
  }catch(e){console.error('卷架迁移未完成',e);toast('卷架迁移未完成，保留原书架。请检查可用空间后重启。')}
 }
 function export23(full){
  if(!ready)throw Error('请先完成卷架迁移')
  return {version:1,state:copy(state),...(full?{images:Array.from(cache)}:{})}
 }
 function prepare23(data,groups,items){
  const payload=data.appearance
  if(payload===undefined)return
  check(ready&&payload?.version===1&&payload.state&&typeof payload.state==='object')
  const raw=payload.state,next=copy(state),imgs=[],ids=new Set(items.map(b=>b.id)),groupMap=new Map()
  for(const g of data.groups||[]){
   const mapped=groups.find(x=>groupNameKey(x.name)===groupNameKey(g.name))
   if(mapped)groupMap.set('g'+g.id,'g'+mapped.id)
  }
  const spec=(o,base)=>{
   const dest={...base}
   for(const k of Object.keys(base)){
    if(o?.[k]===undefined)continue
    const val=o[k];check(typeof val===typeof base[k])
    if(k==='zones')check(typeof val==='string'&&val.split(',').length===9&&val.split(',').every(x=>['prev','next','menu','toc','mark','none'].includes(x)))
    else if(typeof val==='string')check(/^[A-Za-z0-9#/_-]{1,32}$/.test(val))
    if(typeof val==='number'){
     const [lo,hi]=(base===readDefaults?{light:[0,100],rest:[0,90],seconds:[3,90],speed:[5,100],size:[14,36],line:[1.2,2.6],weight:[300,800],margin:[8,54],indent:[0,4],paragraph:[0,2],space:[0,5],left:[10,42],right:[58,90]}:{size:[10,20],opacity:[40,100],gap:[4,28],radius:[0,24],cols:[0,7],lines:[0,9],shadow:[0,3]})[k]||[0,100]
     check(Number.isFinite(val)&&val>=lo&&val<=hi)
    }
    dest[k]=val
   }
   return dest
  }
  next.style=spec(raw.style,defaults);next.read=spec(raw.read,readDefaults)
  check(['pages','scroll'].includes(next.read.flow)&&['curl','slide','off'].includes(next.read.motion)&&['local','serif','sans-serif','kai'].includes(next.read.font))
  check(Object.hasOwn(modes,next.style.mode)&&next.read.size>=12&&next.read.line>=1)
  const arr=x=>{check(Array.isArray(x)&&x.every(id=>typeof id==='string'));return [...new Set(x)]}
  for(const [k,a] of Object.entries(raw.albums||{})){
   check(/^ka\d+$/.test(k)&&a.id===k.slice(1)&&typeof a.name==='string')
   next.albums[k]={id:a.id,name:a.name.slice(0,80),ids:arr(a.ids)}
  }
  for(const b of items){
   const k=key(b.id),m=raw.meta?.[k];delete next.meta[k]
   if(!m)continue
   const row={manual:m.manual===true}
   for(const f of ['label','sub','series'])if(m[f]!=null){check(typeof m[f]==='string');row[f]=m[f].slice(0,200)}
   if(m.cuts){
    check(Array.isArray(m.cuts))
    let last=-1
    row.cuts=m.cuts.map(c=>{
     check(Number.isInteger(c.i)&&c.i>last&&typeof c.label==='string')
     last=c.i;return {i:c.i,label:c.label.slice(0,60),name:String(c.name||'').slice(0,200),source:String(c.source||'')}
    }).filter(c=>c.i<b.chapters.length)
   }
   next.meta[k]=row
  }
  for(const field of ['order','by','themes'])for(const [k,o] of Object.entries(raw[field]||{})){
   check(k.startsWith('k')&&k.length<250)
   const dest=field==='themes'?k:key(groupMap.get(k.slice(1))||k.slice(1))
   next[field][dest]=field==='order'?arr(o):spec(o,defaults)
  }
  if(raw.desk){
   const o=raw.desk
   check(Array.isArray(o.blocks)&&o.blocks.length===3&&new Set(o.blocks).size===3&&o.blocks.every(x=>['最近','建议','分组'].includes(x)))
   check(Number.isFinite(o.blur)&&o.blur>=0&&o.blur<=20)
   const merged=copy(desk())
   Object.assign(merged,{blocks:o.blocks,blur:o.blur,guard:o.guard!==false,folders:arr(o.folders).map(x=>groupMap.get(x)||x)})
   for(const [k,a] of Object.entries(o.series)){
    check(k.startsWith('k')&&['intro','cover','missing'].every(x=>typeof a[x]==='string'))
    merged.series[k]=a
   }
   for(const id of ids){
    const k=key(id),a=o.books[k];if(!a){delete merged.books[k];continue}
    check(Array.isArray(a.notes)&&a.notes.every(n=>typeof n.quote==='string'&&typeof n.memo==='string'&&Number.isInteger(n.chapter)&&n.chapter>=0&&Number.isInteger(n.row)&&n.row>=0&&Number.isFinite(n.ratio)&&n.ratio>=0&&n.ratio<=1&&Number.isInteger(n.color)&&n.color>=0&&n.color<4))
    check(!a.status||['在读','未读','搁置','弃读','读完'].includes(a.status))
    merged.books[k]={tags:arr(a.tags),stars:arr(a.stars),notes:a.notes,status:a.status}
   }
   next.desk=merged
  }
  if(raw.desk?.trail!==undefined){
   const trail=raw.desk.trail;check(Array.isArray(trail)&&trail.length<=40)
   next.desk.trail=trail.filter(x=>x&&typeof x.id==='string'&&Number.isSafeInteger(x.i)&&x.i>=0&&Number.isFinite(x.r)&&x.r>=0&&x.r<=1).map(x=>({id:x.id,i:x.i,r:x.r,time:Number(x.time)||0,anchor:validAnchor24({anchor24:x.anchor,chapter:x.i,ratio:x.r})}))
  }
  const replace=new Set()
  if(payload.images!==undefined){
   check(Array.isArray(payload.images))
   for(const pair of payload.images){
    check(Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string')
    const [n,url]=pair;check(n.length<=256&&typeof url==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(url))
    const dest=n.startsWith('folder:')?'folder:'+(groupMap.get(n.slice(7))||n.slice(7)):n
    imgs.push([dest,url])
   }
   for(const n of cache.keys())if(n==='wall'||ids.has(n)||ids.has(n.replace(/#\d+$/,'')))replace.add(n)
  }
  return {write(tx){
   const t=tx.objectStore('appearance');t.put(next,'state')
   for(const n of replace)t.delete('img:'+n)
   for(const [n,url] of imgs)t.put(url,'img:'+n)
  },commit(){
   state=next;artRevision++;artCache.clear();albumUndo=[]
   for(const n of replace)cache.delete(n)
   for(const [n,url] of imgs)cache.set(n,url)
  }}
 }
 function refresh23(){
  if(!ready||host.isReading()||current)return
  if(!host.inShelf()){mount.hidden=true;return}
  const id=host.folder()
  if(!scope.startsWith('a')||id)scope=id?'g'+id:''
  if(!scope.startsWith('a'))term=host.filtered().query
  mount.hidden=false;document.body.style.overflow='hidden';draw();autoArt()
 }
 function back23(){
  if(mount.hidden||document.getElementById('dialog')?.open)return false
  if(auto26&&!dlg().open){halt26();q('.rail').hidden=false;return true}
  if(arranging25&&!dlg().open){arranging25=false;draw();return true}
  if(loading){epoch++;loading=false}
  const zoom=qa('dialog[open]').find(x=>x!==dlg())
  if(zoom)zoom.close()
  else if(dlg().open){scanId++;dlg().close()}
  else if(current)back()
  else if(term){term='';host.sync(host.folder(),'',status23,sorting);draw()}
  else if(scope){enter('')}
  else return false
  return true
 }
 mount.hidden=true
 window.shelf23={series27:b=>parsed(b).series,ready24:()=>ready,compare:volumeCompare,init:init23,refresh:refresh23,backup:export23,prepare:prepare23,tags:b=>{const p=parsed(b);return [p.series,p.label,p.sub,...read25(b).tags].join(' ')},
  reading:()=>!!current&&!dlg().open&&!mount.hidden,visibility:view=>{if(view!=='shelf'){mount.hidden=true;document.body.style.overflow=before}}}
 enable25()
 const style25=document.createElement('style')
 style25.textContent=".tile25{display:flex;gap:14px;align-items:center;text-align:left;overflow-wrap:anywhere}.tile25 img{width:48px;height:68px;object-fit:cover;border-radius:5px}.tile25 small{display:block;opacity:.7}.photos25{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.photos25 img{width:100%;height:145px;object-fit:contain}.photos25 button{min-width:0}.recent25{display:flex;overflow:auto;gap:10px;padding:8px 0}.recent25 button{flex:none;max-width:78vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:4px solid #af8c50}.page{isolation:isolate}.page:before{content:'';position:fixed;inset:-25px;z-index:-1;pointer-events:none;background:var(--wall25,none) center/cover;filter:blur(var(--blur25,0px))}.arrange25 .book,.arrange25 .folder{touch-action:none;outline:2px dashed #b28f51;position:relative}.arrange25 .book *,.arrange25 .folder *{pointer-events:none}.arrange25 .book{cursor:move}.wood .pic{transform:perspective(600px) rotateY(7deg);box-shadow:-5px 3px 2px #53433188}.compact .pic{box-shadow:none!important}.reader .chapter p{user-select:text;-webkit-user-select:text}.reader .rail{flex-wrap:wrap}textarea{width:100%;min-height:95px;border-radius:10px;padding:10px;font:inherit;background:#fffdf8;color:#233f36}#pair25 img{max-width:none}button[hidden]{display:none!important}@media(orientation:landscape){dialog:has(#pair25){width:94vw;max-width:1100px}#pair25{height:65vh!important}}"
 style25.textContent+='::highlight(moye0){background:#ffe39a;color:#24362b}::highlight(moye1){background:#bce7d0;color:#24362b}::highlight(moye2){background:#c6dbff;color:#24362b}::highlight(moye3){background:#ffc9d4;color:#24362b}.wrap>.row:first-child,.wrap>.row:first-child>.row{flex-wrap:wrap}.tile25{width:100%}.tile25 span{min-width:0}.tile25 img{flex:none}.page.arrange25 .folder,.page.arrange25 .book{user-select:none;-webkit-user-select:none}.page.arrange25 .book{pointer-events:auto}.reader .rail{max-width:98vw}.inline24 img{max-height:100%}'
 style25.textContent+='.chapter.dual26{column-rule:1px solid #8a847c44;column-fill:auto}.chapter.odd26:after{content:"";display:block;break-before:column;height:1px}.leaf.mesh26:after{display:none}.leaf.mesh26{pointer-events:none!important}.reader.immersive26{grid-template-rows:0 minmax(0,1fr) 0!important}.reader.immersive26 .rail{bottom:18px!important}.reader .chapter.paged{column-fill:auto}.reader .chapter p{line-break:strict}.reader .rail{justify-content:center;max-height:50vh;overflow:auto}'
 style25.textContent+='.auto26{position:absolute;right:12px;bottom:calc(45px + env(safe-area-inset-bottom));z-index:5;opacity:.78;border-radius:22px}.reader .mesh26>div{backface-visibility:hidden}.reader .mesh26 .chapter{pointer-events:none}.reader .chapter.dual26{max-width:1300px}.reader .chapter.paged{min-width:0}.reader.immersive26 .chapter{padding-block:16px}.reader .rail{z-index:6}'
 root.append(style25)
 q('.reader').insertAdjacentHTML('beforeend',btn('stop26','Ⅱ 暂停','auto26'))
 q('.auto26').hidden=true
 window.moyeVolumeBack=back23
 window.addEventListener('keydown',e=>{
  if(mount.hidden||document.getElementById('dialog')?.open)return
  if(e.key==='Escape'&&back23()){e.preventDefault();e.stopImmediatePropagation()}
  if(current&&!dlg().open&&['ArrowRight','ArrowLeft','PageDown','PageUp'].includes(e.key)){e.preventDefault();turn(['ArrowRight','PageDown'].includes(e.key)?1:-1)}
 },true)
 dlg().addEventListener('close',()=>{if(current)Foot27.reset();if(!dlg().open){clear25();pics25=[];chunks24=[];rows25=[];group25=[];books25=[];plate25=null;current25=null;if(!current)mediaCache.clear();scanId++;images=[];photo=null}})

 let status23='all',sorting='manual'
 function enter(id){
  scope=id;term='';status23='all';sorting='manual'
  if(id.startsWith('a')){host.sync('','','all','manual');draw()}
  else host.enter(id.slice(1))
  q('.page').scrollTop=0
 }
 function sync23(){
  if(!scope.startsWith('a'))host.sync(scope.slice(1),term,status23,sorting)
  grid()
 }
 function top23(s){
  const albumMode=scope.startsWith('a')
  if(!albumMode){status23=host.filtered().filter;sorting=host.filtered().sort}
  const recent=library.filter(b=>b.lastRead&&!b.done).sort((a,b)=>b.lastRead-a.lastRead)[0]
  const suggestions=!scope?findSeries().length:0
  const title=scope?groupLabel():'我的书架'
  return '<div class="row between"><div class="row"><span class="seal">墨</span><b class="brand">墨页 · 2.7</b></div>'+
   '<div class="row">'+btn('hub25','藏书阁','primary')+btn('settings','外观')+btn('tools','管理')+(albumMode?btn('album','编辑合订本','primary'):btn('import','＋ 导入','primary'))+'</div></div>'+
   (arranging25?btn('drag25','拖动书籍或文件夹交换位置 · 完成','primary'):'')+'<section class="hero"><div class="row between">'+(scope?btn('scope','‹ 书架','bare'):'')+'<h1 class="grow">'+h(title)+'</h1>'+
   (!scope?btn('album','＋ 合订本','bare'):btn('sort','卷序'))+'</div>'+
   '<div class="dim">'+(scope?all.length:library.length)+' 本 · 已读完 '+(scope?all:library).filter(b=>b.done).length+' 本'+(albumMode?' · 全系列 '+seriesProgress(all)+'%':'')+'</div></section>'+
   (!scope&&recent?recentBlock25():'')+
   (!scope&&suggestions?btn('smart','发现 '+suggestions+' 组相似书名，查看建议 ›','suggestion'):'')+
   (!scope&&folders.length?'<div class="folders">'+folders.map(f=>folderHTML(f,s)).join('')+'</div>':'')+
   '<div class="row"><input id="search" class="grow" type="text" placeholder="'+(scope?'组内搜索':'搜索所有分组')+' · 书名 / 作者 / 卷数" value="'+h(term)+'">'+btn('fullSearch','搜正文')+'</div>'+
   '<div class="pills">'+Object.keys(modes).map(k=>btn('mode',modes[k],s.mode===k?'on':'',k)).join('')+'</div>'+
   '<div class="row between small"><select id="status23" aria-label="阅读状态"><option value="all">'+(scope?'全部':'未分组')+'</option><option value="reading">正在读</option><option value="done">已读完</option></select>'+
   (albumMode?btn('series','系列目录'):'<select id="sorting" aria-label="排序"><option value="manual">手动排序</option><option value="recent">最近阅读</option><option value="title">书名排序</option><option value="added">最近导入</option><option value="volume">按卷数</option></select>'+btn('manage','整理'))+
   '</div><div class="audit"></div><div class="grid"></div>'+
   '<div class="row footnav">'+btn('marks','书签','bare')+btn('stats','足迹','bare')+btn('reading','排版','bare')+btn('settingsApp','设置与备份','bare')+'</div>'
 }
 async function exportLocal(name,body){
  const blob=body instanceof Blob?body:new Blob([body])
  if(blob.size>104857600)throw Error('文件超过 100 MiB，请减少本批书籍')
  if(window.MoyeAndroid?.exportLocal){
   let data=body
   if(typeof body!=='string')data=await new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=bad;r.readAsDataURL(blob)})
   MoyeAndroid.exportLocal(window.moyeNativeToken,name,data);return
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 let chunks24=[]
 function batch24(){
  chunks24=[];let bytes=0
  for(const b of [...library,...host.hiddenBooks()]){
   const n=(b.sourceBytes||0)+(b.original?.data?.length||0)+b.chapters.reduce((sum,c)=>sum+(c.text?.length||0)*3,0)
   if(!chunks24.length||bytes+n>48*1048576){chunks24.push([]);bytes=0}
   chunks24.at(-1).push(b);bytes+=n
  }
  panel('分批备份','<p>每批单独保存，恢复时依次导入各批。单文件上限 100 MiB，过大时可减少勾选。请保留原书。</p>'+chunks24.map((a,i)=>'<details><summary>第 '+(i+1)+' 批 · '+a.length+' 本</summary>'+a.map((b,j)=>'<label><input type="checkbox" checked class="part'+i+'" value="'+j+'">'+h(b.title)+'</label>').join('')+btn('savePart','保存本批','primary',i)+'</details>').join(''))
 }
 async function part24(i){
  const a=qa('.part'+i+':checked').map(x=>chunks24[i][+x.value]);if(!a.length)return msg('请先选书')
  const ids=new Set(a.map(b=>b.id)),data=await backupData(a)
  data.appearance.images=data.appearance.images.filter(([k])=>k==='wall'||k.startsWith('folder:')||ids.has(k.split('#')[0]))
  await exportLocal('墨页第'+(i+1)+'批-'+Date.now()+'.json',JSON.stringify(data))
 }
 const desk=()=>state.desk??={books:{},series:{},blocks:['最近','建议','分组'],guard:true,blur:0,folders:[]}
 const record25=b=>desk().books[key(b.id)]??={tags:[],notes:[],stars:[]}
 const read25=b=>desk().books[key(b.id)]||{tags:[],notes:[],stars:[]}
 const status25=b=>b.done?'读完':(['搁置','弃读','在读','未读'].includes(read25(b).status)?read25(b).status:b.lastRead?'在读':'未读')
 const seq25=b=>library.filter(x=>parsed(x).series===parsed(b).series).sort(volumeCompare)
 const opts25=(arr,selected)=>arr.map(x=>'<option '+(selected===x?'selected':'')+'>'+h(x)+'</option>').join('')
 const select25=(id,values,value)=>'<select id="'+id+'">'+opts25(values,value)+'</select>'
 let current25,group25=[],filter25={},recent25=[]
 function hub25(){
  const groups=new Map()
  for(const b of library){const n=parsed(b).series;if(!groups.has(n))groups.set(n,[]);groups.get(n).push(b)}
  panel('藏书阁','<div class="tools">'+btn('filter25','筛选藏书')+btn('atlas25','插图库')+btn('history26','阅读历史')+btn('notes25','摘录与批注')+btn('layout25','首页布局')+btn('drag25','拖动排序')+btn('batch24','分批备份')+'</div><b>系列 · '+groups.size+'</b><input id="find25" placeholder="搜索系列或作者">'+[...groups].map(([name,bs])=>{
   const b=bs[0],s=desk().series[key(name)]||{},m=cover(bs.find(x=>x.id===s.cover)||b,getStyle())
   return '<button data-a="detail25" data-v="'+h(b.id)+'" class="tile25"><img style="filter:blur('+(m.blur?7:0)+'px)" src="'+h(m.src)+'"><span>'+h(name)+'<small>'+h(b.author)+' · '+bs.length+' 本 · '+seriesProgress(bs)+'%</small></span></button>'
  }).join(''))
  q('#find25').oninput=e=>qa('.tile25').forEach(x=>x.hidden=!x.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))
 }
 function detail25(b){
  current25=b;group25=seq25(b)
  const name=parsed(b).series,o=desk().series[key(name)]||{},report=E.audit(group25.map(parsed))
  panel(name,'<small>'+h(b.author)+' · 收录 '+group25.length+' 本 · 已读 '+seriesProgress(group25)+'%</small><p>'+h(b.blurb||'')+'</p><label>系列简介<textarea id="intro25" maxlength="2000">'+h(o.intro)+'</textarea></label><label>系列封面<select id="cover25">'+group25.map(x=>'<option value="'+h(x.id)+'" '+(x.id===o.cover?'selected':'')+'>'+h(x.title)+'</option>').join('')+'</select></label><label>待补卷号<input id="missing25" maxlength="200" placeholder="'+h(report.gaps.join('、')||'自行标记')+'" value="'+h(o.missing)+'"></label><small>疑缺 '+h(report.gaps.join('、')||'无')+' · 重卷 '+h(report.duplicates.join('、')||'无')+'</small><div class="row">'+btn('keep25','保存','primary')+btn('merge25','合为虚拟书')+btn('seriesArt25','系列插图')+'</div>'+group25.map((x,i)=>'<div class="row">'+btn('read25',x.title,'grow',i)+btn('tag25',status25(x),'',x.id)+'</div>').join(''))
 }
 function preview25(b){
  const m=cover(b,getStyle())
  panel(b.title,'<img style="width:100%;height:54vh;object-fit:contain;filter:blur('+(m.blur?10:0)+'px)" src="'+h(m.src)+'"><div class="row">'+btn('info','管理书籍','',list.indexOf(b))+btn('detail25','系列详情','',b.id)+'</div>')
 }
 function tags25(b){
  current25=b
  panel('标签与阅读状态','<b>'+h(b.title)+'</b>'+select25('state25',['未读','在读','读完','搁置','弃读'],status25(b))+'<label>标签 · 逗号分隔<input id="tags25" maxlength="300" value="'+h(read25(b).tags.join('，'))+'"></label>'+btn('saveTags25','保存','primary'))
 }
 function filters25(){
  const field=(id,name,values)=>'<label>'+name+select25(id,['全部',...new Set(values.filter(Boolean))],filter25[id])+'</label>'
  panel('筛选藏书',field('author','作者',library.map(b=>b.author))+field('format','格式',library.map(b=>b.format))+field('tag','标签',library.flatMap(b=>read25(b).tags))+field('status','状态',['未读','在读','读完','搁置','弃读'])+btn('apply25','查看结果','primary'))
 }
 function results25(){
  const m=filter25
  group25=library.filter(b=>(m.tag==='全部'||read25(b).tags.includes(m.tag))&&(m.status==='全部'||status25(b)===m.status)&&['author','format'].every(k=>m[k]==='全部'||b[k]===m[k]))
  panel('匹配 '+group25.length+' 本',btn('filter25','修改筛选')+group25.map((b,i)=>'<div class="row">'+btn('read25',b.title,'grow',i)+btn('tag25',status25(b),'',b.id)+'</div>').join(''))
 }
 function layout25(){
  panel('首页布局','<label>壁纸模糊<input type="range" id="blur25" min="0" max="20" value="'+desk().blur+'"></label><p>调整组件先后顺序</p>'+desk().blocks.map((n,i)=>'<div class="row"><b class="grow">'+h(n)+'</b>'+btn('up25','上移','',i)+btn('down25','下移','',i)+'</div>').join('')+btn('keepLayout25','完成','primary'))
 }
 function home25(){
  const wrap=q('.wrap'),hero=q('.hero')
  if(!scope&&hero){
   let after=hero
   for(const k of desk().blocks){const el=q(({最近:'.recent25',建议:'.suggestion',分组:'.folders'})[k]);if(el){after.after(el);after=el}}
  }
  const page=q('.page')
  page.style.removeProperty('--wall25');page.style.removeProperty('--blur25')
  if(getStyle().bg==='photo'&&page.style.backgroundImage!=='none'){
   page.style.setProperty('--wall25',page.style.backgroundImage);page.style.backgroundImage='none';page.style.setProperty('--blur25',desk().blur+'px')
  }
 }
 function recentBlock25(){
  recent25=library.filter(b=>b.lastRead&&!b.done).sort((a,b)=>b.lastRead-a.lastRead).slice(0,10)
  return '<div class="recent25">'+recent25.map((b,i)=>btn('recent25',(i?'':'续读 · ')+b.title+'　'+progress(b)+'%','',i)).join('')+'</div>'
 }
 let arranging25=false,drag25=null
 function sort25(){
  arranging25=!arranging25;dlg().close()
  term='';status23='all';sorting='manual';host.sync(scope.startsWith('g')?scope.slice(1):'','','all','manual');draw()
 }
 function enable25(){
  const page=q('.page')
  page.addEventListener('pointerdown',e=>{
   if(!arranging25)return
   const el=e.target.closest('.book,.folder');if(!el)return
   drag25={el,x:e.clientX,y:e.clientY};el.setPointerCapture?.(e.pointerId);el.style.opacity='.5'
  })
  page.addEventListener('pointermove',e=>{
   if(!drag25)return
   const {el,x,y}=drag25;el.style.transform='translate('+(e.clientX-x)+'px,'+(e.clientY-y)+'px)';el.style.zIndex=10
  })
  page.onpointercancel=()=>{if(drag25){drag25=null;draw()}}
  page.addEventListener('pointerup',async e=>{
   if(!drag25)return
   const {el}=drag25;drag25=null;el.style.cssText='pointer-events:none;visibility:hidden'
   const folder=el.classList.contains('folder'),sel=folder?'.folder':'.book',other=root.elementFromPoint(e.clientX,e.clientY)?.closest(sel)
   el.style.cssText='';if(!other||other===el)return
   const rows=qa(sel),a=rows.indexOf(el),b=rows.indexOf(other)
   if(a<0||b<0)return
   const ids=(folder?folders:list).map(x=>x.id);ids.splice(b,0,...ids.splice(a,1))
   try{
    if(folder){desk().folders=ids;persist()}
    else if(scope.startsWith('a')){state.order[key(scope)]=ids;persist()}
    else await host.order(ids)
   }catch{msg('排序未能保存')}
   draw()
  })
 }
 let selection25='',selectedRow25=-1
 document.addEventListener('selectionchange',()=>{
  if(!current||dlg().open)return
  const sel=root.getSelection?.()||window.getSelection()
  if(!sel?.anchorNode||!scroll().contains(sel.anchorNode))return
  selection25=sel.toString().trim().slice(0,4000)
  if(selection25){
   const node=sel.getRangeAt(0).startContainer
   selectedRow25=[...scroll().querySelectorAll('p')].findIndex(p=>p.contains(node))
   q('.rail').hidden=false
  }
 })
 let pending25,rows25=[],color25=['#ffe39a','#bce7d0','#c6dbff','#ffc9d4']
 function quote25(){
  const text=selection25||root.getSelection?.()?.toString().trim()||getSelection()?.toString().trim();selection25=''
  const c=scroll(),ps=[...c.querySelectorAll('p')]
  let row=text&&selectedRow25>=0?selectedRow25:ps.findIndex(p=>p.textContent.includes(text)&&text);selectedRow25=-1
  if(row<0)row=current.anchor24?.row||0
  pending25={row,chapter:current.chapter,ratio:current.ratio}
  panel('新建摘录','<small>可长按选择正文后摘录，或在下面编辑本段文字</small><textarea id="quote25" maxlength="4000">'+h((text||ps[row]?.textContent||'').slice(0,4000))+'</textarea><textarea id="memo25" maxlength="2000" placeholder="写下想法"></textarea>'+select25('color25',['杏黄','薄荷','浅蓝','浅粉'],'杏黄')+btn('saveNote25','收藏摘录','primary'))
 }
 function clearMarks25(){if(window.CSS?.highlights)color25.forEach((_,i)=>CSS.highlights.delete('moye'+i))}
 function mark25(){
  clearMarks25()
  const ps=scroll().querySelectorAll('p')
  for(const p of ps)p.style.background=''
  for(const n of read25(current).notes)if(n.chapter===current.chapter&&ps[n.row]){
   const p=ps[n.row],at=p.textContent.indexOf(n.quote)
   if(at>0||at===0&&n.quote.length<p.textContent.length){
    if(window.CSS?.highlights&&window.Highlight&&p.firstChild?.nodeType===3&&p.firstChild.length>=at+n.quote.length){
     const r=document.createRange();r.setStart(p.firstChild,at);r.setEnd(p.firstChild,at+n.quote.length)
     const id='moye'+n.color
     if(!CSS.highlights.has(id))CSS.highlights.set(id,new Highlight())
     CSS.highlights.get(id).add(r);continue
    }
   }
   p.style.background=color25[n.color]+'88'
  }
 }
 function notes25(){
  rows25=library.flatMap(b=>read25(b).notes.map(n=>({b,n}))).sort((a,b)=>b.n.time-a.n.time)
  panel('摘录与批注 · '+rows25.length,'<div class="row">'+btn('md25','导出 Markdown')+btn('txt25','导出 TXT')+'</div>'+rows25.map(({b,n},i)=>'<section style="border-left:5px solid '+color25[n.color]+';padding:10px"><small>'+h(b.title)+' · '+h(b.chapters[n.chapter]?.title)+'</small><p>'+h(n.quote)+'</p><b>'+h(n.memo)+'</b><div class="row">'+btn('jump25','原文','',i)+btn('card25','存卡片','',i)+btn('delete25','移除','',i)+'</div></section>').join(''))
 }
 async function card25({b,n}){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),lines=[]
  ctx.font='36px serif'
  for(const t of [n.quote,'',n.memo,'','—— '+b.title+' · '+(b.chapters[n.chapter]?.title||'')]){
   let line=''
   for(const ch of t){if(ch==='\n'||ctx.measureText(line+ch).width>890){lines.push(line);line=''}if(ch!=='\n')line+=ch}
   lines.push(line)
  }
  canvas.width=1080;canvas.height=300+Math.min(105,lines.length)*60
  ctx.fillStyle='#fcfaf2';ctx.fillRect(0,0,1080,canvas.height);ctx.fillStyle=color25[n.color];ctx.fillRect(90,80,160,16)
  ctx.font='36px serif';ctx.fillStyle='#233f36';lines.slice(0,105).forEach((l,i)=>ctx.fillText(l,90,185+i*60))
  ctx.fillText(lines.length>105?'…　墨页 · 长摘录请导出文本':'墨页   /   藏书阁',90,canvas.height-65)
  await exportLocal('墨页摘录.png',await new Promise(ok=>canvas.toBlob(ok)))
 }
 let books25=[],pics25=[],plate25,seqArt=0,urls25=[],page25=0,kind25='全部'
 function clear25(){seqArt++;urls25.forEach(url=>URL.revokeObjectURL(url));urls25=[]}
 function atlas25(bs){
  books25=bs.filter(b=>/epub/i.test(b.format)||b.gallery).sort(volumeCompare)
  panel('插图库','<label><input type="checkbox" id="guard25" '+(desk().guard?'checked':'')+'> 防剧透 · 仅显示读过的章节</label><input id="match25" placeholder="搜索系列、卷号、书名">'+books25.map((b,i)=>btn('photos25',b.title+' · 收藏 '+read25(b).stars.length,'pick25',i)).join('')+(books25.length?'':'暂无 EPUB 插图来源'))
  q('#guard25').onchange=e=>{desk().guard=e.target.checked;persist()}
  q('#match25').oninput=e=>qa('.pick25').forEach((el,i)=>el.hidden=![books25[i].title,parsed(books25[i]).series,parsed(books25[i]).label].join(' ').includes(e.target.value.trim()))
 }
 async function photos25(b){
  clear25();plate25=b
  panel(b.title,'正在读取插图…');const token=seqArt
  const data=await mediaFor(b)
  if(token!==seqArt||!dlg().open)return
  pics25=data.filter(im=>!desk().guard||b.done||im.chapter<b.chapter||im.chapter===b.chapter&&b.ratio>=1)
  page25=0;renderPics25().catch(e=>msg(e.message))
 }
 function mono25(im){
  const c=document.createElement('canvas');c.width=c.height=32
  const ctx=c.getContext('2d');ctx.drawImage(im,0,0,32,32);const a=ctx.getImageData(0,0,32,32).data
  let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-a[i+1])+Math.abs(a[i+1]-a[i+2])>35)n++
  return n<28
 }
 async function renderPics25(){
  clear25();const token=seqArt,b=plate25
  panel(b.title,'<div class="row">'+btn('atlas25','书目')+select25('kind25',['全部','彩插','黑白','收藏'],kind25)+btn('left25','上页')+btn('right25','下页')+'</div><small>第 '+(page25+1)+' / '+Math.max(1,Math.ceil(pics25.length/12))+' 页 · '+(desk().guard?'防剧透已开':'显示全部')+' · 按页筛选</small><div class="photos25"></div>')
  q('#kind25').onchange=e=>{kind25=e.target.value;renderPics25()}
  const out=q('.photos25')
  for(let i=page25*12;i<Math.min(pics25.length,page25*12+12);i++){
   const item=pics25[i],star=read25(b).stars.includes(item.path)
   if(kind25==='收藏'&&!star)continue
   try{
    const im=await decode(await item.blob());if(token!==seqArt||!out.isConnected)return
    const mono=mono25(im)
    if(kind25==='彩插'&&mono||kind25==='黑白'&&!mono)continue
    out.insertAdjacentHTML('beforeend','<button data-a="view25" data-v="'+i+'"><img src="'+thumb(im,240)+'"><small>'+(star?'★ ':'')+'第 '+(item.chapter+1)+' 节</small></button>')
   }catch{}
  }
  if(!out.children.length)out.textContent='本页没有可显示的插图'
 }
 let at25=0
 async function view25(i,pair=false){
  clear25();const token=seqArt;at25=i
  const item=pics25[i]
  panel('插图 '+(i+1)+' / '+pics25.length,'<div id="pair25" style="display:flex;height:55vh;background:#161a18;overflow:auto"></div><div class="row">'+btn('last25','上一张')+btn('pair25',pair?'单页':'双页','',pair?'':'1')+btn('next25','下一张')+'</div><div class="row">'+btn('star25',read25(plate25).stars.includes(item.path)?'取消收藏':'收藏')+btn('origin25','原文')+btn('image25','存原图')+btn('return25','返回')+'</div>')
  const box=q('#pair25')
  for(const row of pics25.slice(i,i+(pair?2:1))){
   const blob=await row.blob();if(token!==seqArt||!box.isConnected)return
   const img=document.createElement('img');img.src=URL.createObjectURL(blob);urls25.push(img.src);img.style.cssText='object-fit:contain;height:100%;width:'+(pair?'50':'100')+'%;flex:none'
   img.onclick=()=>{img.style.width=img.style.width==='200%'?(pair?'50%':'100%'):'200%';img.style.height=img.style.height==='200%'?'100%':'200%'}
   box.append(img)
  }
 }
 function tools23(){
  panel('书架管理','<div class="tools">'+btn('new','新建分组')+btn('smart','智能分组')+btn('folders','分组排序')+btn('album','管理合订本')+
  (scope.startsWith('g')?btn('add','添加到此组')+btn('rename','重命名分组')+btn('dissolve','解散分组'):'')+
  btn('hub25','藏书阁')+btn('drag25','拖动排序')+btn('audit24','全架缺卷与重卷')+btn('dups','书籍查重')+btn('trash','回收站 · '+host.hiddenBooks().length)+btn('undo','撤销整理 · '+host.undoCount())+btn('undoAlbum','撤销合订 · '+albumUndo.length)+btn('settingsApp','设置与备份')+btn('about','关于墨页')+'</div><small>撤销仅保留本次打开期间最近 15 步。回收站保留原文，彻底删除前可随时恢复。</small>')
 }
 function trash(){
  const rows=host.hiddenBooks()
  panel('回收站',rows.length?rows.map((b,i)=>'<section><b>'+h(b.title)+'</b><div class="row">'+btn('recover','恢复','',i)+btn('erase','彻底删除','danger',i)+'</div></section>').join(''):'<p>回收站为空</p>')
 }
 function albumSnapshot(){
  albumUndo.push(copy({albums:state.albums,order:state.order,by:state.by}));if(albumUndo.length>15)albumUndo.shift()
 }
 function audit24(){
  const map=new Map()
  for(const b of library){const m=parsed(b);if(!Number.isInteger(m.n))continue
   if(!map.has(m.series))map.set(m.series,[]);map.get(m.series).push(b)}
  const rows=[],index24=new Map(library.map((b,i)=>[b,i]))
  for(const [title,bs] of map){
   const r=E.audit(bs.map(parsed));if(!r.gaps.length&&!r.duplicates.length)continue
   rows.push('<section><b>'+h(title)+'</b><p>'+h([r.gaps.length?'疑缺第 '+r.gaps.join('、')+' 卷':'',r.duplicates.length?'疑似重复 '+r.duplicates.join('、'):''].filter(Boolean).join(' · '))+'</p><details><summary>核对 '+bs.length+' 本</summary>'+bs.sort(volumeCompare).map(b=>btn('issue24',b.title,'',index24.get(b))).join('')+'</details></section>')
  }
  panel('全架缺卷与重卷','<small>按识别的系列和整数卷号检查已收录范围，上下册分开计算。点书名校对，不会自动移动或删除。</small>'+(rows.join('')||'<p>未发现卷号间断或重复</p>'))
 }
 function targetSeries(book){
  if(scope.startsWith('a')&&all.includes(book))return all.slice()
  const name=parsed(book).series
  return library.filter(b=>parsed(b).series===name).sort(volumeCompare)
 }
 function volumeCompare(a,b){const x=parsed(a),y=parsed(b);return x.series.localeCompare(y.series,'zh')||x.order-y.order||(x.part||0)-(y.part||0)||a.title.localeCompare(b.title,'zh',{numeric:true})}
 function seriesProgress(seq){
  let n=0,total=0;for(const b of seq){total+=b.chapters.length;n+=b.done?b.chapters.length:(b.chapter||0)+(b.ratio||0)}
  return Math.floor(n*100/Math.max(1,total))
 }
 let findings=[],targets=[]
 const pause=()=>new Promise(ok=>setTimeout(ok,0))
 function searchPanel(seq){
  targets=seq.slice();findings=[]
  panel('正文搜索','<p class="dim">在 '+targets.length+' 本书中逐章搜索，最多显示 100 个匹配位置。</p><div class="row"><input class="grow" id="needle" type="text" maxlength="100" placeholder="人物、场景或原句">'+btn('searchRun','查找','primary')+'</div><div id="hits"></div><div class="stack" id="found"></div>')
  q('#needle').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)searchRun().catch(e=>msg(e.message))};q('#needle').focus()
 }
 async function searchRun(){
  const text=q('#needle').value.trim();if(!text)return msg('请输入关键词')
  const token=++scanId,out=q('#found'),hint=q('#hits')
  out.replaceChildren();findings=[];let n=0,skipped=0
  outer:for(const b of targets)for(let i=0;i<b.chapters.length;i++){
   if(token!==scanId||!out.isConnected)return
   if(n++%12===0){hint.textContent='正在查找 · '+b.title+' · '+(i+1)+' 节';await pause()}
   let row;try{row=await host.text(b,i)}catch{skipped++;continue}
   if(token!==scanId||!out.isConnected)return
   const body=cleanBody(row.text)
   for(let at=body.indexOf(text);at>=0;at=body.indexOf(text,at+text.length)){
    const index=findings.push({b,i,at,text})-1
    out.insertAdjacentHTML('beforeend','<button class="hit" data-a="result" data-v="'+index+'"><small>'+h(b.title+' · '+b.chapters[i].title)+'</small><br>'+h(body.slice(Math.max(0,at-20),at))+'<mark>'+h(text)+'</mark>'+h(body.slice(at+text.length,at+text.length+22))+'</button>')
    if(findings.length>=100)break outer
   }
  }
  if(token===scanId)hint.textContent='找到 '+findings.length+(findings.length===100?' 个位置（已达上限）':' 个位置')+(skipped?'，跳过 '+skipped+' 个不可读章节':'')
 }
 async function duplicates(){
  panel('书籍查重','<div id="dupProgress">正在比对…</div><div id="dupOut" class="stack"></div><small>逐字核对去除空白后的正文。不同排版或插图可能仍有差异，请先核对后再移入回收站。</small>')
  const token=++scanId,buckets=new Map(),out=q('#dupOut'),status=q('#dupProgress')
  let skipped=0,count=0,scanned=0
  const valid=()=>token===scanId&&out.isConnected&&dlg().open
  async function* pieces(b){
   for(let i=0;i<b.chapters.length;i++){
    if(!valid())throw Error('已取消')
    if(i%24===0)await pause()
    const str=(await host.text(b,i)).text.replace(/\s+/g,'')
    if(str)yield str
   }
  }
  async function same(a,b){
   const x=pieces(a),y=pieces(b);let l='',r=''
   while(valid()){
    if(!l)l=(await x.next()).value||''
    if(!r)r=(await y.next()).value||''
    if(!l||!r)return l===r
    const n=Math.min(l.length,r.length)
    if(l.slice(0,n)!==r.slice(0,n))return false
    l=l.slice(n);r=r.slice(n)
   }return false
  }
  for(const b of library.slice()){
   if(!valid())return
   status.textContent='检查 '+(++scanned)+' / '+library.length+' · '+b.title
   try{
    let prefix='',size=0
    for await(const s of pieces(b)){size+=s.length;if(prefix.length<180)prefix+=s.slice(0,180-prefix.length)}
    if(!size)continue
    const k=size+'|'+prefix,bin=buckets.get(k)||[]
    let matched=false
    for(const a of bin)if(await same(a,b)){
     if(!valid())return
     count++;matched=true
     out.insertAdjacentHTML('beforeend','<section><b>正文相同</b>'+[a,b].map(x=>'<p>'+h(x.title)+' · '+progress(x)+'% · '+(x.marks?.length||0)+' 个书签</p>'+btn('askTrash','移入回收站','',x.id)).join('')+'</section>')
     break
    }
    if(!matched)bin.push(b);buckets.set(k,bin)
   }catch{skipped++}
  }
  status.textContent='发现 '+count+' 对重复正文'+(skipped?' · 未能核对 '+skipped+' 本':'')
 }


 let pageNo=0,totalPages=1,animation=null,lastSize='',reflow=0,sequencePage=0
 const cleanBody=t=>String(t||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).join('\n')
 const paged=()=>state.read.flow==='pages'
 const stride=()=>Math.max(1,scroll().clientWidth)
 const cursorRatio=()=>paged()?pageNo/Math.max(1,totalPages-1):scroll().scrollTop/Math.max(1,scroll().scrollHeight-scroll().clientHeight)
 function position(ratio){
  const c=scroll()
  c.classList.remove('dual26','odd26');const dual=spreads26();c.classList.toggle('dual26',dual);const pad=state.read.margin
  c.style.columnGap=2*pad+'px'
  c.style.columnWidth=paged()?Math.max(1,c.clientWidth/(dual?2:1)-2*pad)+'px':'auto'
  if(dual&&Math.round(c.scrollWidth*2/stride())%2===1)c.classList.add('odd26')
  totalPages=paged()?Math.max(1,Math.round(c.scrollWidth/stride())):1
  pageNo=Math.round(Math.max(0,Math.min(1,ratio))*Math.max(0,totalPages-1))
  c.scrollLeft=pageNo*stride();c.scrollTop=paged()?0:ratio*Math.max(0,c.scrollHeight-c.clientHeight)
  lastSize=c.clientWidth+':'+c.clientHeight
  footer()
 }
 function stopFold(){animation?.cancel();animation=null;q('.leaf')?.remove()}
 function fold(dir){
  stopFold()
  if(!paged()||getStyle().lite||state.read.motion==='off'||!Element.prototype.animate||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const c=scroll(),paper=q('.reader'),leaf=document.createElement('div')
  leaf.className='leaf';leaf.style.cssText='top:'+c.offsetTop+'px;left:'+c.offsetLeft+'px;width:'+c.clientWidth+'px;height:'+c.clientHeight+'px;background:'+paper.style.backgroundColor+';transform-origin:'+(dir>0?'left':'right')+' center'
  if(state.read.motion==='curl'){paper.append(leaf);if(mesh26(leaf,c,dir))return}
  const clone=c.cloneNode(true);clone.style.height='100%';clone.style.width='100%';clone.setAttribute('aria-hidden','true')
  leaf.append(clone);paper.append(leaf);clone.scrollLeft=c.scrollLeft
  const paperTurn=state.read.motion==='curl'
  if(paperTurn){
   const curl=document.createElement('div');leaf.append(curl)
   curl.style.cssText='position:absolute;inset:0;pointer-events:none;background:linear-gradient('+(dir>0?270:90)+'deg,#fff9,transparent 5%,#2d201744 15%,transparent 33%);border-radius:inherit'
  }
  animation=leaf.animate(paperTurn?[
   {transform:'perspective(1600px) rotateY(0)',opacity:1},
   {transform:'perspective(1600px) rotateY('+(-dir*48)+'deg)',borderRadius:dir>0?'0 14% 28% 0':'14% 0 0 28%',opacity:.95,offset:.62,boxShadow:'12px 0 25px #221d163b'},
   {transform:'perspective(1600px) rotateY('+(-dir*92)+'deg)',opacity:.06}
  ]:[{transform:'translateX(0)'},{transform:'translateX('+(-100*dir)+'%)'}],{duration:paperTurn?340:210,easing:'ease-out'})
  animation.onfinish=()=>{if(leaf.isConnected){leaf.remove();animation=null}}
 }
 function findOnPage(hit){
  const c=scroll();let at=hit.at
  for(const p of c.querySelectorAll('p')){
   const t=p.textContent
   if(at<t.length){
    const mark=document.createElement('mark'),a=t.slice(0,at),r=t.slice(at+hit.text.length)
    mark.textContent=t.slice(at,at+hit.text.length);p.replaceChildren(a,mark,r)
    const rect=mark.getClientRects()[0],frame=c.getBoundingClientRect()
    if(rect){
     if(paged()){pageNo=Math.max(0,Math.min(totalPages-1,Math.floor((rect.left-frame.left+c.scrollLeft)/stride())));c.scrollLeft=pageNo*stride()}
     else c.scrollTop+=rect.top-frame.top-40
    }
    current.ratio=cursorRatio();footer();return
   }
   at-=t.length+1
  }
 }
 function transition(dir){
  const b=current;if(!b||loading)return
  if(dir>0&&(paged()?pageNo===totalPages-1:scroll().scrollTop+scroll().clientHeight>=scroll().scrollHeight-2))Foot27.move(b,1)
  const target=b.chapter+dir
  if(target>=0&&target<b.chapters.length)return open(b,target,dir<0?1:0,null,dir)
  const next=sequence[sequence.indexOf(b)+dir]
  if(!next||!state.read.continuous)return dir>0?endBook():msg('已到开头')
  return open(next,dir>0?0:next.chapters.length-1,dir>0?0:1,null,dir,dir>0?b:null)
 }
 function turn(dir){
  if(!current||loading||animation)return
  const c=scroll()
  if(paged()){
   if(pageNo+dir<0||pageNo+dir>=totalPages)return transition(dir)
   fold(dir);pageNo+=dir;c.scrollLeft=pageNo*stride();current.ratio=cursorRatio();Foot27.move(current,fraction27());footer();record(current);return
  }
  if(dir>0?c.scrollTop>=c.scrollHeight-c.clientHeight-2:c.scrollTop<2)return transition(dir)
  c.scrollTop+=dir*Math.max(24,c.clientHeight-state.read.size*state.read.line*1.5)
 }
 function unifiedToc(n=0){
  const count=sequence.reduce((s,b)=>s+b.chapters.length,0)
  sequencePage=Math.max(0,Math.min(Math.ceil(count/80)-1,n))
  let start=sequencePage*80,end=start+80,index=0,rows=''
  for(const [j,b] of sequence.entries()){
   const a=Math.max(0,start-index),z=Math.min(end-index,b.chapters.length)
   if(a<z){
    rows+='<details open><summary>'+h(b.title)+' · '+progress(b)+'%</summary>'
    const cs=cuts(b)
    for(let i=a;i<z;i++){
     const cut=E.locate(cs,i,b.chapters.length).cut
     if(cut&&(cut.i===i||i===a))rows+='<small>'+h(cut.label+' '+(cut.name||''))+'</small>'
     rows+=btn('seqJump',(i+1)+'　'+b.chapters[i].title,'entry '+(b===current&&i===b.chapter?'active':''),j+'/'+i)
    }
    rows+='</details>'
   }
   index+=b.chapters.length
  }
  let off=0
  const options=sequence.map((b,i)=>{const x='<option value="'+Math.floor(off/80)+'">'+h(b.title)+'</option>';off+=b.chapters.length;return x}).join('')
  panel('全系列目录','<div class="row between"><small>'+sequence.length+' 本 · '+count+' 节 · 已读 '+seriesProgress(sequence)+'%</small>'+btn('searchSeries','搜正文')+'</div><select id="byBook"><option value="">跳到书籍所在页</option>'+options+'</select><div class="row between">'+btn('seqPrev','上一页')+(sequencePage+1)+' / '+Math.ceil(count/80)+btn('seqNext','下一页')+'</div>'+rows)
  q('#byBook').onchange=e=>{if(e.target.value!=='')unifiedToc(+e.target.value)}
 }
 function updateClock(){
  const t=q('#watch');if(!t||!current)return
  const now=new Date();t.textContent=state.read.watch?now.toTimeString().slice(0,5)+(battery?' · '+Math.round(battery.level*100)+'%':''):''
 }
 let battery=null
 navigator.getBattery?.().then(b=>{battery=b;updateClock()}).catch(()=>{})
 setInterval(updateClock,30000)
 function remeasure(){
  if(!current||loading||lastSize===scroll().clientWidth+':'+scroll().clientHeight)return
  clearTimeout(reflow);reflow=setTimeout(()=>{if(current&&!loading){stopFold();position(current.ratio);restore24(current.anchor24);Foot27.align(current,fraction27())}},80)
 }
 new ResizeObserver(remeasure).observe(scroll())

}
start(host23());
})();
