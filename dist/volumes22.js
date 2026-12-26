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
 async function epub(file,text=true){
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
    if(image)images.push({path:image,chapter:chapters.length,href:path})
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
   if(seen.has(item.path)||!z.map.has(item.path)||!/\.(jpe?g|png|webp|avif|gif)$/i.test(item.path))continue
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
 const modes={gallery:'画廊',wood:'实体',compact:'紧凑',list:'列表'}
 const defaults={mode:'gallery',cols:0,ratio:'2/3',radius:8,gap:16,shadow:2,lines:2,progress:'both',pos:'right',size:12,color:'#183f36',opacity:94,bg:'paper',folder:'quad',guard:'free',lite:false,short:true}
 const readDefaults={size:21,line:1.85,weight:400,font:'serif',indent:2,margin:22,space:0,paragraph:.7,paper:'cream',header:true,foot:true,flip:'both',left:28,right:72}
 const fresh=()=>({style:{...defaults},by:{},meta:{},order:{},custom:{},read:{...readDefaults},themes:{},albums:{}})
 let state=fresh(),db,library=[],folders=[],scope='',term='',list=[],all=[],current,notice,timer,saveTimer,importing=false,editing,images=[],chosen,photo,cache=new Map(),urls=[],scanCache=new WeakMap(),artCache=new Map(),ready=false
 const key=id=>'k'+id
 const meta=b=>state.meta[key(b.id)]||{}
 const attrs=(b,x)=>{state.meta[key(b.id)]={...meta(b),...x};persist()}
 const parsed=b=>{const m=meta(b),p=E.parse(b.title),v=m.label==null?p:E.parse(m.label);return {...v,label:m.label??p.label,series:m.series||p.series,sub:m.sub??p.sub}}
 function cuts(b){
  if(meta(b).cuts)return meta(b).cuts
  if(!scanCache.has(b.chapters))scanCache.set(b.chapters,E.scan(b.chapters))
  return scanCache.get(b.chapters)
 }
 const progress=b=>b.done?100:Math.min(99,Math.floor(((b.chapter||0)+(b.ratio||0))/b.chapters.length*100))
 const group=b=>b.groupId?'g'+b.groupId:''
 const groupLabel=()=>folders.find(g=>g.id===scope)?.name||'全部藏书'
 const getStyle=()=>({...defaults,...state.style,...state.by[key(scope)]})
 const localDB=()=>new Promise((ok,bad)=>{const r=indexedDB.open(real?'moye-appearance-22':'moye-try-22',1);r.onupgradeneeded=()=>r.result.createObjectStore('data');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)})
 function storeDB(id,value){return new Promise((ok,bad)=>{if(!db)return bad(Error('浏览器未允许持久保存'))
  const tx=db.transaction('data',value===undefined?'readonly':'readwrite'),s=tx.objectStore('data')
  const req=value===undefined?s.get(id):value===null?s.delete(id):s.put(value,id)
  tx.oncomplete=()=>ok(req.result);tx.onabort=()=>bad(tx.error||Error('写入失败'))
 })}
 function persist(){if(db)storeDB('state',state).catch(()=>msg('设置保存失败，请检查存储空间'))}
 function msg(t){clearTimeout(timer);let n=q('.note');if(!n){n=document.createElement('div');n.className='note';n.setAttribute('role','status')} (q('dialog').open?q('dialog'):root).append(n);n.textContent=t;n.hidden=false;timer=setTimeout(()=>n.hidden=true,3200)}
 const dlg=()=>q('dialog')
 function panel(title,html){
  if(dlg().open)dlg().close()
  dlg().innerHTML='<header class="row between"><h2>'+h(title)+'</h2>'+btn('cancel','关闭','bare')+'</header><div class="body stack">'+html+'</div>'
  dlg().showModal();dlg().scrollTop=0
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
  let src=cache.get(b.id+'#'+start)||cache.get(b.id)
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
  const subset=library.filter(b=>set?set.has(b.id):!scope||group(b)===scope)
  const order=state.order[key(scope)],rank=new Map((order||[]).map((id,i)=>[id,i]))
  const infos=new Map(subset.map(b=>[b,parsed(b)]))
  subset.sort((a,b)=>{
   const x=infos.get(a),y=infos.get(b)
   return (rank.get(a.id)??1e7)-(rank.get(b.id)??1e7)||x.series.localeCompare(y.series,'zh')||x.order-y.order||(x.part||0)-(y.part||0)||a.title.localeCompare(b.title,'zh',{numeric:true})
  })
  return subset
 }
 function loadLibrary(){
  if(real){library=host.books();folders=host.groups().map(g=>({id:'g'+g.id,name:g.name}))}
  else folders=[...new Set(library.map(b=>b.groupId).filter(Boolean))].map(g=>({id:'g'+g,name:g}))
  folders=folders.concat(Object.values(state.albums).map(g=>({id:g.id,name:g.name})))
  if(!folders.some(g=>g.id===scope))scope=''
  all=getBooks()
 }
 function members(f){return f.id.startsWith('a')?library.filter(b=>state.albums[key(f.id)].ids.includes(b.id)):library.filter(b=>group(b)===f.id)}
 function folderHTML(f,s){
  let bb=members(f),set=bb.slice(0,4),mode=s.folder
  if(mode==='one')set=bb.slice().sort((a,b)=>(b.lastRead||0)-(a.lastRead||0)).slice(0,1)
  const own=cache.get('folder:'+f.id)
  const mini=own?'<img src="'+own+'" alt="">':set.map((b,i)=>{const m=cover(b,s);return '<img loading="lazy" alt="" src="'+h(m.src)+'" style="'+(mode==='fan'?'left:'+i*8+'%;':'')+(m.blur?'filter:blur(7px)':'')+'">'}).join('')
  return '<button class="folder" data-a="scope" data-v="'+h(f.id)+'"><span class="minis '+(own?'one':mode)+'">'+mini+'</span><span><b>'+h(f.name)+'</b><small>'+bb.length+(f.id.startsWith('a')?' 卷 · 合订':' 本')+'</small></span></button>'
 }
 function draw(){
  loadLibrary()
  const s=getStyle(),wrap=q('.wrap'),page=q('.page')
  page.style.backgroundColor=({paper:'#f6f5ee',white:'#fcfcfb',mint:'#e6efe9',wood:'#e7d8c5',gradient:'#f4eee5'})[s.bg]||'#f6f5ee'
  page.style.backgroundImage=s.bg==='gradient'?'linear-gradient(140deg,#dbeae0,#faf5e7 50%,#efe2d7)':s.bg==='wood'?'repeating-linear-gradient(2deg,#a0633510 0px,transparent 4px,transparent 11px)':s.bg==='photo'&&cache.get('wall')?'linear-gradient(#fff9,#fff9),url('+cache.get('wall')+')':'none'
  wrap.innerHTML='<div class="row between"><div class="row"><span class="seal">墨</span><div><b class="brand">墨页 · 卷架</b><br><small>MOYE　2.2</small></div></div><div class="row">'+(real?btn('home','旧书架'):btn('file','＋ 导入','primary'))+btn('settings','外观')+'</div></div>'+
  '<section class="hero"><div class="row between"><h1>'+h(groupLabel())+'</h1>'+btn('album',scope.startsWith('a')?'编辑合订本':'＋ 合订本','bare')+'</div><div class="row between"><span class="dim">'+all.length+' 本 · '+all.filter(b=>b.done).length+' 本读完</span>'+(scope?btn('scope','← 全部藏书','bare'):btn('reading','阅读偏好','bare'))+'</div></section>'+
  (!scope&&folders.length?'<div class="folders">'+folders.map(f=>folderHTML(f,s)).join('')+'</div>':'')+
  '<div class="row"><input id="search" class="grow" type="text" placeholder="搜索书名、作者或卷数" value="'+h(term)+'">'+(scope?btn('sort','卷序'):btn('resume','继续阅读'))+'</div>'+
  '<div class="pills">'+Object.keys(modes).map(k=>btn('mode',modes[k],s.mode===k?'on':'',k)).join('')+'</div><div class="audit"></div><div class="grid"></div>'+
  (!real?'<p class="dim">独立体验版 · 仅在本机处理。导入的书只在本次打开期间可用。'+(db?'设置和封面保存在本浏览器。':'此环境仅临时保存设置。')+'</p>':'')
  q('#search').oninput=e=>{term=e.target.value;grid()}
  grid()
 }
 function grid(){
  if(!q('.grid'))return
  const s=getStyle(),el=q('.grid');el.className='grid '+s.mode+(s.ratio==='auto'?' natural':'')
  vars(el,s,el.clientWidth)
  list=all.filter(b=>[b.title,b.author,parsed(b).series,parsed(b).label,parsed(b).sub].join(' ').toLowerCase().includes(term.trim().toLowerCase()))
  const series=new Set(all.map(b=>parsed(b).series))
  const report=E.audit(all.map(parsed)),notes=[report.gaps.length?'可能缺卷 '+report.gaps.join('、'):'',report.duplicates.length?'可能重复 '+report.duplicates.join('、'):''].filter(Boolean)
  q('.audit').innerHTML=scope&&series.size===1&&notes.length?'<p class="hint">'+h(notes.join('　'))+'</p>':''
  el.innerHTML=list.map((b,i)=>{
   const p=parsed(b),pr=progress(b),short=s.short&&scope&&series.size===1&&p.label
   return '<div class="book"><button class="open" data-a="open" data-v="'+i+'" title="'+h(b.title)+'" aria-label="'+h(b.title)+'">'+pic(b,s)+'<span class="cap"><span class="meta">'+(s.lines?'<span class="title">'+h(short?p.sub||p.label:p.series)+'</span>':'')+(s.mode==='list'?'<span class="sub">'+h(b.author||'本地书籍')+' · '+b.chapters.length+' 章</span>':'')+(!short&&p.sub?'<span class="sub">'+h(p.sub)+'</span>':'')+'</span>'+(s.progress==='off'?'':'<span class="progress">'+(s.progress!=='number'?'<span class="bar"><i style="width:'+pr+'%"></i></span>':'')+(s.progress!=='bar'?pr+'%':'')+'</span>')+'</span></button>'+btn('info','•••','bare more',i)+'</div>'
  }).join('')||'<div class="empty">暂时没有匹配的书籍</div>'
  qa('.book').forEach(el=>{const o=el.querySelector('.open'),m=el.querySelector('.more');m.setAttribute('aria-label','编辑 '+o.title);})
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
 function font(el,r){
  Object.assign(el.style,{fontFamily:r.font==='kai'?'KaiTi,STKaiti,serif':r.font,fontSize:r.size+'px',lineHeight:r.line,fontWeight:r.weight,letterSpacing:r.space+'px',paddingInline:r.margin+'px'})
  for(const p of el.querySelectorAll('p')){p.style.textIndent=r.indent+'em';p.style.marginBottom=r.paragraph+'em'}
 }
 function reading(){
  draft={...readDefaults,...state.read}
  panel('阅读偏好','<div class="sample"><p>月光洒在静静的海面，远方的灯塔亮了起来。</p><p>他翻开下一卷。</p></div>'+fields(draft,[['font','字体',{serif:'宋体 / 衬线',kai:'楷体（需系统支持）','sans-serif':'黑体 / 无衬线'}],['size','字号',14,36],['weight','字重',300,800,100],['line','行距',1.2,2.6,.1],['space','字距',0,5,.25],['indent','首行缩进',0,4,.5],['paragraph','段间距',0,2,.1],['margin','页边距',8,54,2],['paper','纸张',{cream:'米色',mint:'豆绿',white:'纯白',dark:'夜间'}],['header','显示卷章','check'],['foot','阅读进度','check'],['flip','翻页手势',{both:'点按与横滑',tap:'仅点按',swipe:'仅横滑',none:'仅滚动'}],['left','左区结束 %',10,42],['right','右区开始 %',58,90]])+'<small>适用于卷架文字阅读，中央区域显示菜单。</small>'+btn('readSave','应用排版','primary'))
  bind(draft,()=>font(q('.sample'),draft));font(q('.sample'),draft)
 }
 function album(){
  const a=state.albums[key(scope)],selected=new Set(a?.ids||all.filter(b=>term&&list.includes(b)).map(b=>b.id))
  panel(a?'编辑合订本':'创建合订本','<input type="text" id="albumTitle" maxlength="48" placeholder="合订本名称" value="'+h(a?.name||'')+'"><small>只保存引用，不会移动、删除或复制原书。可在卷序中手动调整。</small><input type="text" placeholder="筛选书名" id="filter">'+library.map((b,i)=>'<label class="choice"><input type="checkbox" value="'+i+'" '+(selected.has(b.id)?'checked':'')+'> '+h(b.title)+'</label>').join('')+'<div class="row">'+(a?btn('dissolve','解散合订本'):'')+btn('albumSave','保存','primary grow')+'</div>')
  q('#filter').oninput=e=>qa('.choice').forEach(el=>el.hidden=!el.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase()))
 }
 let ordering
 function sortPanel(){
  panel('调整卷序','<small>仅影响本卷架，不更改原书和原分组。</small>'+ordering.map((b,i)=>'<div class="row"><span class="grow">'+h(b.title)+'</span>'+btn('up','↑','',i)+btn('down','↓','',i)+'</div>').join('')+'<div class="row">'+btn('auto','按卷数排序')+btn('orderSave','保存顺序','primary')+'</div>')
 }
 function info(b){
  editing=b;const p=parsed(b)
  panel('管理书籍','<div class="row"><div style="width:90px"><img width="90" alt="" src="'+h(cover(b,{guard:'free'}).src)+'"></div><div class="grow"><b>'+h(b.title)+'</b><p class="dim">'+h(b.author||'本地书籍')+' · '+b.chapters.length+' 章</p></div></div><div class="row">'+btn('gallery','插图与封面')+btn('upload','从相册选择')+btn('resetCover','恢复封面')+'</div>'+
  '<label>系列名<input type="text" id="series" maxlength="150" value="'+h(p.series)+'"></label><label>卷数角标<input type="text" id="label" maxlength="22" value="'+h(p.label)+'"></label><label>副标题<input type="text" id="sub" maxlength="160" value="'+h(p.sub)+'"></label>'+
  '<div class="row">'+btn('metadata','保存书名','primary')+btn('boundaries','分卷管理')+btn('resetMeta','恢复识别')+'</div>'+
  (real?btn('native','用原阅读器打开（含图文）'):'')+'<small>更名、换封面均只影响卷架。打开插图可能涉及尚未读到的内容。</small>')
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
 async function galleryFor(b){
  if(b.gallery)return b.gallery
  if(!/epub/i.test(b.format||b.original?.type||''))return []
  const f=await original(b);if(!f)return []
  const {gallery,chapters}=await A.epub(f,false)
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
    if(cache.has(b.id)||artCache.has(b.id)||!/epub/i.test(b.format))continue
    artCache.set(b.id,true)
    try{
     const arr=await galleryFor(b),src=await pick(b,arr)
     if(src&&!cache.has(b.id)){
      await savePhoto(b.id,src)
      if(!dlg().open&&!current&&q('.grid'))grid()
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
  panel('插图画廊','<p class="dim">选择插图后可预览高清原图、裁剪或设为分卷封面。</p>'+
   (images.length?'<select id="volumeFilter"><option value="-1">全部插图 · '+images.length+'</option>'+cs.map((c,i)=>'<option value="'+i+'">'+h(c.label)+'</option>').join('')+'</select><div class="gallery"></div>'+btn('morePics','加载更多'):'<p>未找到可读取的插图。可以手选图片，旧版纯文本书也可从原书架重新导入带资源的 EPUB。</p>')+btn('upload','从相册选择'))
  if(images.length){
   let items,offset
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
  const pos={chapter:b.chapter,ratio:b.ratio,done:!!b.done,lastRead:b.lastRead}
  if(real)host.save(b).catch(()=>msg('进度保存失败'))
  else attrs(b,{position:pos})
 }
 function track(){
  clearTimeout(saveTimer)
  if(!current||loading)return
  const el=scroll(),span=el.scrollHeight-el.clientHeight
  current.ratio=span>0?Math.min(1,Math.max(0,el.scrollTop/span)):0
  footer();saveTimer=setTimeout(()=>{if(current&&!loading)record(current)},240)
 }
 function footer(){
  if(!current)return
  const b=current,loc=E.locate(cuts(b),b.chapter,b.chapters.length,b.ratio),p=parsed(b)
  q('#nowVol').textContent=loc.cut?.label||p.label||'正文'
  q('#nowChapter').textContent=b.chapters[b.chapter].title
  q('#nowVol').title=b.title
  q('#nowPro').textContent=(loc.cut?'本卷 '+loc.percent+'% · ':'')+'全书 '+progress(b)+'%'
  q('#nowNum').textContent=(b.chapter+1)+' / '+b.chapters.length+' 节'
 }
 function paper(){
  const r=state.read,reader=q('.reader'),c=scroll()
  reader.style.background=({white:'#fff',mint:'#e0ebdf',cream:'#f6f1e3',dark:'#1f2826'})[r.paper]
  reader.style.color=r.paper==='dark'?'#c6ceca':'#352e24'
  reader.querySelector('header').hidden=!r.header
  reader.querySelector('footer').hidden=!r.foot
  c.style.gridRow='2';reader.querySelector('footer').style.gridRow='3'
  font(c,r)
 }
 async function open(b,i=b.chapter||0,ratio=b.ratio||0){
  if(!b)return
  if(i<0){msg('已经是第一节');return}
  if(i>=b.chapters.length){endBook();return}
  if(current&&!loading)record(current)
  clearTimeout(saveTimer);const ticket=++epoch;loading=true
  const c=scroll()
  let result
  try{result=real?await host.text(b,i):b.chapters[i]}catch(e){if(ticket===epoch){loading=false;msg('无法读取本章，已保留原进度')}return}
  if(ticket!==epoch)return
  current=b;b.chapter=i;b.ratio=ratio;b.lastRead=Date.now()
  q('.page').hidden=true;q('.reader').hidden=false;q('.rail').hidden=true
  c.innerHTML='<h2>'+h(result.title||b.chapters[i].title)+'</h2>'+String(result.text||'').split(/\r?\n/).filter(x=>x.trim()).map(x=>'<p>'+h(x.trim())+'</p>').join('')+'<div class="row between" style="margin:25px 0">'+btn('prev','上一节')+btn('next',i+1===b.chapters.length?'读完此书':'下一节')+'</div>'
  paper();footer()
  requestAnimationFrame(()=>{if(ticket!==epoch)return;c.scrollTop=ratio*Math.max(0,c.scrollHeight-c.clientHeight);loading=false;record(b)})
 }
 function endBook(){
  const b=current;if(!b)return
  const next=sequence[sequence.indexOf(b)+1]
  panel('读到末尾了','<p>'+h(b.title)+'</p>'+(next?'<p class="dim">下一本 · '+h(next.title)+'</p>'+btn('continue','标为读完并继续下一本','primary'):'')+btn('done','标为读完并返回书架')+btn('back','返回书架'))
 }
 function back(){
  epoch++;clearTimeout(saveTimer);if(current)record(current);current=null;loading=false
  q('.page').hidden=false;q('.reader').hidden=true;scroll().replaceChildren();draw()
 }
 function turn(dir){
  if(!current||loading)return
  const c=scroll(),max=c.scrollHeight-c.clientHeight
  if(dir===1&&c.scrollTop>=max-2)return open(current,current.chapter+1,0)
  if(dir===-1&&c.scrollTop<2)return open(current,current.chapter-1,1)
  c.scrollTop+=dir*Math.max(24,c.clientHeight-state.read.size*state.read.line*1.5)
 }
 let tocPage=0
 function toc(){
  const b=current,cs=cuts(b),pages=Math.ceil(b.chapters.length/80)
  panel('卷章目录','<b>'+h(b.title)+'</b><small>点击卷名展开。长目录每页最多展示 80 节。</small>'+
  '<div class="row">'+btn('tocPrev','上一页')+'<span class="grow">'+(tocPage+1)+' / '+pages+'</span>'+btn('tocNext','下一页')+'</div>'+
  '<div class="row"><input class="grow" id="jumpInput" type="number" min="1" max="'+b.chapters.length+'" placeholder="章节序号">'+btn('jump','跳转')+'</div><select id="jumpCut"><option value="">跳到卷首</option>'+cs.map(c=>'<option value="'+c.i+'">'+h(c.label+' '+(c.name||''))+'</option>').join('')+'</select><div id="toc"></div>')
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
  let start,touched=false
  c.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null;touched=false},{passive:true})
  c.addEventListener('touchend',e=>{
   if(!start||e.target.closest('button')||window.getSelection()?.toString())return
   const x=e.changedTouches[0].clientX-start.clientX,y=e.changedTouches[0].clientY-start.clientY
   if(Math.abs(x)>55&&Math.abs(y)<Math.abs(x)*.52&&['swipe','both'].includes(state.read.flip)){touched=true;turn(x<0?1:-1)}
   start=null
  },{passive:true})
  c.ontouchcancel=()=>start=null
  c.onclick=e=>{
   if(touched){touched=false;return}
   if(e.target.closest('button')||window.getSelection()?.toString())return
   const frame=c.getBoundingClientRect(),x=(e.clientX-frame.left)/frame.width*100
   if(q('.rail').hidden&&['both','tap'].includes(state.read.flip)){
    if(x<state.read.left)return turn(-1)
    if(x>state.read.right)return turn(1)
   }
   q('.rail').hidden=!q('.rail').hidden
  }
  let pinch,hold
  const page=q('.page'),dist=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)
  page.addEventListener('touchstart',e=>{
   clearTimeout(hold)
   if(e.touches.length===2&&e.target.closest('.grid')&&getStyle().mode!=='list'){pinch=dist(e);e.preventDefault();return}
   let el=e.target.closest('.open')
   if(el&&e.touches.length===1)hold=setTimeout(()=>{if(!dlg().open)info(list[+el.dataset.v])},550)
  },{passive:false})
  page.addEventListener('touchmove',e=>{clearTimeout(hold);if(pinch&&e.touches.length===2){
   e.preventDefault();const d=dist(e);if(Math.abs(d-pinch)>38){
    const n=Number(q('.grid').dataset.cols);setStyle({...getStyle(),cols:Math.max(2,Math.min(7,n+(d>pinch?-1:1)))});pinch=d
   }
  }},{passive:false})
  page.ontouchend=page.ontouchcancel=()=>{clearTimeout(hold);pinch=0}
  page.oncontextmenu=e=>{const o=e.target.closest('.open');if(o){e.preventDefault();clearTimeout(hold);info(list[+o.dataset.v])}}
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&current)record(current)})
  window.addEventListener('pagehide',()=>{if(current)record(current)})
  window.addEventListener('resize',()=>{if(!current&&!mount.hidden&&q('.grid'))grid()})
 }

 async function act(a,v,el){
  const b=list[Number(v)],j=Number(v),val=id=>q('#'+id).value.trim()
  switch(a){
   case 'cancel':dlg().close();break
   case 'file':chooseFile('.txt,.epub',importLocal,true);break
   case 'home':epoch++;loading=false;mount.hidden=true;document.body.style.overflow=before;host.home();break
   case 'scope':scope=v;term='';draw();q('.page').scrollTop=0;break
   case 'mode':setStyle({...getStyle(),mode:v,cols:0});break
   case 'info':info(b);break
   case 'album':album();break
   case 'albumSave':{
    const name=val('albumTitle'),ids=qa('.choice input:checked').map(i=>library[+i.value].id)
    if(!name||!ids.length){msg('请输入名称并选择书籍');break}
    scope=scope.startsWith('a')?scope:'a'+Date.now()
    state.albums[key(scope)]={id:scope,name,ids};term='';persist();dlg().close();draw();break
   }
   case 'dissolve':panel('确认解散合订本？','仅移除合订关系，原书与进度不变。'+btn('confirmDissolve','确认解散'));break
   case 'confirmDissolve':delete state.albums[key(scope)];delete state.order[key(scope)];delete state.by[key(scope)];scope='';persist();dlg().close();draw();break
   case 'sort':ordering=all.slice();sortPanel();break
   case 'up':case 'down':{
    let n=j+(a==='up'?-1:1)
    if(n>=0&&n<ordering.length){const t=dlg().scrollTop;[ordering[j],ordering[n]]=[ordering[n],ordering[j]];sortPanel();dlg().scrollTop=t}
    break
   }
   case 'auto':delete state.order[key(scope)];persist();dlg().close();draw();break
   case 'orderSave':state.order[key(scope)]=ordering.map(b=>b.id);persist();dlg().close();draw();break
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
    await savePhoto(id,a==='crop'?q('canvas').toDataURL('image/jpeg',.88):thumb(photo,420))
    dlg().close();draw();msg('封面已保存');break
   }
   case 'resetCover':{
    const id=editing.id
    for(const k of [...cache.keys()])if(k===id||k.startsWith(id+'#'))await savePhoto(k,null)
    artCache.delete(id);dlg().close();draw();autoArt();break
   }
   case 'folderPic':chooseFile('image/*',file=>crop(file,'folder:'+scope));break
   case 'folderClear':await savePhoto('folder:'+scope,null);dlg().close();draw();break
   case 'wall':chooseFile('image/*',async file=>{const im=await decode(file);await savePhoto('wall',paint(im,document.createElement('canvas'),900,1350));settings({...draft,bg:'photo'})});break
   case 'reading':reading();break
   case 'readSave':{
    const r=current?.ratio||0
    state.read={...draft};persist();dlg().close();if(current){paper();scroll().scrollTop=r*Math.max(0,scroll().scrollHeight-scroll().clientHeight)}break
   }
   case 'resume':case 'open':{
    const book=a==='resume'?all.slice().sort((a,b)=>(b.lastRead||0)-(a.lastRead||0))[0]:b
    if(!book){msg('书架为空');break}
    sequence=scope.startsWith('a')?all.slice():all.filter(t=>parsed(t).series===parsed(book).series)
    await open(book);break
   }
   case 'back':if(dlg().open)dlg().close();back();break
   case 'prev':case 'next':if(!loading)await open(current,current.chapter+(a==='next'?1:-1),0);break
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
 root.innerHTML='<style>'+STYLE+'</style><main class="page"><div class="wrap"></div></main><section class="reader" hidden><header>'+btn('back','返回')+'<b id="nowVol"></b><span id="nowChapter" class="grow ellipsis"></span>'+btn('toc','目录')+'</header><article class="chapter"></article><footer><span id="nowPro"></span><span id="nowNum"></span>'+btn('reading','排版')+'</footer><div class="row rail" hidden>'+btn('back','书架')+btn('prev','上一节')+btn('toc','目录')+btn('reading','排版')+btn('next','下一节')+'</div></section><dialog></dialog>'
 root.addEventListener('click',e=>{
  const el=e.target.closest('[data-a]')
  if(!el||el.disabled||dlg().open&&!dlg().contains(el))return
  act(el.dataset.a,el.dataset.v,el).catch(err=>msg(err.message||'操作失败'))
 })
 root.addEventListener('keydown',e=>e.stopPropagation())
 gestures()
 async function show(){
  if(!ready){await booted}
  mount.hidden=false;document.body.style.overflow='hidden';draw();autoArt()
 }
 if(real){mount.hidden=true;host.install(show,()=>{if(mount.hidden)return false;if(!current&&loading){epoch++;loading=false}const zoom=qa('dialog[open]').find(x=>x!==dlg());if(zoom)zoom.close();else if(dlg().open)dlg().close();else if(current)back();else if(scope){scope='';term='';draw()}else act('home');return true})}
 async function boot(){
  try{
   db=await localDB()
   const saved=await storeDB('state')
   if(saved)state={...fresh(),...saved}
   const tx=db.transaction('data'),request=tx.objectStore('data').openCursor()
   await new Promise((ok,bad)=>{request.onsuccess=()=>{const cur=request.result;if(!cur)return ok();if(String(cur.key).startsWith('img:'))cache.set(cur.key.slice(4),cur.value);cur.continue()};request.onerror=()=>bad(request.error)})
  }catch{}
  if(!real){
   const demo=['越过群山去看海 第一卷 风来','越过群山去看海 第二卷 车站','越过群山去看海 第三卷 远灯','越过群山去看海 第五卷 星河','雾港手记 上册','雾港手记 下册','浮岛往事 合集','行星旅店 Vol.7.5','月台上的信 外传']
   library=demo.map((title,i)=>{
    const chapters=Array.from({length:12},(_,k)=>({title:i===6&&k%4===0?'第'+(k/4+1)+'卷 '+['潮汐','云层','灯塔'][k/4]:'第'+(k+1)+'章 归途',text:['车票的背面印着一张很小的地图。沿着蓝线一直走，可以从镇上的钟楼走到海边。','她在这里等了两个夏天。海风吹过站台，那列每天只来一次的火车，终于带着熟悉的汽笛声进了站。','“你还记得那座白色灯塔吗？”','她点了点头，把一直攥在手里的两张车票分给他一张。'].join('\n')+'\n\n墨页 · 试读片段'}))
    const id='demo-'+i
    return {id,title,chapters,author:'墨页试读',groupId:i<4?'越过群山去看海':i<6?'雾港手记':'短篇与合集',chapter:i===6?4:i===1?3:0,ratio:0,done:i===0,lastRead:i===1?99:0,...meta({id}).position}
   })
  }
  ready=true;if(!real)show()
 }
 const booted=boot().catch(e=>msg(e.message))
}

