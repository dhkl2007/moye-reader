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
const Foot27=(()=>{
 const key='moye-footprints-27',empty=()=>({days:{},catalog:{},goal:30})
 const validDate=k=>/^\d{4}-\d\d-\d\d$/.test(k)&&Number.isFinite(Date.parse(k))&&dayKey(new Date(k+'T12:00:00'))===k
 const clean=(o,base)=>{
  if(!o||typeof o!=='object'||!o.catalog||typeof o.catalog!=='object'||Array.isArray(o.catalog)||!o.days||typeof o.days!=='object'||Array.isArray(o.days)||!Number.isInteger(o.goal)||o.goal<1||o.goal>720)throw Error('阅读统计数据异常')
  const out=base||empty();out.goal=o.goal
  for(const [id,b] of Object.entries(o.catalog)){
   if(!id.startsWith('b:')||id.length>350||!b||['title','author','series'].some(k=>typeof b[k]!=='string'))throw Error('统计书目异常')
   out.catalog[id]={title:b.title.slice(0,300),author:b.author.slice(0,160),series:b.series.slice(0,200)}
  }
  for(const [d,rows] of Object.entries(o.days)){
   if(!validDate(d)||!rows||Array.isArray(rows)||typeof rows!=='object')throw Error('统计日期异常')
   const day=out.days[d]??={}
   for(const [id,a] of Object.entries(rows)){
    if(!Object.hasOwn(out.catalog,id)||!Array.isArray(a)||a.length!==3||a.some(x=>!Number.isFinite(x)||x<0)||a[0]>86400||a[1]>1e9||a[2]>86400)throw Error('统计条目异常')
    day[id]=a.map((x,i)=>Math.max(day[id]?.[i]||0,x))
   }
  }
  return out
 }
 let data=empty(),dirty=false,warning=false
 try{const raw=localStorage.getItem(key);if(raw)data=clean(JSON.parse(raw))}catch{warning=true}
 let run=null,high=new Map(),last=Date.now(),action=last,paused=false
 function save(){
  if(!dirty)return
  try{localStorage.setItem(key,JSON.stringify(data));dirty=false;warning=false}catch{warning=true}
 }
 function row(d){const day=data.days[d]??={};dirty=true;return day[run.id]??=[0,0,0]}
 function tick(now=Date.now(),closing=false){
  const from=last;last=now
  if(!run||paused||((!closing&&document.hidden)||$('#dialog').open||run.blocked())||now<=from||now-from>15000)return
  const until=run.auto()||voice?now:Math.min(now,action+120000)
  if(until<=from)return
  const log=readLog()
  for(let at=from;at<until;){
   const date=new Date(at),k=dayKey(date),end=Math.min(until,new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime())
   if(end<=at)break
   const seconds=(end-at)/1000,a=row(k)
   a[0]=Math.min(86400,a[0]+seconds)
   if(run.size&&!voice)a[2]=Math.min(86400,a[2]+seconds)
   log[k]=Math.min(86400,(+log[k]||0)+seconds);at=end
  }
  try{localStorage.setItem(logKey,JSON.stringify(log))}catch{warning=true}
 }
 function begin(b,text,ratio,series='',auto=()=>false,blocked=()=>false){
  tick()
  const id='b:'+b.id,k=id+'\0'+b.chapter
  const size=typeof text==='string'?text.replace(/\s|[\uDC00-\uDFFF]/g,'').length:0
  data.catalog[id]={title:String(b.title||'').slice(0,300),author:String(b.author||'').slice(0,160),series:String(series||b.title||'').slice(0,200)}
  run={b,id,k,size,auto,blocked}
  high.set(k,Math.max(high.get(k)||0,ratio||0));action=last=Date.now()
 }
 function move(b,ratio,skip=false){
  if(!run||b!==run.b||run.k!==run.id+'\0'+b.chapter||!Number.isFinite(ratio))return
  const old=high.get(run.k)||0,next=Math.min(1,Math.max(0,ratio))
  if(next<=old)return
  high.set(run.k,next)
  if(skip||paused||document.hidden||!run.size||voice||run.blocked()||$('#dialog').open)return
  const amount=Math.floor(run.size*next)-Math.floor(run.size*old)
  if(amount>0)row(dayKey())[1]+=amount
 }
 function leave(clear=true){tick();run=null;if(clear)high.clear();save()}
 function reset(){last=action=Date.now()}
 function pause(){if(!paused)tick(Date.now(),true);paused=true;save()}
 function resume(){paused=false;reset()}
 for(const evt of ['pointerdown','keydown','wheel'])document.addEventListener(evt,()=>{if(Date.now()-action>120000&&!run?.auto())tick();action=Date.now()},{capture:true,passive:true})
 document.addEventListener('visibilitychange',()=>document.hidden?pause():resume())
 window.addEventListener('pagehide',pause);window.addEventListener('pageshow',resume)
 const speeds=()=>{let words=0,seconds=0;for(const day of Object.values(data.days))for(const a of Object.values(day)){words+=a[1];seconds+=a[2]}return {words,seconds,speed:seconds>=60&&words>=100?words*60/seconds:0}}
 function align(b,ratio){
  if(run?.b===b&&Number.isFinite(ratio))high.set(run.k,Math.max(high.get(run.k)||0,Math.min(1,ratio)))
 }
 const lengths=new WeakMap()
 function eta(b,progress,speed=speeds().speed){
  if(!speed||!b||b.done||!Number.isFinite(progress))return ''
  if(!lengths.has(b.chapters)){
   let sum=0;const ends=[]
   for(const c of b.chapters){const n=c.length??c.text?.length;if(!Number.isFinite(n)){sum=0;break}sum+=n;ends.push(sum)}
   lengths.set(b.chapters,sum?ends:null)
  }
  const ends=lengths.get(b.chapters)
  if(!ends)return ''
  const start=ends[b.chapter-1]||0,remain=ends.at(-1)-start-(ends[b.chapter]-start)*progress
  return remain>0?duration(Math.ceil(remain/speed)*60):''
 }
 function duration(s){return s<60?Math.floor(s)+' 秒':s<3600?Math.floor(s/60)+' 分':Math.floor(s/3600)+' 小时 '+Math.floor(s%3600/60)+' 分'}
 const sum=(arr,f=x=>x)=>arr.reduce((s,x)=>s+f(x),0)
 function stats(keys){
  const authors=new Map(),series=new Map(),titles=new Set();let words=0,seconds=0
  for(const k of keys)for(const [id,a] of Object.entries(data.days[k]||{})){
   const b=data.catalog[id];words+=a[1];seconds+=a[2]
   if(!a[0])continue
   titles.add(id)
   if(b.author&&!['本地导入','未知','佚名'].includes(b.author))authors.set(b.author,(authors.get(b.author)||0)+a[0])
   if(b.series)series.set(b.series,(series.get(b.series)||0)+a[0])
  }
  return {words,speed:seconds>=60&&words>=100?words*60/seconds:0,titles:titles.size,authors,series}
 }
 const shift=(date,n)=>new Date(date.getFullYear(),date.getMonth(),date.getDate()+n,12)
 function render(month=new Date(),picked=dayKey()){
  const now=new Date(),today=dayKey(now),mon=dayKey(month).slice(0,7),year=mon.slice(0,4)
  const log=readLog(),days=[...new Set([...Object.keys(log),...Object.keys(data.days)])].filter(k=>validDate(k)&&(log[k]>=1||Object.values(data.days[k]||{}).some(x=>x[1]>0))).sort(),week=dayKey(shift(now,-((now.getDay()+6)%7)))
  const total=keys=>sum(keys,k=>log[k]||0),weekKeys=days.filter(k=>k>=week&&k<=today),monthKeys=days.filter(k=>k.startsWith(mon))
  const annual=days.filter(k=>k.startsWith(year)),report=stats(annual),all=speeds()
  const count=n=>Math.round(n).toLocaleString('zh-CN'),rate=n=>n?count(n)+' 字/分':'样本不足'
  const metrics=rows=>'<div class="metrics">'+rows.map(([a,b])=>'<div>'+a+'<strong>'+b+'</strong></div>').join('')+'</div>'
  const rank=m=>[...m].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,t],i)=>'<div class="line27"><span>'+(i+1)+'　'+esc(k)+'</span><b>'+duration(t)+'</b></div>').join('')||'<small>暂无可归属的记录</small>'
  let streak=0,best=0,prev=''
  for(const k of days){streak=dayKey(shift(new Date(k+'T12:00:00'),-1))===prev?streak+1:1;best=Math.max(best,streak);prev=k}
  const goal=data.goal,achieved=days.filter(k=>log[k]>=goal*60).length
  const heat=(date,label='',cls='heat')=>{const k=dayKey(date),n=log[k]||0;return '<button data-day="'+k+'" class="'+cls+' h'+(n<1?0:n<600?1:n<1800?2:n<3600?3:4)+'" aria-label="'+k+' '+duration(n)+'" title="'+k+' · '+duration(n)+'">'+label+'</button>'}
  const first=new Date(month.getFullYear(),month.getMonth(),1,12),lastDay=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
  const calendar=[...'一二三四五六日'].map(t=>'<small>'+t+'</small>').join('')+'<i></i>'.repeat((first.getDay()+6)%7)+Array.from({length:lastDay},(_,i)=>heat(shift(first,i),i+1,'date27')).join('')
  const recent=books.filter(b=>b.lastRead&&!b.done).sort((a,b)=>b.lastRead-a.lastRead)[0],remaining=eta(recent,recent?.ratio||0,all.speed)
  const badges=[[days.length>=1,'初次翻阅'],[best>=7,'连续七天'],[achieved>=30,'达标三十天'],[all.words>=100000,'十万字'],[total(days)>=360000,'百小时']]
  const peak=annual.filter(k=>log[k]>=1).sort((a,b)=>log[b]-log[a])[0]
  $('#main').innerHTML=heading('阅读足迹','按本地日期统计 · 点击日期查看书目')+'<div class="settings-panel stats fp27">'+
   (warning?'<p>统计存储异常，请及时导出备份。</p>':'')+
   '<section class="goal27"><small>今日阅读　/　目标 '+goal+' 分钟</small><h2>'+duration(log[today]||0)+'</h2><progress max="'+goal*60+'" value="'+(log[today]||0)+'"></progress><form id="target27"><label>每日目标 <input id="minutes27" type="number" min="1" max="720" required value="'+goal+'"> 分钟</label><button>保存</button></form></section>'+
   metrics([['本周 · 周一起',duration(total(weekKeys))],['本月',duration(total(days.filter(k=>k.startsWith(today.slice(0,7)))))],['累计阅读',duration(total(days))],['阅读天数',days.length+' 天'],['累计估读',count(all.words)+' 字'],['平均速度',rate(all.speed)]])+
   (recent?'<p class="hint">《'+esc(recent.title)+'》　'+(remaining?'预计还需 '+remaining:'暂无足够数据估算剩余时间')+'</p>':'')+
   '<h3>近 12 周</h3><div class="heat-grid">'+Array.from({length:84},(_,i)=>heat(shift(now,i-83))).join('')+'</div><div class="legend">少 <i class="h0"></i><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i> 多</div>'+
   '<div class="line27"><button data-month="-1">上月</button><b>'+mon+'</b><button data-month="1">下月</button><button data-month="0">今天</button></div><div class="calendar27">'+calendar+'</div><p>本月合计 '+duration(total(monthKeys))+' · '+monthKeys.length+' 天</p><div id="dayDetail"></div>'+
   '<h3>阅读成就</h3><p>最长连续 '+best+' 天 · 按当前目标达标 '+achieved+' 天</p>'+badges.map(([ok,name])=>'<span class="badge27 '+(ok?'won27':'')+'">'+(ok?'✓ ':'○ ')+name+'</span>').join('')+
   '<div class="line27"><button data-year="-1">上年</button><h3>'+year+' 年报告</h3><button data-year="1">下年</button></div>'+
   metrics([['年度阅读',duration(total(annual))],['活跃天数',annual.length+' 天'],['翻阅书籍',report.titles+' 本'],['年度估读',count(report.words)+' 字'],['年度速度',rate(report.speed)],['日均 · 活跃日',duration(total(annual)/Math.max(annual.length,1))]])+
   (peak?'<p>阅读最久的一天　'+peak+' · '+duration(log[peak])+'</p>':'')+'<h3>常读作者 · 按年度时长</h3>'+rank(report.authors)+'<h3>常读系列 · 按年度时长</h3>'+rank(report.series)+
   '<p class="hint">时长仅记录前台阅读，弹窗和闲置两分钟后暂停，自动阅读与朗读除外。旧版仅有每日时长。字数按正文前进比例估算，朗读、原版图文和跳转不计字数。阅读满一分钟且估读达到 100 字后显示平均速度。阅读记录仅保存在本机和你导出的备份中。</p></div>'
  const box=$('.fp27')
  function show(k){
   box.querySelectorAll('[data-day]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.day===k)))
   const rows=Object.entries(data.days[k]||{}).sort((a,b)=>b[1][0]-a[1][0])
   $('#dayDetail').innerHTML='<b>'+k+' · '+duration(log[k]||0)+' · '+count(stats([k]).words)+' 字</b>'+rows.map(([id,a])=>'<div class="line27"><span>'+esc(data.catalog[id].title)+'</span><small>'+duration(a[0])+' · '+count(a[1])+' 字</small></div>').join('')
  }
  show(picked)
  box.onclick=e=>{
   const a=e.target.dataset
   if(a.day)show(a.day)
   if(a.month!==undefined||a.year!==undefined){
    const d=a.month==='0'?now:new Date(+year+(+a.year||0),month.getMonth()+(+a.month||0),1,12)
    if(d.getFullYear()<1900||d.getFullYear()>2100)return
    render(d,dayKey(d))
   }
  }
  $('#target27').onsubmit=e=>{e.preventDefault();const n=+$('#minutes27').value;if(!Number.isInteger(n)||n<1||n>720)return;data.goal=n;dirty=true;save();render(month,picked)}
 }
 return {begin,move,align,leave,tick,save,reset,pause,resume,render,eta,export(){tick();save();return JSON.parse(JSON.stringify(data))},prepare(o){if(o===undefined)return;const next=clean(o,JSON.parse(JSON.stringify(data)));return ()=>{data=next;dirty=true;save()}}}
})()
function readingPulse(){Foot27.tick();Foot27.save()}
setInterval(readingPulse,5000)
function renderStats(){Foot27.render()}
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
