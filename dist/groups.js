/* Book organization is stored separately from chapter content. */
function groupNameKey(name){return name.normalize('NFKC').toLocaleLowerCase()}
function checkedGroupName(value,exceptId=''){
 const name=String(value||'').trim();
 if(!name||Array.from(name).length>40)throw Error('分组名称请填写 1–40 个字');
 if(['全部','全部分组','未分组'].includes(groupNameKey(name)))throw Error('请使用其他名称，避免与默认分组重复');
 if(groups.some(g=>g.id!==exceptId&&groupNameKey(g.name)===groupNameKey(name)))throw Error('已有同名分组，请换一个名称');
 return name;
}
function newGroupId(){return 'g-'+(crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-'))}
function groupOf(b){return groups.some(g=>g.id===b.groupId)?b.groupId:''}
function groupEditor(id=''){
 const g=groups.find(g=>g.id===id);
 modal(g?'重命名分组':'新建分组',`<form id="groupForm" data-group-id="${esc(g?.id||'')}"><label class="field-label" for="groupName">分组名称</label><input class="text-field" id="groupName" name="groupName" autocomplete="off" value="${esc(g?.name||'')}" placeholder="例如：玄幻、科幻、待阅读" required><p class="hint">1–40 个字，名称不能重复。</p><p class="form-error" id="groupError" role="alert"></p><div class="backup-buttons"><button type="submit" class="primary">${g?'保存名称':'创建分组'}</button><button type="button" class="secondary" data-group-cancel>取消</button></div></form>`);
 $('#groupName').focus();$('#groupName').select();
}
async function saveGroupName(value,id=''){
 const name=checkedGroupName(value,id);if(!id&&groups.length>=200)throw Error('最多可创建 200 个分组');
 if(id&&!groups.some(g=>g.id===id))throw Error('分组已不存在');
 const g={...(folderById(id)||{added:Date.now()}),id:id||newGroupId(),name};await dbOp('readwrite',s=>s.put(g),'groups');
 if(id)groups=groups.map(old=>old.id===id?g:old);else groups.push(g);
 selectedGroup=g.id;query='';filter='all';sort='manual';return g;
}
function bookGroupHTML(b){return `<div class="book-group-setting"><label class="field-label" for="bookGroup">所属分组</label><select class="text-field" id="bookGroup"><option value="">主书架（未分组）</option>${groups.map(g=>`<option value="${esc(g.id)}" ${groupOf(b)===g.id?'selected':''}>${esc(g.name)}</option>`).join('')}</select><button class="secondary" data-book-group-save="${esc(b.id)}">保存分组</button><p class="hint">每本书可放入一个分组。可在书架上新建或重命名分组。</p></div>`}
async function assignBookGroup(id,groupId){
 const b=books.find(b=>b.id===id);if(!b)throw Error('书籍已不存在');if(groupId&&!groups.some(g=>g.id===groupId))throw Error('分组已不存在');
 if(groupOf(b)!==groupId)await relocate([id],groupId,'');
}
async function removeGroup(id){
 if(!groups.some(g=>g.id===id))throw Error('分组已不存在');const affected=books.filter(b=>groupOf(b)===id);
 await new Promise((res,rej)=>{const tx=db.transaction(['groups','readingState'],'readwrite');tx.objectStore('groups').delete(id);for(const b of affected)tx.objectStore('readingState').put(readingState({...b,groupId:'',shelfOrder:undefined}));tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)});
 for(const b of affected){b.groupId='';delete b.shelfOrder}query='';filter='all';groups=groups.filter(g=>g.id!==id);selectedGroup='all';
}
function prepareGroupRestore(data,imported){
 const merged=groups.map(g=>({...g})),mapping=new Map();
 if(data.groups!==undefined){
  if(!Array.isArray(data.groups)||data.groups.length>200)throw Error('分组备份格式不正确');
  const seen=new Set();for(const raw of data.groups){
   if(!raw||typeof raw.id!=='string'||!raw.id||raw.id==='all'||raw.id==='@new'||raw.id.length>100||seen.has(raw.id)||typeof raw.name!=='string')throw Error('分组备份格式不正确');seen.add(raw.id);
   const name=raw.name.trim();if(!name||Array.from(name).length>40||['全部','全部分组','未分组'].includes(groupNameKey(name)))throw Error('分组备份名称不正确');
   let g=merged.find(g=>groupNameKey(g.name)===groupNameKey(name));
   if(!g){g={id:merged.some(g=>g.id===raw.id)?newGroupId():raw.id,name,added:Number(raw.added)||0};merged.push(g)}if(Number.isSafeInteger(raw.shelfOrder))g.shelfOrder=raw.shelfOrder;mapping.set(raw.id,g.id);
  }if(merged.length>200)throw Error('恢复后分组数量超过 200 个');
 }
 const rawById=new Map(data.books.map(row=>[row.id,row]));
 imported.forEach(b=>{
  if(data.groups===undefined&&!Object.prototype.hasOwnProperty.call(rawById.get(b.id)||{},'groupId'))b.groupId=books.find(old=>old.id===b.id)?.groupId||'';
  else b.groupId=mapping.get(b.groupId)||(merged.some(g=>g.id===b.groupId)?b.groupId:'');
 });return merged;
}
document.addEventListener('submit',async e=>{
 if(e.target.id!=='groupForm')return;e.preventDefault();const form=e.target,button=form.querySelector('[type=submit]');button.disabled=true;
 try{await saveGroupName($('#groupName').value,form.dataset.groupId);$('#dialog').close();renderShelf();toast('分组名称已保存')}catch(error){$('#groupError').textContent=error.message||'保存失败，请重试';button.disabled=false}
});
document.addEventListener('click',async e=>{
 const el=e.target.closest('button');if(!el)return;
 const handled=el.hasAttribute('data-group-cancel')||el.hasAttribute('data-book-group-save')||el.hasAttribute('data-confirm-group-delete')||['newGroup','renameGroup','deleteGroup'].includes(el.id);if(!handled)return;e.stopImmediatePropagation();
 try{
  
  if(el.id==='newGroup')groupEditor();if(el.id==='renameGroup')groupEditor(selectedGroup);
  if(el.hasAttribute('data-group-cancel'))$('#dialog').close();
  if(el.id==='deleteGroup'){const g=groups.find(g=>g.id===selectedGroup);if(g)modal('解散分组？',`<p class="hint">解散「${esc(g.name)}」后，组内书籍会移到「未分组」，正文、进度和书签都会保留。</p><div class="backup-buttons"><button class="primary" data-confirm-group-delete="${esc(g.id)}">确认解散</button><button class="secondary" data-group-cancel>取消</button></div>`)}
  if(el.hasAttribute('data-book-group-save')){el.disabled=true;await assignBookGroup(el.dataset.bookGroupSave,$('#bookGroup').value);$('#dialog').close();render();toast('书籍分组已保存')}
  if(el.hasAttribute('data-confirm-group-delete')){el.disabled=true;await removeGroup(el.dataset.confirmGroupDelete);$('#dialog').close();renderShelf();toast('已解散分组，书籍已回到主书架')}
 }catch(error){el.disabled=false;toast(error.message||'操作失败，请重试')}
});
