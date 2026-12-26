/* Viewport-sized text turns. Only current chapter DOM participates in animations. */
let turnBusy=false,turnEpoch=0,turnAnimation=null;
function motionAllowed(){return prefs.pageAnimation!=='none'&&!matchMedia('(prefers-reduced-motion: reduce)').matches}
function cancelPageTurn(){turnEpoch++;turnAnimation?.cancel();turnAnimation=null;turnBusy=false;document.querySelector('.paper-sheet')?.remove();$('#turnGuide')?.remove()}
async function turnMotion(element,direction,enter){
 if(!motionAllowed()||!element?.animate)return;
 if(prefs.pageAnimation==='paper'&&element.id==='readingContent')return;
 const offset=direction*32,animation=element.animate(enter?[{opacity:.55,transform:`translateX(${offset}px)`},{opacity:1,transform:'translateX(0)'}]:[{opacity:1,transform:'translateX(0)'},{opacity:.45,transform:`translateX(${-offset}px)`}],{duration:enter?150:90,easing:'cubic-bezier(.2,.7,.2,1)',fill:'both'});
 turnAnimation=animation;try{await animation.finished}catch{}finally{animation.cancel();if(turnAnimation===animation)turnAnimation=null}
}
async function pageTurn(direction){
 if(!active||turnBusy||restoring||$('#dialog').open)return;direction=direction<0?-1:1;
 turnBusy=true;const epoch=++turnEpoch,book=active,current=()=>epoch===turnEpoch&&active===book;
 try{
  if(prefs.readingFlow==='scroll'&&!isRich()){scroller.scrollTop+=direction*scroller.clientHeight*.9;saveProgress();return}
  if(isRich()){const fixed=richSession?.fixed;await richTurn(direction);if(current()&&fixed)await turnMotion($('#richHost'),direction,true);return}
  const max=Math.max(0,scroller.scrollHeight-scroller.clientHeight),top=scroller.scrollTop;
  const boundary=direction>0?top>=max-2:top<=2;
  if(boundary&&(direction<0?book.chapter===0:book.chapter===book.chapters.length-1)){
   if(direction>0){book.done=true;book.ratio=1;await saveState(book);toast('已经到全书末页')}else toast('已经是第一页');return;
  }
  stopVoice();const sheet=makeSheet(direction);saveProgress();await turnMotion($('#readingContent'),direction,false);if(!current())return;
  if(boundary){book.chapter+=direction;book.ratio=direction<0?1:0;await loadChapter(book.ratio)}
  else{const line=parseFloat(getComputedStyle($('#readingContent')).lineHeight)||42;scroller.scrollTop=Math.max(0,Math.min(max,top+direction*Math.max(80,scroller.clientHeight-Math.min(line*2,scroller.clientHeight*.2))));}
  if(!current())return;saveProgress();if(sheet)await flipSheet(sheet,direction);else await turnMotion($('#readingContent'),direction,true);
 }catch(error){if(current())toast(error.message||'翻页未完成，请重试')}finally{if(current()){turnBusy=false;document.querySelector('.paper-sheet')?.remove()}}
}
function turnSettingsHTML(){return `<div class="turn-settings"><h3>阅读方式</h3><label class="field-label" for="readingFlow">选择阅读方式</label><select class="text-field" id="readingFlow" data-pref="readingFlow"><option value="paged" ${prefs.readingFlow!=='scroll'?'selected':''}>翻页阅读 · 左右点按 / 滑动</option><option value="scroll" ${prefs.readingFlow==='scroll'?'selected':''}>下滑阅读 · 上下滚动</option></select><p class="hint">下滑模式关闭点按和横向滑动翻页。切换方式会保留当前阅读位置。</p><h3>翻页控制</h3><label class="turn-option"><input type="checkbox" data-pref="tapToTurn" ${prefs.readingFlow==='scroll'?'disabled':''} ${prefs.tapToTurn!==false?'checked':''}>点按两侧翻页</label><label class="turn-option"><input type="checkbox" data-pref="swipeToTurn" ${prefs.readingFlow==='scroll'?'disabled':''} ${prefs.swipeToTurn!==false?'checked':''}>左右滑动翻页</label><label class="field-label" for="pageAnimation">翻页动画</label><select class="text-field" id="pageAnimation" data-pref="pageAnimation" ${prefs.readingFlow==='scroll'?'disabled':''}><option value="paper" ${prefs.pageAnimation==='paper'?'selected':''}>仿真翻书</option><option value="slide" ${prefs.pageAnimation==='slide'?'selected':''}>平滑滑动</option><option value="none" ${prefs.pageAnimation==='none'?'selected':''}>无动画</option></select><div class="turn-zone-map" aria-label="翻页识别区"><span>左侧 28%<br>上一页</span><span>中间 44%<br>自由阅读</span><span>右侧 28%<br>下一页</span></div><p class="hint">向左滑下一页，向右滑上一页。中间点按不翻页；长按选字、双指缩放和链接操作不会触发翻页。翻页模式不会上下滚动，下滑模式可上下自由滚动。文字阅读每次翻动约一屏，保留少量重叠。系统开启减少动态效果时自动关闭动画。</p>${active&&prefs.readingFlow!=='scroll'?'<button class="secondary" id="showTurnGuide">在正文中显示识别区</button>':''}</div>`}
function showTurnGuide(){
 $('#dialog').close();$('#turnGuide')?.remove();if(!active)return;const box=(isRich()?$('#richHost'):scroller).getBoundingClientRect(),guide=document.createElement('div');guide.id='turnGuide';guide.className='turn-zone-map';guide.setAttribute('aria-hidden','true');guide.style.cssText=`position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;z-index:35;pointer-events:none;margin:0`;guide.innerHTML='<span>点按：上一页<br>向右滑：上一页</span><span>文字选择区<br>点按不会翻页</span><span>点按：下一页<br>向左滑：下一页</span>';document.body.append(guide);setTimeout(()=>guide.remove(),3500);
}
MoyeTurns.bind(document.querySelector('#readingScroll'),{turn:pageTurn,enabled:()=>prefs.readingFlow!=='scroll'&&!!active&&!isRich()&&!restoring&&!turnBusy&&!$('#dialog').open,preferences:()=>prefs,bounds:()=>scroller.getBoundingClientRect(),selection:()=>getSelection(),scroll:()=>scroller.scrollTop});
document.addEventListener('click',e=>{if(e.target.closest('#showTurnGuide'))showTurnGuide()});
matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>{if(isRich())richSession?.style(prefs)});

document.querySelector('#prevPage').addEventListener('click',()=>pageTurn(-1));document.querySelector('#nextPage').addEventListener('click',()=>pageTurn(1));
