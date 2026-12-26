'use strict';
function clamp(n,lo,hi,fallback){return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):fallback}
function applyLayout(){
 const css=document.documentElement.style;
 css.setProperty('--gutter',clamp(prefs.margin,12,52,24)+'px');
 css.setProperty('--paragraph',clamp(prefs.paragraph,0,2,.8)+'em');
}
function rangeControl(key,name,min,max,step){
 const value=prefs[key];
 return `<div class="setting-row"><label>${name} <span id="${key}Value">${value}</span></label><input aria-label="${name}" data-pref="${key}" value="${value}" type="range" min="${min}" max="${max}" step="${step}"></div>`;
}
let face,faceName='';
function extraSettings(){
 return '<h3>文字排版</h3>'+rangeControl('margin','左右留白',12,52,2)+rangeControl('paragraph','段间距',0,2,.1)+
 '<button id="loadFont" class="secondary">导入字体</button> <small id="fontLabel">'+esc(faceName||'TTF / OTF / WOFF / WOFF2')+'</small>';
}
async function fontsDB(){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open('moye-type',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('font');
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
 });
}
async function loadFace(file,persist){
 if(!file)return;
 if(file.size>32*1024*1024)throw Error('字体最大 32 MiB');
 const next=await new FontFace('MoyeLocal',await file.arrayBuffer()).load();
 if(persist){
  const d=await fontsDB();
  await new Promise((ok,bad)=>{
   const t=d.transaction('font','readwrite');t.objectStore('font').put(file,'local');
   t.oncomplete=ok;t.onabort=()=>bad(t.error);
  });d.close();
 }
 if(face)document.fonts.delete(face);
 face=next;faceName=file.name;document.fonts.add(next);
 if(persist){
  prefs.font='local';applyPrefs();
  const font=document.querySelector('[data-pref=font]');if(font)font.value='local';
  if($('#fontLabel'))$('#fontLabel').textContent=faceName;
  if(active&&!isRich())scroller.scrollTop=active.ratio*(scroller.scrollHeight-scroller.clientHeight);
  toast('已应用自选字体');
 }
}
fontsDB().then(d=>{
 const r=d.transaction('font').objectStore('font').get('local');
 r.onsuccess=()=>loadFace(r.result,false).catch(()=>{});d.close();
}).catch(()=>{});
document.getElementById('fontFile').onchange=async e=>{
 try{await loadFace(e.target.files[0],true)}catch(err){toast(err.message==='字体最大 32 MiB'?err.message:'字体无法载入，请检查格式和可用空间')}finally{e.target.value=''}
};
document.addEventListener('click',e=>{
 if(e.target.closest('#loadFont'))$('#fontFile').click();
});
document.addEventListener('input',e=>{
 if(e.target.id==='tocSearch'&&active){
  const q=e.target.value.trim().toLowerCase(),rows=[];
  for(let i=0;i<active.chapters.length&&rows.length<100;i++){
   const title=active.chapters[i].title;
   if(title.toLowerCase().includes(q))rows.push(`<button data-chapter="${i}">${esc(title)}</button>`);
  }
  $('.toc-list').innerHTML=rows.join('')||'<p>没有匹配章节</p>';
  $('#dialogBody .backup-buttons').hidden=!!q;
  if(!q)showTextTOC();
 }
 if(e.target.dataset.pref==='font'&&e.target.value==='local'&&!face)toast('请先导入字体文件');
});
// Animate the old viewport over the already laid-out next page. No chapter reflow during motion.
function makeSheet(direction){
 if(!motionAllowed()||prefs.pageAnimation!=='paper'||!scroller.animate)return null;
 const box=scroller.getBoundingClientRect(),sheet=document.createElement('div');
 sheet.className='paper-sheet';sheet.setAttribute('aria-hidden','true');sheet.inert=true;
 Object.assign(sheet.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px',transformOrigin:direction>0?'left center':'right center'});
 const copy=document.createElement('article');copy.className='paper-copy';
 for(const child of $('#readingContent').children)copy.append(child.cloneNode(true));
 copy.style.transform='translateY('+-scroller.scrollTop+'px)';sheet.append(copy);
 $('#reader').append(sheet);return sheet;
}
async function flipSheet(sheet,direction){
 const d=-direction;
 const animation=sheet.animate([
  {transform:'perspective(1500px) rotateY(0deg)',filter:'brightness(1)'},
  {transform:'perspective(1500px) rotateY('+d*35+'deg) skewY('+d*1.5+'deg)',filter:'brightness(.93)',offset:.5},
  {transform:'perspective(1500px) rotateY('+d*90+'deg)',filter:'brightness(.7)'}
 ],{duration:340,easing:'cubic-bezier(.22,.55,.35,1)',fill:'both'});
 turnAnimation=animation;
 try{await animation.finished}catch{}finally{sheet.remove();if(turnAnimation===animation)turnAnimation=null}
}
// Foreground time, excluding idle periods and blocked UI.
const logKey='moye-reading-seconds-2';
function dayKey(date=new Date()){return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')}
function readLog(){try{return JSON.parse(localStorage.getItem(logKey))||{}}catch{return {}}}
function mergeStats(data){
 if(!data||typeof data!=='object')return;
 const log=readLog();
 for(const [key,n] of Object.entries(data))if(/^\d{4}-\d\d-\d\d$/.test(key)&&Number.isFinite(n))log[key]=Math.max(log[key]||0,Math.min(86400,n));
 try{localStorage.setItem(logKey,JSON.stringify(log))}catch{}
}
let lastTick=Date.now(),lastAction=lastTick;
function readingPulse(){
 const now=Date.now(),seconds=(now-lastTick)/1000;lastTick=now;
 if((!active&&!window.shelf23?.reading?.())||document.hidden||$('#dialog').open||seconds<=0||seconds>15||(!voice&&now-lastAction>120000))return;
 const k=dayKey(),log=readLog();log[k]=Math.min(86400,(log[k]||0)+seconds);
 try{localStorage.setItem(logKey,JSON.stringify(log))}catch{}
}
setInterval(readingPulse,5000);
for(const evt of ['pointerdown','keydown','scroll','visibilitychange'])document.addEventListener(evt,()=>{
 if(Date.now()-lastAction>120000||evt==='visibilitychange')lastTick=Date.now();
 lastAction=Date.now();
},{capture:true,passive:true});
function renderStats(){
 const log=readLog(),days=Object.keys(log).filter(k=>log[k]>=1).sort(),today=dayKey(),total=days.reduce((n,k)=>n+log[k],0);
 const duration=n=>n<60?Math.floor(n)+' 秒':n<3600?Math.floor(n/60)+' 分':Math.floor(n/3600)+' 小时 '+Math.floor(n%3600/60)+' 分';
 let cells='';
 for(let i=83;i>=0;i--){
  const d=new Date();d.setDate(d.getDate()-i);const key=dayKey(d),n=log[key]||0;
  cells+='<button data-day="'+key+'" class="heat h'+(n<1?0:n<600?1:n<1800?2:n<3600?3:4)+'" title="'+key+' · '+duration(n)+'" aria-label="'+key+' '+duration(n)+'"></button>';
 }
 $('#main').innerHTML=heading('阅读足迹','从本次升级开始，在本机记录。')+
 '<div class="settings-panel stats"><div class="metrics">'+[['今日阅读',duration(log[today]||0)],['累计阅读',duration(total)],['阅读天数',days.length+' 天'],['读完书籍',books.filter(b=>b.done).length+' 本']].map(([t,n])=>'<div>'+t+'<strong>'+n+'</strong></div>').join('')+'</div><h3>近 12 周</h3><div class="heat-grid">'+cells+'</div><div class="legend">少 <i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> 多</div><p id="dayDetail"></p><p class="hint">点击格子查看日期和时长。仅统计前台阅读时间，打开弹窗或两分钟无操作后暂停计时，连续朗读除外。</p></div>';
 const show=k=>$('#dayDetail').textContent=k+'　'+duration(log[k]||0);
 show(today);$('.heat-grid').onclick=e=>{if(e.target.dataset.day)show(e.target.dataset.day)};
}
let voice=null,serial=0,voicePending=false,voiceEpoch=0;
function stopVoice(){
 voiceEpoch++;voicePending=false;
 if(voice){
  if(window.MoyeAndroid&&window.moyeNativeToken)MoyeAndroid.silence(window.moyeNativeToken);
  else window.speechSynthesis?.cancel();
 }
 voice=null;document.querySelector('.speaking')?.classList.remove('speaking');
 document.getElementById('listen').textContent='朗读';
}
function speakNext(){
 if(!voice)return;
 const {queue,index}=voice;
 if(index>=queue.length){
  const book=active;
  stopVoice();
  if(book&&book.chapter+1<book.chapters.length){
   const target=book.chapter+1;
   const loading=goChapter(target),ticket=voiceEpoch;
   voicePending=true;$('#listen').textContent='停止';
   loading.then(()=>{
    if(ticket!==voiceEpoch)return;
    voicePending=false;$('#listen').textContent='朗读';
    if(active===book&&active.chapter===target&&!restoring&&!document.hidden&&!isRich()&&!voice)startVoice();
   },()=>{if(ticket===voiceEpoch)stopVoice()});
  }else toast('本书朗读完毕');
  return;
 }
 const {node,text,offset}=queue[index],id='m'+(++serial);
 voice.id=id;
 document.querySelector('.speaking')?.classList.remove('speaking');node.classList.add('speaking');
 const range=document.createRange();range.setStart(node.firstChild,offset);range.setEnd(node.firstChild,offset+1);
 const box=range.getBoundingClientRect(),frame=scroller.getBoundingClientRect();
 if(box.top<frame.top||box.bottom>frame.bottom-25)scroller.scrollTop+=box.top-frame.top-28;
 if(window.MoyeAndroid&&window.moyeNativeToken){MoyeAndroid.speak(window.moyeNativeToken,id,text,prefs.rate);return}
 const local=window.speechSynthesis?.getVoices().find(v=>v.localService&&/^zh/i.test(v.lang));
 if(!local){window.moyeSpoken(id,false);return}
 const u=new SpeechSynthesisUtterance(text);u.voice=local;u.rate=prefs.rate;
 u.onend=()=>window.moyeSpoken(id,true);u.onerror=()=>window.moyeSpoken(id,false);speechSynthesis.speak(u);
}
window.stopVoice=stopVoice;
window.moyeSpoken=(id,ok)=>{
 if(!voice||voice.id!==id)return;
 if(!ok){stopVoice();toast('请在系统语音设置中安装离线中文语音包');return}
 voice.index++;speakNext();
};
function startVoice(){
 if(!active||restoring||isRich())return;
 stopVoice();
 const queue=[],frame=scroller.getBoundingClientRect();
 for(const node of document.querySelectorAll('#readingContent h1,#readingContent p')){
  if(node.getBoundingClientRect().bottom<=frame.top||!node.firstChild)continue;
  for(const m of node.textContent.matchAll(/[^。！？；.!?]{1,100}[。！？；.!?]*|[。！？；.!?]+/gu)){
   if(node.getBoundingClientRect().top<frame.top){
    const r=document.createRange();r.setStart(node.firstChild,m.index);r.setEnd(node.firstChild,m.index+m[0].length);
    if(r.getBoundingClientRect().bottom<=frame.top)continue;
   }
   queue.push({text:m[0],node,offset:m.index});
  }
 }
 if(!queue.length){toast('当前没有可朗读的内容');return}
 voice={queue,index:0};$('#listen').textContent='停止';speakNext();
}
document.getElementById('listen').onclick=()=>{
 if(voice||voicePending){stopVoice();return}
 window.speechSynthesis?.getVoices();
 modal('离线朗读',rangeControl('rate','语速',.6,1.8,.1)+'<p class="hint">从当前可见句子开始，自动接读下一章。使用系统离线中文语音，切到后台时停止。</p><button class="primary" id="speakNow">开始朗读</button>');
 $('#speakNow').onclick=()=>{$('#dialog').close();startVoice()};
};


// Hide cut glyphs at the viewport edges. Page turns overlap by two full lines.
function trimEdges(){
 if(!active||isRich()||prefs.readingFlow==='scroll'){scroller.style.clipPath='';return}
 const bounds=scroller.getBoundingClientRect(),range=document.createRange();
 let a=0,b=0;
 for(const node of document.querySelectorAll('#readingContent p,#readingContent h1')){
  const box=node.getBoundingClientRect();
  if(box.top>=bounds.bottom)break;
  if(box.bottom<=bounds.top||box.top>=bounds.top&&box.bottom<=bounds.bottom)continue;
  range.selectNodeContents(node);
  for(const rect of range.getClientRects()){
   if(rect.top<bounds.top&&rect.bottom>bounds.top)a=Math.ceil(rect.bottom-bounds.top);
   if(rect.top<bounds.bottom&&rect.bottom>bounds.bottom)b=Math.ceil(bounds.bottom-rect.top);
  }
 }
 scroller.style.clipPath='inset('+a+'px 0 '+b+'px 0)';
}
document.getElementById('readingScroll').addEventListener('scroll',trimEdges,{passive:true});
window.addEventListener('DOMContentLoaded',()=>new ResizeObserver(trimEdges).observe(document.getElementById('readingContent')));
