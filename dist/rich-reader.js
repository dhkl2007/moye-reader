import { EPUB } from './vendor/foliate/epub.js';
import * as CFI from './vendor/foliate/epubcfi.js';
import './vendor/foliate/paginator.js';
import './vendor/foliate/fixed-layout.js';

const CSP = "default-src 'none'; script-src 'none'; style-src 'unsafe-inline' blob:; img-src blob: data:; font-src blob: data:; media-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const clamp = n => Math.max(0, Math.min(1, Number(n) || 0));
const external = s => /^(?:[a-z][\w+.-]*:|\/\/)/i.test(String(s).trim());
const imageData = s => /^data:image\/(?:png|jpeg|gif|webp|avif);base64,/i.test(s);

// This document never enters the application DOM. It is rendered in a script-disabled iframe.
export function cleanDocument(source, type = 'application/xhtml+xml', allowBlob = false) {
  let doc = new DOMParser().parseFromString(source.replace(/<!DOCTYPE[^>]*(?:\[[\s\S]*?\]\s*)?>/gi,''), type);
  if(doc.querySelector('parsererror')) doc = new DOMParser().parseFromString(source, 'text/html');
  doc.querySelectorAll('script,iframe,frame,frameset,object,embed,form,input,button,textarea,select,base,foreignObject,animate,animateMotion,animateTransform,set').forEach(n=>n.remove());
  doc.querySelectorAll('meta[http-equiv]').forEach(n=>n.remove());
  for (const n of doc.querySelectorAll('*')) for (const a of Array.from(n.attributes)) {
    const name = a.localName.toLowerCase(), value = a.value.trim();
    if (name.startsWith('on') || ['srcdoc','ping','autofocus','action','formaction','target','download','srcset'].includes(name)) n.removeAttributeNode(a);
    else if (['href','src','poster'].includes(name) && external(value) && !imageData(value) && !(allowBlob && value.startsWith('blob:'))) n.removeAttributeNode(a);
  }
  doc.querySelectorAll('link').forEach(n=>{if(n.getAttribute('rel')!=='stylesheet')n.remove()});
  // SVG source can carry XML stylesheet instructions; remove all processing instructions.
  const walk = doc.createTreeWalker(doc, NodeFilter.SHOW_PROCESSING_INSTRUCTION), instructions=[];
  while(walk.nextNode()) instructions.push(walk.currentNode); instructions.forEach(n=>n.remove());
  if (doc.documentElement.localName !== 'svg') {
    let head=doc.querySelector('head');
    if(!head){head=doc.createElementNS('http://www.w3.org/1999/xhtml','head');doc.documentElement.prepend(head)}
    const meta=doc.createElementNS('http://www.w3.org/1999/xhtml','meta');
    meta.setAttribute('http-equiv','Content-Security-Policy');meta.setAttribute('content',CSP);head.prepend(meta);
  }
  return new XMLSerializer().serializeToString(doc);
}

export function fromBase64(data) {
  if(typeof data!=='string'||data.length>29*1024*1024||!/^[A-Za-z0-9+/]*={0,2}$/.test(data))throw Error('原书数据无效或过大');
  return Uint8Array.from(atob(data), c=>c.charCodeAt(0));
}

async function zipLoader(bytes) {
  const zip=await JSZip.loadAsync(bytes),cache=new Map();let total=0;
  if(Object.keys(zip.files).length>15000)throw Error('EPUB 内部文件过多');
  async function read(name) {
    const entry=zip.file(name);if(!entry)return null;
    if(cache.has(name))return cache.get(name);
    const promise=new Promise((resolve,reject)=>{
      const chunks=[];let size=0,stopped=false;
      const stream=entry.internalStream('uint8array');
      stream.on('data',chunk=>{
        if(stopped)return;size+=chunk.length;total+=chunk.length;
        if(size>16*1024*1024||total>100*1024*1024){stopped=true;stream.pause();reject(Error('图文资源过大：单项上限 16 MB，累计 100 MB'));return}chunks.push(chunk);
      }).on('error',()=>{if(!stopped){stopped=true;reject(Error('图文资源损坏'))}}).on('end',()=>{
        if(stopped)return;const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}resolve(result);
      }).resume();
    });cache.set(name,promise);return promise;
  }
  return {
    getSize:name=>zip.file(name)?._data?.uncompressedSize||0,
    loadText:async name=>{const b=await read(name);if(!b)return null;const text=new TextDecoder().decode(b);if(/<!ENTITY\b/i.test(text))throw Error('不支持含实体声明的文件');return text},
    loadBlob:async name=>{const b=await read(name);return b?new Blob([b]):null},
    sha1:async text=>new Uint8Array(await crypto.subtle.digest('SHA-1',new TextEncoder().encode(text)))
  };
}

