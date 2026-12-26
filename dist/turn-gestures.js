/* Independent, bounded gesture recognition shared by text and sandboxed book documents. */
'use strict';
globalThis.MoyeTurns=(()=>{
 const interactive='a,button,input,select,textarea,label,[contenteditable="true"],[role="button"]';
 function classify({dx=0,dy=0,maxX=Math.abs(dx),maxY=Math.abs(dy),elapsed=0,x=0,width=0,tap=true,swipe=true}){
  if(width<=0||elapsed>850)return 0;
  if(swipe&&Math.abs(dx)>=Math.max(48,Math.min(90,width*.12))&&Math.abs(dx)>Math.abs(dy)*1.6&&maxY<Math.abs(dx)*.65)return dx<0?1:-1;
  if(tap&&elapsed<=320&&maxX<=10&&maxY<=10){if(x>=0&&x<width*.28)return -1;if(x>width*.72&&x<=width)return 1}
  return 0;
 }
 function bind(root,{turn,enabled=()=>true,preferences=()=>({}),bounds,point=e=>({x:e.clientX,y:e.clientY}),selection=()=>root.ownerDocument?.getSelection?.(),scroll=()=>0}={}){
  let start=null,suppressUntil=0;const pointers=new Set(),listeners=[];
  const on=(name,fn,options)=>{root.addEventListener(name,fn,options);listeners.push([name,fn,options])};
  const blocked=e=>{const selected=selection();return e.target?.closest?.(interactive)||!enabled()||selected?.rangeCount&&!selected.isCollapsed||globalThis.visualViewport?.scale>1.01};
  on('pointerdown',e=>{
   if(e.pointerType==='mouse')return;pointers.add(e.pointerId);
   if(pointers.size!==1||e.isPrimary===false||blocked(e)){start=null;return}
   const p=point(e),b=bounds();if(p.x<b.left||p.x>b.right||p.y<b.top||p.y>b.bottom){start=null;return}
   start={id:e.pointerId,x:p.x,y:p.y,time:performance.now(),maxX:0,maxY:0,scroll:scroll()};
  },{passive:true});
  on('pointermove',e=>{if(!start||start.id!==e.pointerId)return;const p=point(e);start.maxX=Math.max(start.maxX,Math.abs(p.x-start.x));start.maxY=Math.max(start.maxY,Math.abs(p.y-start.y))},{passive:true});
  on('pointercancel',e=>{pointers.delete(e.pointerId);start=null},{passive:true});
  on('pointerup',e=>{
   pointers.delete(e.pointerId);const s=start;start=null;if(!s||s.id!==e.pointerId||blocked(e)||Math.abs(scroll()-s.scroll)>8)return;
   const p=point(e),b=bounds(),prefs=preferences();if(p.y<b.top||p.y>b.bottom)return;
   const direction=classify({dx:p.x-s.x,dy:p.y-s.y,maxX:Math.max(s.maxX,Math.abs(p.x-s.x)),maxY:Math.max(s.maxY,Math.abs(p.y-s.y)),elapsed:performance.now()-s.time,x:p.x-b.left,width:b.width,tap:prefs.tapToTurn!==false,swipe:prefs.swipeToTurn!==false});
   if(direction){suppressUntil=performance.now()+650;e.preventDefault();turn(direction)}
  },{passive:false});
  on('click',e=>{
   if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();return}
   if(e.detail===0||e.pointerType==='touch'||e.pointerType==='pen'||blocked(e))return;
   const b=bounds(),p=point(e);if(p.y<b.top||p.y>b.bottom)return;
   const direction=classify({x:p.x-b.left,width:b.width,tap:preferences().tapToTurn!==false,swipe:false});
   if(direction){e.preventDefault();turn(direction)}
  },true);
  return ()=>{for(const args of listeners)root.removeEventListener(...args);start=null;pointers.clear()};
 }
 return {bind,classify};
})();
