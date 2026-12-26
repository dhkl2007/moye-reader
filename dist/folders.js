'use strict';
// The root shelf contains folders and loose books. A root search spans every folder.
function shelfRank(n){return Number.isSafeInteger(n)&&n>=0?n:Number.MAX_SAFE_INTEGER}
function shelfCompare(a,b){return shelfRank(a.shelfOrder)-shelfRank(b.shelfOrder)||(b.added||0)-(a.added||0)||a.id.localeCompare(b.id)}
function sortedGroups(){return groups.slice().sort(shelfCompare)}
function looseOrInside(id){return books.filter(b=>groupOf(b)===id).sort(shelfCompare)}
function folderById(id){return groups.find(g=>g.id===id)}
function folderName(id){return folderById(id)?.name||'主书架'}
function currentFolder(){return selectedGroup==='all'?'':selectedGroup}
function groupBooks(){return !currentFolder()&&query.trim()?books:looseOrInside(currentFolder())}
function findSeries(){return MoyeSeries.suggest(books,groups)}
function folderToolbar(){
 const id=currentFolder(),g=folderById(id);
 if(g)return `<div class="folder-tools"><button data-fold="add">＋ 添加书籍</button><button data-fold="manage">整理书籍</button><button id="renameGroup">重命名</button><button class="danger" id="deleteGroup">解散</button></div>`;
 const suggestions=findSeries();
 const piles=new Map(groups.map(g=>[g.id,[]]));
 for(const b of books)piles.get(b.groupId)?.push(b);
 const covers=sortedGroups().map((group,i)=>{
  const members=piles.get(group.id).sort(shelfCompare);
  return `<button class="folder-tile" data-folder-id="${esc(group.id)}" aria-label="打开分组 ${esc(group.name)}">
   <span class="folder-art art${i%4}">${members.slice(0,3).map(b=>`<i class="mini color-${Number(b.color)||0}">${esc(Array.from(b.title).slice(0,4).join(''))}</i>`).join('')}<b>${members.length} 本</b></span>
   <span class="folder-name">${esc(group.name)}</span></button>`;
 }).join('');
 return `<section class="folders"><div class="folder-head"><h2>我的分组 <small>${groups.length}</small></h2>
 <button data-fold="smart">智能分组${suggestions.length?' · '+suggestions.length:''}</button><button id="newGroup">＋ 新建</button></div>
 ${suggestions.length?`<button class="suggest-banner" data-fold="smart"><span>发现 ${suggestions.length} 组相似书名，等待确认</span><b>查看 ›</b></button>`:''}
 ${covers?`<div class="folder-grid">${covers}</div>`:''}
 <div class="folder-tools">${groups.length>1?'<button data-fold="folders">调整分组顺序</button>':''}<button data-fold="manage">整理书籍</button></div></section>`;
}
function enterFolder(id){
 if(id&&!folderById(id))return;
 selectedGroup=id||'all';filter='all';query='';sort='manual';view='shelf';render();
 window.scrollTo(0,0);
}
function refreshSearchUI(){
 const searching=!!query.trim();
 for(const x of document.querySelectorAll('.folders,.hero'))x.hidden=searching;
 if($('#organizeResults'))$('#organizeResults').hidden=!searching||!!currentFolder();
 const label=$('#scopeLabel');
 if(label)label.textContent=searching?(currentFolder()?'组内结果':'全书架结果'):(currentFolder()?'组内书籍':'未分组');
 if($('#scopeCount'))$('#scopeCount').textContent=searching?'':groupBooks().length;
}
function writeShelfChanges(changedGroups,changedBooks){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['groups','readingState'],'readwrite');
  tx.onabort=()=>reject(tx.error||Error('写入失败，原书架未变'));
  tx.oncomplete=()=>{
   for(const item of changedGroups){
    const g=folderById(item.id);if(g)Object.assign(g,item);else groups.push(item);
   }
   const byId=new Map(changedBooks.map(b=>[b.id,b]));
   for(const b of books){
    const next=byId.get(b.id);
    if(next){b.groupId=next.groupId;b.shelfOrder=next.shelfOrder}
   }
   resolve();
  };
  try{
   for(const g of changedGroups)tx.objectStore('groups').put(g);
   for(const b of changedBooks)tx.objectStore('readingState').put(readingState(b));
  }catch(e){tx.abort();reject(e)}
 });
}
async function relocate(ids,destination,newName,smart=false){
 const map=new Map(books.map(b=>[b.id,b])),batch=Array.from(new Set(ids),id=>map.get(id));
 if(!batch.length||batch.some(b=>!b))throw Error('请至少选择一本书');
 if(smart&&batch.some(b=>groupOf(b)))throw Error('书架已经变化，请重新检查建议');
 let group;
 if(destination==='@new'){
  if(groups.length>=200)throw Error('最多创建 200 个分组');
  const name=checkedGroupName(newName);
  group={id:newGroupId(),name,added:Date.now()};destination=group.id;
 }else if(destination&&!folderById(destination))throw Error('目标分组已不存在');
 const incoming=batch.filter(b=>groupOf(b)!==destination);
 if(!incoming.length)throw Error('选中的书已经在此位置');
 const existing=looseOrInside(destination);
 const updates=existing.concat(incoming).map((b,i)=>({...b,groupId:destination,shelfOrder:i}))
  .filter(b=>map.get(b.id).groupId!==destination||map.get(b.id).shelfOrder!==b.shelfOrder);
 await writeShelfChanges(group?[group]:[],updates);
 return {destination,count:incoming.length};
}
function destinationField(initial,proposed,allowRoot){
 return `<label class="fold-field">移至<select id="foldDest" class="text-field">
 ${allowRoot?'<option value="">主书架（未分组）</option>':''}
 ${sortedGroups().map(g=>`<option value="${esc(g.id)}" ${initial===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}
 <option value="@new" ${initial==='@new'?'selected':''}>＋ 新建分组</option></select></label>
 <label class="fold-field" id="foldNameRow" ${initial==='@new'?'':'hidden'}>分组名称<input class="text-field" id="foldName" maxlength="80" value="${esc(proposed)}" placeholder="输入组名"></label>`;
}
function foldFooter(action){
 return `<p class="form-error" role="alert" id="foldError"></p><div class="fold-footer"><button class="secondary" data-fold="cancel">取消</button><button id="foldSave" class="primary">${action}</button></div>`;
}
function showChoices(list,checked=true){
 return list.map((b,i)=>`<label class="choose-book"><input type="checkbox" value="${i}" ${checked?'checked':''}><span>${esc(b.title)}<small>${esc(b.author||'本地导入')} · ${esc(folderName(groupOf(b)))}</small></span></label>`).join('');
}
function wireMove(list,smart=false){
 const dest=$('#foldDest'),go=$('#foldSave');
 const selected=()=>Array.from(document.querySelectorAll('.choose-book:not([hidden]) input:checked'),x=>list[Number(x.value)].id);
 function update(){
  $('#foldNameRow').hidden=dest.value!=='@new';
  const n=selected().length;go.textContent=(smart?'确认分组':'确认移动')+' · '+n+' 本';go.disabled=!n;
 }
 dest.onchange=update;$('#folderChoices').onchange=update;update();
 go.onclick=async()=>{
  go.disabled=true;
  try{
   const move=await relocate(selected(),dest.value,$('#foldName').value,smart);
   $('#dialog').close();sort='manual';filter='all';query='';render();
   toast('已移动 '+move.count+' 本至「'+folderName(move.destination)+'」');
  }catch(e){$('#foldError').textContent=e.message;go.disabled=false}
 };
}
function smartReview(){
 const sets=findSeries();
 if(!sets.length){
  modal('智能分组','<p>没有发现可归组的相似书名。</p><p class="hint">只检查未分组的导入书籍。也可以自行选择书籍，创建一个新分组。</p><button class="primary" data-fold="manage">手动整理</button>');return;
 }
 function show(i){
  const set=sets[i];
  modal('确认分组',`<label class="fold-field">分组建议 · ${i+1} / ${sets.length}<select class="text-field" id="whichSet">${sets.map((s,j)=>`<option value="${j}" ${j===i?'selected':''}>${esc(s.name)} · ${s.items.length} 本</option>`).join('')}</select></label>
  <p class="hint">${set.reason}。只移动勾选的书，其余保留在主书架。</p>
  <div class="pick-list" id="folderChoices">${showChoices(set.items)}</div>
  ${destinationField(set.target||'@new',set.name,false)}${foldFooter('确认分组')}`);
  $('#whichSet').onchange=e=>show(Number(e.target.value));wireMove(set.items,true);
 }
 show(0);
}
function addBooks(){
 const id=currentFolder(),items=books.filter(b=>groupOf(b)!==id).sort(shelfCompare);
 if(!items.length){modal('添加书籍','<p>其他位置没有可添加的书。你可以从本机导入。</p>');return}
 modal('添加到「'+folderName(id)+'」',`<p class="hint">确认后所选书籍移到目标分组。搜索时取消勾选被隐藏的书。</p><input class="text-field" id="pickSearch" placeholder="搜索书名或作者"><div class="pick-list" id="folderChoices">${showChoices(items,false)}</div>${destinationField(id,'',false)}${foldFooter('确认移动')}`);
 $('#pickSearch').oninput=e=>{
  const key=MoyeSeries.compact(e.target.value);
  document.querySelectorAll('.choose-book').forEach((el,i)=>{
   el.hidden=!MoyeSeries.compact(items[i].title+items[i].author).includes(key);
   if(el.hidden)el.querySelector('input').checked=false;
  });
  $('#folderChoices').dispatchEvent(new Event('change'));
 };
 wireMove(items);
}

// Drag the handle, or use the step controls. Only a save action commits a new order.
function arrange(folders=false){
 const id=currentFolder();
 const list=folders?sortedGroups():visibleBooks();
 const globalSearch=!folders&&!id&&!!query.trim();
 if(!list.length){modal('整理书籍','<p>当前列表没有待整理的书。</p>'+(id&&!query.trim()&&filter==='all'?'<button class="primary" data-fold="add">从其他位置添加</button>':''));return}
 const canSort=folders||(!query.trim()&&filter==='all');
 const rows=list.map((b,i)=>`<div class="order-row" data-idx="${i}">
 ${canSort?'<button class="handle" aria-label="拖动排序">⠿</button>':''}
 <label>${folders?'':'<input type="checkbox" value="'+i+'">'}<span>${esc(folders?b.name:b.title)}${globalSearch?'<small>'+esc(folderName(groupOf(b)))+'</small>':''}</span></label>
 ${canSort?'<button data-step="-1" aria-label="上移">↑</button><button data-step="1" aria-label="下移">↓</button>':''}</div>`).join('');
 modal(folders?'分组排序':globalSearch?'整理搜索结果':'整理 · '+folderName(id),
 `<p class="hint">${canSort?'拖动左侧手柄或点箭头调整先后，保存后生效。':'当前仅列出筛选结果，清除搜索和筛选后可调整顺序。'}${folders?'':'勾选书籍可以批量移动。'}</p>
 ${folders?'':'<div class="pick-head"><button id="pickAll">全选</button><span id="picked">已选 0 本</span></div>'}
 <div id="folderChoices" class="pick-list order-list">${rows}</div>
 <div id="moveFields" hidden>${folders?'':destinationField(id?'':'@new','',true)}</div>
 ${foldFooter('保存顺序')}`);
 const box=$('#folderChoices'),go=$('#foldSave');
 const ordered=()=>Array.from(box.children,row=>list[Number(row.dataset.idx)]);
 const selected=()=>Array.from(box.querySelectorAll('input:checked'),c=>list[Number(c.value)].id);
 const dirty=()=>ordered().some((b,i)=>b!==list[i]);
 function refresh(){
  const count=selected().length;
  if(!folders){
   $('#picked').textContent='已选 '+count+' 本';
   $('#pickAll').textContent=count===list.length?'取消全选':'全选';
   $('#moveFields').hidden=!count;
   $('#foldNameRow').hidden=$('#foldDest').value!=='@new';
  }
  go.textContent=count?'确认移动 · '+count+' 本':canSort?'保存顺序':'请选择书籍';
  const changed=dirty();go.disabled=!count&&(!canSort||!changed);
  for(const btn of box.querySelectorAll('[data-step],.handle'))btn.disabled=count>0;
  for(const check of box.querySelectorAll('input'))check.disabled=changed;
  if(!folders)$('#pickAll').disabled=changed;
  if(canSort){
   box.firstElementChild.querySelector('[data-step="-1"]').disabled=true;
   box.lastElementChild.querySelector('[data-step="1"]').disabled=true;
  }
 }
 if(!folders){
  $('#pickAll').onclick=()=>{const v=selected().length!==list.length;box.querySelectorAll('input').forEach(c=>c.checked=v);refresh()};
  box.onchange=refresh;$('#foldDest').onchange=refresh;
 }
 box.onclick=e=>{
  const btn=e.target.closest('[data-step]');if(!btn)return;
  const row=btn.parentElement;
  if(btn.dataset.step==='1')row.nextElementSibling?.after(row);else row.previousElementSibling?.before(row);
  row.scrollIntoView({block:'nearest'});refresh();
 };
 let drag,frame,y;
 const move=(final=false)=>{
  if(!drag||!box.isConnected||!$('#dialog').open)return;
  const rect=box.getBoundingClientRect();
  if(y<rect.top+24)box.scrollTop-=10;else if(y>rect.bottom-24)box.scrollTop+=10;
  const over=document.elementFromPoint(rect.left+rect.width*.5,Math.max(rect.top+4,Math.min(y,rect.bottom-4)))?.closest('.order-row');
  if(over&&over!==drag&&over.parentElement===box){
   const r=over.getBoundingClientRect();
   if(y<r.top+r.height/2)over.before(drag);else over.after(drag);
  }
  if(!final)frame=requestAnimationFrame(()=>move());
 };
 box.onpointerdown=e=>{
  if(!e.target.matches('.handle')||e.target.disabled||drag)return;
  e.preventDefault();box.setPointerCapture(e.pointerId);drag=e.target.parentElement;
  drag.classList.add('moving');y=e.clientY;frame=requestAnimationFrame(()=>move());
 };
 box.onpointermove=e=>{if(drag)y=e.clientY};
 box.onlostpointercapture=box.onpointercancel=box.onpointerup=e=>{
  if(!drag)return;
  cancelAnimationFrame(frame);
  if(e.type==='pointerup'){y=e.clientY;move(true)}
  drag.classList.remove('moving');drag=null;refresh();
 };
 go.onclick=async()=>{
  const ids=selected();go.disabled=true;
  try{
   if(ids.length){
    const moved=await relocate(ids,$('#foldDest').value,$('#foldName').value);
    toast('已移动 '+moved.count+' 本至「'+folderName(moved.destination)+'」');
   }else{
    const updates=ordered().map((b,i)=>({...b,shelfOrder:i}));
    await writeShelfChanges(folders?updates:[],folders?[]:updates);
    toast('已保存顺序');
   }
   sort='manual';filter='all';query='';$('#dialog').close();render();
  }catch(e){$('#foldError').textContent=e.message;go.disabled=false}
 };
 refresh();
}
document.addEventListener('click',e=>{
 const el=e.target.closest('button');if(!el)return;
 if(el.dataset.folderId!==undefined){enterFolder(el.dataset.folderId);return}
 if(el.dataset.nav==='shelf'){selectedGroup='all';filter='all';query='';sort='manual'}
 switch(el.dataset.fold){
  case 'smart':smartReview();break;
  case 'manage':arrange();break;
  case 'folders':arrange(true);break;
  case 'add':addBooks();break;
  case 'cancel':$('#dialog').close();break;
 }
});


function booksImportPrompt(){
 return '<p>新导入的书将放入「'+esc(folderName(currentFolder()))+'」。书架中已有的书保留在原位置。</p><div class="fold-footer"><button class="secondary" data-fold="cancel">取消</button><button id="confirmImport" class="primary">确认并选择文件</button></div>';
}