export async function createReader(host, source, {title,onLocation,onError,onNotice,onKey,onDocument,gesturePreferences,onTurn}={}) {
  let book,closed=false,renderer,position=null;
  const bytes=fromBase64(source.data);
  if(source.type==='epub'){
    const loader=await zipLoader(bytes);
    // Clean documents before Foliate resolves their images, CSS and fonts.
    const loadText=loader.loadText;
    loader.loadText=async name=>{
      const text=await loadText(name);if(!text)return text;
      if(/\.(?:x?html?|svg)$/i.test(name))return cleanDocument(text,/\.svg$/i.test(name)?'image/svg+xml':/\.html?$/i.test(name)?'text/html':'application/xhtml+xml');
      return text;
    };
    book=await new EPUB(loader).init();
    book.transformTarget.addEventListener('load',({detail})=>{if(detail.isScript)detail.allow=false});
    // Ensure all XHTML resources are cleaned even when a publisher uses unusual extensions.
    book.transformTarget.addEventListener('data',({detail})=>{
      if(['application/xhtml+xml','text/html','image/svg+xml'].includes(detail.type))detail.data=Promise.resolve(detail.data).then(async text=>{const value=cleanDocument(text instanceof Blob?await text.text():text,detail.type,true);if(detail.type==='image/svg+xml'&&book.sections.some(s=>s.id===detail.name)){const svg=new DOMParser().parseFromString(value,'image/svg+xml').documentElement;const box=(svg.getAttribute('viewBox')||'0 0 800 1000').split(/[ ,]+/);detail.type='text/html';return cleanDocument('<html><head><meta name="viewport" content="width='+box[2]+', height='+box[3]+'" /></head><body style="margin:0">'+value+'</body></html>','text/html',true)}return value});
    });
  } else {
    let text=new TextDecoder().decode(bytes);if(source.type==='markdown')text=marked.parse(text,{gfm:true});
    const html=cleanDocument(text,'text/html');let url;
    book={sections:[{id:'document.html',size:bytes.length,load:()=>url??=URL.createObjectURL(new Blob([html],{type:'text/html'}))}],toc:[],rendition:{},destroy:()=>{if(url)URL.revokeObjectURL(url)}};
  }
  const fixed=book.rendition?.layout==='pre-paginated';
  renderer=document.createElement(fixed?'foliate-fxl':'foliate-paginator');
  renderer.setAttribute('aria-label','原书图文阅读区域');
  if(fixed)renderer.setAttribute('zoom','fit-page');
  else {renderer.setAttribute('flow','paginated');renderer.setAttribute('max-column-count','1');renderer.setAttribute('max-inline-size','760px');renderer.setAttribute('gap','8%');renderer.setAttribute('margin','20px')}
  const gestureDocs=new Set();let lastFlow;if(onTurn)renderer.setAttribute('manual-touch','');
  const updateMotion=p=>{renderer.toggleAttribute('animated',p?.pageAnimation!=='none'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)};
  const updateTouch=()=>{for(const doc of gestureDocs){if(!doc.defaultView?.frameElement?.isConnected){gestureDocs.delete(doc);continue}doc.documentElement.style.touchAction=gesturePreferences?.().readingFlow==='scroll'||fixed&&renderer.getAttribute('zoom')!=='fit-page'?'auto':'pan-y pinch-zoom'}};
  const unbindHost=onTurn&&globalThis.MoyeTurns?MoyeTurns.bind(host,{turn:onTurn,preferences:gesturePreferences,bounds:()=>host.getBoundingClientRect(),selection:()=>[...gestureDocs].map(doc=>doc.getSelection()).find(s=>s&&!s.isCollapsed)||document.getSelection(),enabled:()=>!closed&&gesturePreferences?.().readingFlow!=='scroll'&&(!fixed||renderer.getAttribute('zoom')==='fit-page')&&!document.querySelector('#dialog')?.open}):null;
  const toc=[];
  function flatten(items,depth=0){for(const item of items||[]){if(item.href)toc.push({title:item.label||'未命名章节',href:item.href,depth});flatten(item.subitems,depth+1)}}flatten(book.toc);
  if(!toc.length)book.sections.forEach((s,i)=>{if(s.linear!=='no')toc.push({title:book.sections.length===1?title:'第 '+(i+1)+' 节',href:s.id,depth:0})});
  function resolve(href){
    if(book.resolveHref)return book.resolveHref(href);
    const hash=href.split('#')[1];return {index:0,anchor:hash?doc=>doc.getElementById(decodeURIComponent(hash)):0};
  }
  function label(index){const id=book.sections[index]?.id;return toc.find(t=>t.href.split('#')[0]===id)?.title||'第 '+(index+1)+' 节'}
  async function safe(action){try{if(!closed)await action()}catch(e){if(!closed)onError?.(e.message||'无法显示此页')}}
  renderer.addEventListener('load',({detail:{doc,index}})=>{
    onDocument?.(doc,index);
    if(onTurn&&globalThis.MoyeTurns){
      gestureDocs.add(doc);updateTouch();
      MoyeTurns.bind(doc,{turn:onTurn,preferences:gesturePreferences,enabled:()=>gesturePreferences?.().readingFlow!=='scroll'&&!closed&&(!fixed||renderer.getAttribute('zoom')==='fit-page')&&!document.querySelector('#dialog')?.open,
        bounds:()=>host.getBoundingClientRect(),selection:()=>doc.getSelection(),
        point:e=>{const frame=doc.defaultView.frameElement,rect=frame.getBoundingClientRect();return {x:rect.left+e.clientX*rect.width/frame.clientWidth,y:rect.top+e.clientY*rect.height/frame.clientHeight}}});
    }
    doc.addEventListener('click',event=>{
      const a=event.target.closest?.('a');if(!a)return;event.preventDefault();const href=a.getAttribute('href')||a.getAttributeNS('http://www.w3.org/1999/xlink','href');
      if(!href){onNotice?.('外部链接未启用');return}
      if(external(href)){onNotice?.('外部链接未启用');return}
      safe(()=>{const target=book.sections[index].resolveHref?.(href)||'document.html'+(href.startsWith('#')?href:'');const dest=resolve(target);if(dest&&dest.index>=0)return renderer.goTo(dest)});
    });
    doc.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Escape'].includes(e.key)){e.preventDefault();onKey?.(e.key)}});
  });
  renderer.addEventListener('relocate',({detail})=>{
    const {index,range,fraction}=detail;if(closed||!Number.isInteger(index))return;
    let cfi;try{if(book.resolveCFI&&range)cfi=CFI.joinIndir(book.sections[index].cfi,CFI.fromRange(range))}catch{}
    position={index,fraction:clamp(fraction),cfi,total:book.sections.length,label:label(index),href:book.sections[index]?.id};onLocation?.(position);
  });
  host.replaceChildren(renderer);renderer.open(book);
  return {
    toc,fixed,
    get position(){return position},
    go:async p=>safe(async()=>{let dest;
      if(typeof p==='string')dest=resolve(p);
      else if(p?.cfi&&book.resolveCFI){try{dest=book.resolveCFI(p.cfi)}catch{}}
      dest??={index:Math.max(0,Math.min(book.sections.length-1,p?.index||0)),anchor:clamp(p?.fraction)};
      if(dest&&dest.index>=0)await renderer.goTo(dest);
    }),
    next:()=>safe(()=>renderer.next()),prev:()=>safe(()=>renderer.prev()),
    style:p=>{updateMotion(p);if(p.readingFlow!==lastFlow){lastFlow=p.readingFlow;if(fixed)renderer.setAttribute('zoom',p.readingFlow==='scroll'?'fit-width':'fit-page');else renderer.setAttribute('flow',p.readingFlow==='scroll'?'scrolled':'paginated');updateTouch()}if(!fixed)renderer.setStyles(`body { font-size: ${p.size}px; line-height: ${p.line}; } img, svg { max-width: 100%; }`);},
    zoom:value=>{if(fixed){renderer.setAttribute('zoom',value);updateTouch()}},
    destroy:()=>{closed=true;unbindHost?.();gestureDocs.clear();try{renderer.destroy()}catch{}renderer.remove();book.destroy?.();host.replaceChildren()}
  };
}
