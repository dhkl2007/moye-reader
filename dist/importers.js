/* Text extraction for chapter mode; original source retained for isolated rich rendering. */
'use strict';
globalThis.MoyeImport = (() => {
  const formats = {txt:'TXT',epub:'EPUB',md:'Markdown',markdown:'Markdown',html:'HTML',htm:'HTML',xhtml:'HTML'};
  class ImportError extends Error {}
  const fail = message => { throw new ImportError(message); };
  const tags = (root,name) => Array.from(root.getElementsByTagNameNS('*',name));
  const clean = text => text.replace(/\u00a0/g,' ').replace(/[\t ]+/g,' ').replace(/ *\n */g,'\n').trim();
  function decode(buffer) {
    const b=new Uint8Array(buffer);
    if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le').decode(b);
    if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be').decode(b);
    try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('gb18030').decode(b)}
  }
  function xml(text,label) {
    // No DTD/entity expansion. Ordinary EPUB DOCTYPE declarations are stripped.
    if(/<!ENTITY\b/i.test(text))fail(label+' 包含不支持的实体声明');
    text=text.replace(/<!DOCTYPE[^>]*(?:\[[\s\S]*?\]\s*)?>/gi,'');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    if(tags(doc,'parsererror').length)fail(label+' 格式损坏');return doc;
  }
  function resolvePath(base,href) {
    href=String(href||'').split('#')[0].split('?')[0];
    try{href=decodeURIComponent(href)}catch{fail('EPUB 中的章节路径无效')}
    if(!href)return base;
    if(/^(?:[a-z][a-z\d+.-]*:|\/|\\)/i.test(href)||href.includes('\\'))fail('EPUB 引用了外部或无效章节路径');
    const parts=(base.includes('/')?base.slice(0,base.lastIndexOf('/')+1):'').split('/').filter(Boolean);
    for(const p of href.split('/')){if(p==='..'){if(!parts.length)fail('EPUB 章节路径超出书籍范围');parts.pop()}else if(p&&p!=='.')parts.push(p)}
    return parts.join('/');
  }
  function extractHTML(text) {
    const template=document.createElement('template');template.innerHTML=text;
    const root=template.content,title=clean(root.querySelector('title')?.textContent||'');
    root.querySelectorAll('script,style,iframe,frame,object,embed,svg,math,template,noscript,nav,head,title,link,meta,form,[hidden],[aria-hidden="true"]').forEach(n=>n.remove());
    const blocks=[],anchors=new Map();let pieces=[],protectedText=false;
    const flush=()=>{const text=clean(pieces.join(''));if(text)blocks.push({text,protected:protectedText});pieces=[];protectedText=false};
    const blockTags=new Set(['p','div','section','article','blockquote','li','ul','ol','pre','table','tr','dl','dt','dd','header','footer','hr']);
    function walk(node,insideQuote=false){
      if(node.nodeType===3){pieces.push(node.textContent);protectedText=protectedText||insideQuote;return}
      if(node.nodeType!==1&&node.nodeType!==11)return;
      const name=node.localName?.toLowerCase();
      if(node.nodeType===1){const id=node.getAttribute('id')||node.getAttribute('name')||node.getAttribute('xml:id');if(id){flush();if(!anchors.has(id))anchors.set(id,blocks.length)}}
      if(/^h[1-6]$/.test(name)){flush();const text=clean(node.textContent);if(text)blocks.push({text,heading:!insideQuote,protected:insideQuote,level:Number(name[1])});return}
      if(name==='br'){pieces.push('\n');return}
      if(name==='img'){const alt=node.getAttribute('alt');if(alt)pieces.push('\n[插图：'+alt+']\n');return}
      if(blockTags.has(name))flush();
      for(const child of node.childNodes)walk(child,insideQuote||['blockquote','pre','code','li','td','th'].includes(name));
      if(blockTags.has(name))flush();
    }
    walk(root);flush();return {title,blocks,anchors};
  }
  function html(text,fallback='正文',mode='auto',references=[]) {
    const extracted=extractHTML(text),{blocks,anchors}=extracted;
    const first=blocks.find(b=>b.heading)?.text;let resolved=0;
    if(references.length){
      const cuts=new Map();
      for(const ref of references){const index=ref.fragment?anchors.get(ref.fragment):0;if(index===undefined||index>=blocks.length)continue;resolved++;const old=cuts.get(index);if(!old||ref.level>old.level)cuts.set(index,ref)}
      if(cuts.size){
        const annotated=[];
        for(let i=0;i<blocks.length;i++){
          const ref=cuts.get(i),b=blocks[i];
          if(ref)annotated.push({text:ref.label,heading:true,level:ref.level});
          // Keep untargeted headings inside the current TOC chapter. Matching heading text is not repeated.
          if(!ref||clean(b.text)!==clean(ref.label))annotated.push({...b,heading:false});
        }
        return {title:extracted.title||first,chapters:MoyeChapters.assemble(annotated,fallback,mode),tocResolved:resolved};
      }
    }
    if(blocks.some(b=>b.heading))return {title:extracted.title||first,chapters:MoyeChapters.assemble(blocks,fallback,mode),tocResolved:0};
    const protectedLines=new Set();let lineIndex=0;for(const b of blocks){const count=b.text.split('\n').length;if(b.protected)for(let i=0;i<count;i++)protectedLines.add(lineIndex+i);lineIndex+=count+1}const chapters=MoyeChapters.plain(blocks.map(b=>b.text).join('\n\n'),mode,protectedLines);
    if(chapters.length===1&&chapters[0].title==='正文')chapters[0].title=fallback;
    return {title:extracted.title,chapters,tocResolved:0};
  }
  function markdown(text,fallback,mode='auto') {
    const tokens=marked.lexer(text.replace(/^\uFEFF/,''),{gfm:true}),blocks=[];
    const decodeEntity=s=>{const t=document.createElement('textarea');t.innerHTML=s;return t.value};
    function inline(tokens){return (tokens||[]).map(t=>{
      if(t.type==='br')return '\n';if(t.type==='image')return t.text?'[插图：'+t.text+']':'';
      if(t.type==='html')return '';if(t.tokens)return inline(t.tokens);return t.type==='codespan'?t.text:decodeEntity(t.text||'');
    }).join('')}
    function walk(tokens,nested=false){for(const t of tokens){
      if(t.type==='heading')blocks.push({text:inline(t.tokens),heading:!nested,level:t.depth});
      else if(t.type==='paragraph'||t.type==='text')blocks.push({text:t.tokens?inline(t.tokens):t.text});
      else if(t.type==='code')blocks.push({text:t.text});
      else if(t.type==='blockquote')walk(t.tokens,true);
      else if(t.type==='list')for(const item of t.items)walk(item.tokens,true);
      else if(t.type==='table'){blocks.push({text:t.header.map(c=>inline(c.tokens)).join(' | ')});for(const row of t.rows)blocks.push({text:row.map(c=>inline(c.tokens)).join(' | ')})}
      else if(t.type==='html'){const extracted=extractHTML(t.text);blocks.push(...extracted.blocks.map(b=>({...b,heading:false})))}
    }}
    walk(tokens);const title=blocks.find(b=>b.heading)?.text||fallback;
    // Markdown code/list/quote blocks must never be reclassified as inferred chapter titles.
    return {title,chapters:MoyeChapters.assemble(blocks,fallback,mode)};
  }
  function readZipText(entry,budget,limit=8*1024*1024) {
    if(!entry)fail('EPUB 缺少章节或必要文件');
    return new Promise((resolve,reject)=>{
      const chunks=[];let bytes=0,stopped=false;
      const stream=entry.internalStream('uint8array');
      stream.on('data',chunk=>{
        if(stopped)return;bytes+=chunk.length;budget.bytes+=chunk.length;
        if(bytes>limit||budget.bytes>40*1024*1024){stopped=true;stream.pause();reject(new ImportError('EPUB 解压后的文本过大（单文件 8 MB，累计 40 MB）'));return}
        chunks.push(chunk);
      }).on('error',()=>{if(!stopped){stopped=true;reject(new ImportError('EPUB 压缩内容损坏或已加密'))}}).on('end',()=>{
        if(stopped)return;const all=new Uint8Array(bytes);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.length}resolve(decode(all));
      }).resume();
    });
  }
  async function epub(buffer,fallback,mode='auto') {
    let zip;try{zip=await JSZip.loadAsync(buffer)}catch{fail('无法打开 EPUB：文件损坏、加密或不是 EPUB 文件')}
    if(Object.keys(zip.files).length>15000)fail('EPUB 内部文件过多');
    const budget={bytes:0};const read=(path,limit)=>readZipText(zip.file(path),budget,limit);
    if(!zip.file('META-INF/container.xml'))fail('这不是有效的 EPUB：缺少 container.xml');
    const container=xml(await read('META-INF/container.xml',1024*1024),'EPUB 容器');
    const rootfiles=tags(container,'rootfile');
    const rootfile=rootfiles.find(n=>n.getAttribute('media-type')==='application/oebps-package+xml')||rootfiles[0];
    const packagePath=resolvePath('',rootfile?.getAttribute('full-path')||'');if(!packagePath)fail('EPUB 缺少书籍清单');
    const opf=xml(await read(packagePath),'EPUB 书籍清单');
    const metadata=tags(opf,'metadata')[0];
    const title=clean(metadata?tags(metadata,'title')[0]?.textContent||'':'')||fallback;
    const author=clean(metadata?tags(metadata,'creator').map(n=>n.textContent).join(' / '):'')||'作者未知';
    const manifest=new Map(tags(opf,'item').map(n=>[n.getAttribute('id'),{path:resolvePath(packagePath,n.getAttribute('href')),media:n.getAttribute('media-type'),properties:n.getAttribute('properties')||''}]));
    const spine=tags(opf,'spine')[0];if(!spine)fail('EPUB 缺少阅读顺序');
    const items=tags(spine,'itemref');if(items.length>5000)fail('EPUB 章节数过多');
    // Font obfuscation is allowed; encrypted document content is not.
    const encrypted=new Set();
    if(zip.file('META-INF/encryption.xml')){const enc=xml(await read('META-INF/encryption.xml',1024*1024),'EPUB 加密说明');for(const ref of tags(enc,'CipherReference'))encrypted.add(resolvePath('',ref.getAttribute('URI')))}
    const references=new Map();
    const nav=[...manifest.values()].find(m=>m.properties.split(/\s+/).includes('nav'));
    const ncx=manifest.get(spine.getAttribute('toc'))||[...manifest.values()].find(m=>m.media==='application/x-dtbncx+xml');
    const add=(base,href,label,level)=>{if(!href||!clean(label))return;try{
      const path=resolvePath(base,href);const hash=href.indexOf('#');let fragment=hash>=0?href.slice(hash+1):'';try{fragment=decodeURIComponent(fragment)}catch{return}
      const list=references.get(path)||[];if(!list.some(r=>r.fragment===fragment))list.push({fragment,label:clean(label),level:Math.min(6,level)});references.set(path,list);
    }catch{/* Ignore external or malformed optional TOC entries. */}};
    const depth=(node,tag)=>{let n=0;for(let p=node.parentElement;p;p=p.parentElement)if(p.localName===tag)n++;return Math.max(1,n)};
    // EPUB 3 TOC only: page-list and landmarks are distinct navigation surfaces.
    if(nav&&zip.file(nav.path)){try{
      const doc=xml(await read(nav.path),'EPUB 目录'),navs=tags(doc,'nav');
      const toc=navs.find(n=>(n.getAttributeNS('http://www.idpf.org/2007/ops','type')||n.getAttribute('epub:type')||'').split(/\s+/).includes('toc')||n.getAttribute('role')==='doc-toc')||(navs.length===1&&!(navs[0].getAttributeNS('http://www.idpf.org/2007/ops','type')||navs[0].getAttribute('epub:type')||navs[0].getAttribute('role'))?navs[0]:null);
      if(toc)for(const a of tags(toc,'a'))add(nav.path,a.getAttribute('href'),a.textContent,depth(a,'li'));
    }catch(e){if(budget.bytes>40*1024*1024)throw e}}
    if(!references.size&&ncx&&zip.file(ncx.path)){try{
      const doc=xml(await read(ncx.path),'EPUB 目录');for(const point of tags(doc,'navPoint')){
        const direct=name=>Array.from(point.children).find(n=>n.localName===name);
        add(ncx.path,direct('content')?.getAttribute('src'),direct('navLabel')?.textContent||'',depth(point,'navPoint')+(point.parentElement?.localName==='navMap'?0:1));
      }
    }catch(e){if(budget.bytes>40*1024*1024)throw e}}
    const chapters=[];
    for(const ref of items){const item=manifest.get(ref.getAttribute('idref'));if(!item)fail('EPUB 章节清单不完整');if(ref.getAttribute('linear')==='no'||item.properties.split(/\s+/).includes('nav'))continue;
      if(encrypted.has(item.path))fail('此 EPUB 的正文受 DRM 或加密保护，无法导入');
      if(!['application/xhtml+xml','text/html','image/svg+xml'].includes(item.media))fail('此 EPUB 包含暂不支持的正文类型');
      const content=await read(item.path),refs=references.get(item.path)||[];const result=html(content,refs[0]?.label||'第 '+(chapters.length+1)+' 节',mode,refs);if(!result.chapters.length)result.chapters=[{title:refs[0]?.label||'图文页 '+(chapters.length+1),text:'此页主要包含图片，请切换到原书图文阅读。'}];chapters.push(...result.chapters.map(c=>({...c,sourceHref:item.path})));
    }
    if(!chapters.length)fail('EPUB 中没有可读取的页面');
    return {title,author,chapters,format:'EPUB'};
  }
  async function parseFile(file,parseText,options={}) {
    const ext=file.name.split('.').pop().toLowerCase(),format=formats[ext];if(!format)fail('支持 EPUB、TXT、Markdown 和 HTML 文件');
    if(file.size>(format==='TXT'?100:20)*1024*1024)fail('TXT 上限 100 MiB，图文文件上限 20 MiB');
    if(format==='TXT'&&!options.inWorker&&typeof Worker!=='undefined'){
      let worker;try{worker=new Worker('txt-worker.js')}catch{/* Older WebViews retain the compatible foreground path. */}
      if(worker)return new Promise((resolve,reject)=>{const finish=()=>{clearTimeout(timer);worker.terminate()};const timer=setTimeout(()=>{finish();reject(new ImportError('文本后台解析超时，请重试'))},120000);worker.onmessage=({data})=>{finish();data.error?reject(new ImportError(data.error)):resolve(data.book)};worker.onerror=()=>{finish();reject(new ImportError('无法启动后台文本解析，请重新打开应用后重试'))};worker.postMessage({file,mode:options.mode})});
    }
    const mode=['auto','main','all'].includes(options.mode)?options.mode:'auto';const buffer=await file.arrayBuffer(),fallback=file.name.replace(/\.[^.]+$/,'');let result;
    if(ext==='epub')result=await epub(buffer,fallback,mode);
    else{const text=decode(buffer);if(format==='HTML')result=html(text,fallback,mode);else if(format==='Markdown')result=markdown(text,fallback,mode);else result={title:fallback,chapters:MoyeChapters.plain(text,mode)};result={...result,title:result.title||fallback,author:'本地导入',format}}
    if(!result.chapters.length)fail('文件中没有可阅读的文字');
    let h1=2166136261,h2=5381;for(const byte of new Uint8Array(buffer)){h1=Math.imul(h1^byte,16777619);h2=Math.imul(h2,33)^byte}
    const hash=(h1>>>0).toString(16).padStart(8,'0')+(h2>>>0).toString(16).padStart(8,'0')+'-'+buffer.byteLength;
    let original; if(['EPUB','HTML','Markdown'].includes(format)){let binary='';const bytes=format==='EPUB'?new Uint8Array(buffer):new TextEncoder().encode(decode(buffer));for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));original={type:format.toLowerCase(),data:btoa(binary)}}
    return {...result,...(original?{original}:{}),parserVersion:3,splitMode:mode,id:(ext==='txt'?'txt':format.toLowerCase())+'-'+hash};
  }
  return {parseFile,ImportError};
})();
