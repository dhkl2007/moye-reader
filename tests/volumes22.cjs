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
function check(E,A){
 let total=0;const eq=(x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error([JSON.stringify(x),JSON.stringify(y)].join(' ≠ '));total++}
 for(const [title,v] of [['远山 第十二卷（下）.epub','第12卷 · 下'],['远山 第十二卷（上）.epub','第12卷 · 上'],['远山 Vol. 7.5','第7.5卷'],['远山 02','第2卷'],['远山 Ⅲ','第3卷'],['远山 第１２册','第12卷'],['远山 外传','外传'],['远山 下册','下册'],['三体',''],['1984',''],['第十章 风雪',''],['远山 第三部分',''],['远山 第100卷','第100卷'],['远山 Volume 3','第3卷']])eq(E.parse(title).label,v)
 eq(E.parse('长书名 第十二卷（下） 帝国来袭篇').sub,'帝国来袭篇')
 const ch=A.txt('第一卷 甲\n第一章 雨\n第一段\n第二章 月\n正文\n第二卷 乙\n第三章 山\n正文'),c=E.scan(ch)
 eq(c.map(x=>x.i),[0,3]);eq(E.locate(c,3,ch.length).cut.label,'第2卷');eq(E.locate(c,2,ch.length,.25).percent,75)
 eq(E.scan(['第一章','第二章','第三章','第一章'].map(title=>({title}))).map(x=>x.source),['推测','推测'])
 eq(E.scan([{title:'第一章'},{title:'第二章'}]),[])
 eq(E.audit(['云 01','云 02','云 05','云 05','云 7.5'].map(E.parse)),{gaps:['3–4'],duplicates:['第5卷']})
 eq(E.audit(['云 第三卷 上册','云 第三卷 下册'].map(E.parse)).duplicates,[])
 eq(A.resolve('OEBPS/Text/a.xhtml','../Images/b.jpg'),'OEBPS/Images/b.jpg');eq(A.resolve('a','https://any.invalid/a.png'),'')
 eq(A.txt('一段正文')[0].text,'一段正文')
 eq(A.txt('第一章 长文\n'+'字'.repeat(50000)+'\n第二章 结束\n正文').length,2)
 return total
}
console.log('PASS',check(engine(),archiveSupport()))