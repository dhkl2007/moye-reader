'use strict';
// The original chapter store retains ownership of soft-deleted books.
let recycled=[],shelfHistory=[];
let pendingShelf=null
function onceShelf(fn){
 return function(...args){
  if(pendingShelf){
   if(pendingShelf.operation===fn&&pendingShelf.args.length===args.length&&args.every((a,i)=>a===pendingShelf.args[i]))return pendingShelf
   return Promise.reject(Error('正在整理，请稍后再试'))
  }
  pendingShelf=Promise.resolve().then(()=>fn(...args)).finally(()=>pendingShelf=null)
  pendingShelf.operation=fn;pendingShelf.args=args
  return pendingShelf
 }
}
for(const name of ['recycleBook','undoShelf','purgeBook'])window[name]=onceShelf(window[name])
function snapshotShelf(){
 return {groups:groups.map(g=>({...g})),rows:[...books,...recycled].map(b=>({id:b.id,groupId:b.groupId||'',shelfOrder:b.shelfOrder,trashedAt:b.trashedAt||0}))};
}
function rememberShelf(s){shelfHistory.push(s);if(shelfHistory.length>15)shelfHistory.shift()}
function historyWrap(fn){
 return async function(...args){
  const previous=snapshotShelf(),res=await fn(...args);
  rememberShelf(previous);return res
 }
}
writeShelfChanges=historyWrap(writeShelfChanges);
removeGroup=historyWrap(removeGroup);
saveGroupName=historyWrap(saveGroupName);
async function undoShelf(){
 const last=shelfHistory.at(-1);if(!last)throw Error('没有可撤销的整理操作')
 const map=new Map([...books,...recycled].map(b=>[b.id,b]))
 const valid=new Set(last.groups.map(g=>g.id))
 const known=new Set(last.rows.map(r=>r.id))
 const preserve=groups.filter(g=>!valid.has(g.id)&&[...map.values()].some(b=>!known.has(b.id)&&b.groupId===g.id))
 const restored=last.groups.concat(preserve)
 const updates=last.rows.filter(r=>map.has(r.id)).map(r=>({...map.get(r.id),...r}))
 await new Promise((ok,bad)=>{
  const tx=db.transaction(['readingState','groups'],'readwrite')
  tx.oncomplete=ok;tx.onabort=()=>bad(Error('撤销失败'))
  const gs=tx.objectStore('groups');gs.clear();for(const g of restored)gs.put(g)
  for(const b of updates)tx.objectStore('readingState').put(readingState(b))
 })
 for(const b of updates)Object.assign(map.get(b.id),b)
 groups=restored;books=[...map.values()].filter(b=>!b.trashedAt);recycled=[...map.values()].filter(b=>b.trashedAt)
 shelfHistory.pop();if(!folderById(currentFolder()))selectedGroup='all';render()
}
async function recycleBook(id,restore=false){
 const book=(restore?recycled:books).find(b=>b.id===id);if(!book)throw Error('书架已更新')
 const previous=snapshotShelf(),change={...book,trashedAt:restore?0:Date.now()}
 if(restore&&!folderById(book.groupId))change.groupId=''
 await saveState(change)
 Object.assign(book,change)
 if(restore){recycled=recycled.filter(b=>b.id!==id);books.push(book)}
 else {books=books.filter(b=>b.id!==id);recycled.push(book)}
 rememberShelf(previous);render()
}
async function purgeBook(id){
 if(!recycled.some(b=>b.id===id))throw Error('只能彻底删除回收站里的书')
 await deleteBook(id);recycled=recycled.filter(b=>b.id!==id);shelfHistory=[];render()
}
function host23(){
 return {
  inShelf:()=>view==="shelf",isReading:()=>!!active,books:()=>books,groups:()=>sortedGroups(),folder:()=>currentFolder(),hiddenBooks:()=>recycled,
  text:(b,i)=>getTextChapter(b,i),save:async b=>{if(books.includes(b))await saveState(b)},
  native:b=>openBook(b.id),recycle:recycleBook,purge:purgeBook,undo:undoShelf,
  undoCount:()=>shelfHistory.length,
  async order(ids){await writeShelfChanges([],ids.map((id,i)=>({...books.find(b=>b.id===id),shelfOrder:i})));sort='manual';render()},
  manage(id){const el=document.createElement('button');el.dataset.menu=id;document.body.append(el);el.click();el.remove()},
  sync(id,search,status,sorting){selectedGroup=id||'all';query=search;filter=status;sort=sorting;renderGrid()},
  enter:id=>enterFolder(id),action(name){
   if(name==='import')return $('#fileInput').click()
   if(name==='new')return groupEditor()
   if(name==='smart')return smartReview()
   if(name==='folders')return arrange(true)
   if(name==='manage'||name==='add')return document.querySelector('[data-fold="'+name+'"]')?.click()
   if(name==='rename'||name==='dissolve')return document.querySelector(name==='rename'?'#renameGroup':'#deleteGroup')?.click()
   if(['settings','stats','marks','about'].includes(name)){view=name;render();window.scrollTo(0,0)}
  },
  ordered:()=>visibleBooks(),filtered:()=>({query,filter,sort}),
  bookmark(b){if(!books.includes(b))return;const marks=b.marks||[];if(marks.some(m=>!m.rich&&m.chapter===b.chapter&&Math.abs(m.ratio-b.ratio)<.005))throw Error('这里已有书签')
    const copy={...b,marks:[...marks,{chapter:b.chapter,ratio:b.ratio,time:Date.now()}]}
    return saveState(copy).then(()=>b.marks=copy.marks)
  }
 }
}
