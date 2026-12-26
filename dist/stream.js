'use strict';
// Pass one records only candidate headings, not the text. Pass two emits bounded batches.
globalThis.MoyeStream=(()=>{
 const block=512*1024;
 async function scan(file,encoding,visit,progress,hash){
  const decoder=new TextDecoder(encoding,{fatal:encoding==='utf-8'});
  let tail='',num=0;
  const line=t=>visit(t,num++);
  for(let off=0;off<file.size;off+=block){
   const bytes=new Uint8Array(await file.slice(off,off+block).arrayBuffer());
   if(hash)for(let j=0;j<bytes.length;j++){
    hash.a=Math.imul(hash.a^bytes[j],16777619);hash.b=Math.imul(hash.b,33)^bytes[j];
   }
   const end=off+bytes.length===file.size;
   const text=tail+decoder.decode(bytes,{stream:!end});
   let i=0;
   for(let j=0;j<text.length;j++){
    const c=text.charCodeAt(j);
    if(c!==10&&c!==13)continue;
    if(c===13&&j===text.length-1&&!end)break;
    line(text.slice(i,j));if(c===13&&text[j+1]==='\n')j++;i=j+1;
   }
   tail=text.slice(i);
   while(tail.length>64000){
    let n=60000;if(/[\uD800-\uDBFF]/.test(tail[n-1]))n--;
    line(tail.slice(0,n));tail=tail.slice(n);
   }
   if(end)line(tail);
   await progress((off+bytes.length)/file.size);
  }
 }
 async function index(file,enc,progress){
  const hash={a:2166136261,b:5381},heads=[],last=new Map();
  let words=0,blank=true,weak=0,run=0;
  function visit(t,i){
   const trimmed=t.trim(),h=trimmed&&t.length<=140&&MoyeChapters.candidate(t);
   if(h){
    if(heads.length>=80000)throw Error('标题数量超过 8 万，请拆分文件');
    if(words)run++;
    const key=h.title.normalize('NFKC').replace(/[.·…]{2,}\s*\d+$/,'').trim();
    last.set(key,i);heads.push({...h,i,run,key,blank,words:0});
    if(!h.strong)weak++;
    words=0;
   }else if(trimmed){words+=trimmed.length;if(heads.length)heads[heads.length-1].words=words}
   blank=!trimmed;
  }
  await scan(file,enc,visit,progress,hash);
  const runs=new Map();for(const h of heads)runs.set(h.run,1+(runs.get(h.run)||0));
  const valid=heads.filter(h=>(h.strong||weak>=3&&h.blank&&h.words>=60)&&!(runs.get(h.run)>=3&&last.get(h.key)>h.i));
  const id='txt-'+[hash.a,hash.b].map(n=>(n>>>0).toString(16).padStart(8,'0')).join('')+'-'+file.size;
  return {id,valid};
 }
 async function parse(file,mode,send,progress=()=>{}){
  if(file.size>100*1024*1024)throw Error('TXT 不能超过 100 MiB');
  const [a,b]=new Uint8Array(await file.slice(0,2).arrayBuffer());
  let enc=a===255&&b===254?'utf-16le':a===254&&b===255?'utf-16be':'utf-8',info;
  try{info=await index(file,enc,p=>progress(p*45))}catch(e){
   if(enc!=='utf-8'||!(e instanceof TypeError))throw e;
   enc='gb18030';info=await index(file,enc,p=>progress(p*45));
  }
  const {id,valid}=info,depth=MoyeChapters.threshold(valid,mode,true);
  const heads=new Map(valid.filter(h=>h.level<=depth).map(h=>[h.i,h]));
  let title=heads.size?'正文 / 前言':'正文',level=1,body='',part=0,batch=[],count=0,hasTitle=false;
  function flush(){
   for(const c of MoyeChapters.splitLong(title,body,level)){
    if(part){c.title=title+' · 续 '+(part+1);c.continuation=true}
    part++;batch.push(c);if(++count>90000)throw Error('章节过多，请拆分文件');
   }
   body='';
  }
  function visit(t,i){
   const h=heads.get(i);
   if(h){
    if(hasTitle&&!part&&!body.trim())body=title+'\n';
    else{flush();body=''}
    title=h.title;level=h.level;hasTitle=true;part=0;return;
   }
   if(body.length+t.length>24000)flush();
   if(t.trim())body+=t+'\n';
  }
  await scan(file,enc,visit,async p=>{
   if(batch.length){await send(batch);batch=[]}
   progress(45+p*55);
  });
  if(hasTitle&&!part&&!body.trim())body=title;
  flush();if(batch.length)await send(batch);
  if(!count)throw Error('文件中没有可阅读的文字');
  return {id,title:file.name.replace(/\.[^.]+$/,''),author:'本地导入',format:'TXT',parserVersion:4,splitMode:mode,sourceBytes:file.size,encoding:enc};
 }
 return {parse};
})();

