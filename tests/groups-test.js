/* Run only in the isolated groups QA page generated below. */
const runGroups=document.createElement('button');runGroups.id='runGroups';runGroups.textContent='运行分组检查';runGroups.style.cssText='position:fixed;right:10px;top:10px;z-index:10000;background:white;padding:20px';document.body.prepend(runGroups);
const groupResults=document.createElement('pre');groupResults.id='groupResults';groupResults.style.cssText='position:fixed;inset:80px 20px 20px 260px;z-index:10000;background:white;overflow:auto;pointer-events:none';document.body.prepend(groupResults);
runGroups.onclick=async()=>{runGroups.disabled=true;let checks=[];const check=(s,ok)=>{if(!ok)throw Error(s);checks.push('PASS '+s);groupResults.textContent=checks.join('\n')};try{
 const g=await saveGroupName('科幻'),other=await saveGroupName('历史');
 check('自定义名称保存',groups.some(x=>x.id===g.id&&x.name==='科幻'));
 let duplicate=false;try{await saveGroupName(' 科幻 ')}catch{duplicate=true}check('重复名称拒绝',duplicate);
 let empty=false;try{await saveGroupName('   ')}catch{empty=true}check('空白名称拒绝',empty);
 const b={id:'qa-groups-book',format:'TXT',title:'测试小说',author:'QA',chapters:[{title:'第一章',text:'正文完整保留。'}],chapter:0,ratio:.4,marks:[{chapter:0,ratio:.2,time:123}],added:Date.now()};await saveBook(b);books.push(b);
 await assignBookGroup(b.id,g.id);selectedGroup=g.id;
 check('分组筛选仅显示组内书籍',groupBooks().length===1&&groupBooks()[0].id===b.id);
 const row=await dbOp('readonly',s=>s.get(b.id));check('移动分组不改写正文记录',row.groupId===undefined&&row.textStorage===1&&(await getTextChapter(b,0)).text==='正文完整保留。');
 await saveGroupName('太空科幻',g.id);check('重命名保持书籍归属',b.groupId===g.id&&groups.find(x=>x.id===g.id).name==='太空科幻');
 db.close();db=await openDB();groups=await dbOp('readonly',s=>s.getAll(),'groups');books=await readBooks();
 check('数据库关闭重开后名称与归属保留',groups.find(x=>x.id===g.id).name==='太空科幻'&&books.find(x=>x.id===b.id).groupId===g.id);
 const backup=await backupData();check('备份含组名与归属',backup.groups.some(x=>x.id===g.id)&&backup.books.find(x=>x.id===b.id).groupId===g.id);
 await removeGroup(g.id);check('删除组保留正文和进度书签',books.find(x=>x.id===b.id).groupId===''&&books.find(x=>x.id===b.id).ratio===.4&&books.find(x=>x.id===b.id).marks.length===1&&(await getTextChapter(books.find(x=>x.id===b.id),0)).text==='正文完整保留。');
 await restoreBackup(new File([JSON.stringify(backup)],'groups.json'));check('恢复分组备份',groups.some(x=>x.id===g.id)&&books.find(x=>x.id===b.id).groupId===g.id);
 const legacy={format:'moye-v1',books:backup.books.map(x=>{const {groupId,...legacy}=x;return legacy})};await restoreBackup(new File([JSON.stringify(legacy)],'old.json'));check('旧备份保留现有分组',books.find(x=>x.id===b.id).groupId===g.id);
 const incoming=[validateBook({...backup.books[0],groupId:g.id})];const merged=prepareGroupRestore({groups:[{id:g.id,name:'不同名称'}],books:incoming},incoming);check('备份同 ID 不同名时保留两组',merged.some(x=>x.id===g.id&&x.name==='太空科幻')&&merged.some(x=>x.id===incoming[0].groupId&&x.name==='不同名称')&&incoming[0].groupId!==g.id);
 let invalid=false;try{prepareGroupRestore({groups:[{id:'all',name:'错误组'}],books:[]},[])}catch{invalid=true}check('无效分组备份拒绝',invalid);
 await removeGroup(g.id);await removeGroup(other.id);await deleteBook(b.id);books=books.filter(x=>x.id!==b.id);render();groupResults.textContent=checks.join('\n')+'\n全部通过：'+checks.length+' 项';
 }catch(e){groupResults.textContent=checks.join('\n')+'\nFAIL '+e.stack}finally{runGroups.disabled=false}};