const host22={
 books:()=>books,groups:()=>groups,text:(b,i)=>getTextChapter(b,i),
 save:async b=>{if(!books.includes(b))return;await saveState(b)},
 native:b=>openBook(b.id),home:()=>render(),
 install(show,back){
  const btn=document.createElement('button')
  btn.id='moyeVolumeShelf';btn.textContent='卷架 2.2';btn.type='button'
  btn.style.cssText='position:fixed;right:18px;bottom:calc(88px + env(safe-area-inset-bottom));background:#185c4b;color:white;border:1px solid #ffffff55;box-shadow:0 4px 14px #21453532;border-radius:24px;z-index:88;padding:12px 17px;font-weight:600'
  const update=()=>{btn.hidden=!!active||!document.querySelector('#bookGrid')||document.getElementById('dialog')?.open}
  btn.onclick=()=>{if(!active)show()}
  document.body.append(btn);update()
  const observer=new MutationObserver(update)
  observer.observe(document.getElementById('main'),{childList:true,subtree:true})
  observer.observe(document.getElementById('reader'),{attributes:true,attributeFilter:['hidden']})
  observer.observe(document.getElementById('dialog'),{attributes:true,attributeFilter:['open']})
  window.moyeVolumeBack=back
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&back()){e.preventDefault();e.stopImmediatePropagation()}},true)
 }
}
start(host22);
})();