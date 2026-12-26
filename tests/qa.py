"""python -X utf8 tests/qa.py, then visit http://127.0.0.1:8933/check.html"""
from pathlib import Path
import shutil,sys,tempfile,http.server,functools,base64,json,time
here=Path(__file__).resolve().parent
src=here.parent
temp=tempfile.TemporaryDirectory()
d=Path(temp.name)
shutil.copytree(src/'dist',d,dirs_exist_ok=True)
for f in here.glob('*.*'):
 if f.suffix in ['.js','.html']:shutil.copy2(f,d/f.name)
shutil.copytree(here/'fixtures'/'rich',d/'qa-fixtures')
app=(d/'app.js').read_text(encoding='utf8').replace("if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})",'')
index=(d/'index.html').read_text(encoding='utf8')
fixtures={e:base64.b64encode(('\ufeff' if e=='utf-16le' else '').encode(e)+'第一章 编码\n正文。\n第二章 结束\n尾声。'.encode(e)).decode() for e in ['utf-16le','gb18030']}
stamp=str(time.time_ns())
for name in ['groups','turn','performance','edition','folders','cross','pagination','demo']:
 script='' if name=='demo' else '<script>const encodingFixtures='+json.dumps(fixtures)+'</script><script src="'+name+'-test.js"></script>'
 (d/(name+'-app.js')).write_text(app.replace('moye-reader','qa-'+name+('-'+stamp if name in ('folders','cross') else '')).replace('moye-initialized','qa-init-'+name).replace('moye-prefs','qa-settings-'+name),encoding='utf8')
 (d/(name+'.html')).write_text(index.replace('src="app.js"','src="'+name+'-app.js"').replace('</body>',script+'</body>'),encoding='utf8')
func=app[app.index('function openDB()'):app.index('// Three formatted')].replace("indexedDB.open('moye-reader',5)","indexedDB.open(migrationName,5)")
body=(here/'migration-test.js').read_text(encoding='utf8')
(d/'migration.html').write_text('<!doctype html><meta charset="utf-8"><button id="run">验证旧数据库升级</button><pre id="out"></pre><script>let db,migrationName;const toast=console.log,chapterHTMLCache=new Map();\n'+func+'\n'+body+'</script>',encoding='utf8')
(d/'check.html').write_text("""<!doctype html><meta charset="utf-8"><style>pre{background:#eee;white-space:pre-wrap}iframe{width:1100px;height:800px}</style><h2>墨页测试</h2><pre id="out"></pre><iframe></iframe>
<script>
const frame=document.querySelector('iframe'),out=document.querySelector('#out');
async function run(){
 for(const [name,button,result] of [['pagination','','pageResult'],['importers','run','output'],['rich-test','run','output'],['migration','run','out'],['groups','runGroups','groupResults'],['folders','','result21'],['cross','','crossResult'],['turn','runTurnTests','turnResult'],['edition','','report'],['performance','runPerformance','performanceResult']]){
  let start=Date.now(),clicked=false;
  await new Promise(r=>{frame.onload=r;frame.style.width=name==='pagination'?'390px':'1100px';frame.src=name+'.html'});
  const d=frame.contentDocument;
  const pre=document.createElement('details');pre.innerHTML='<summary></summary><pre></pre>';out.append(pre);
  while(true){
   await new Promise(r=>setTimeout(r,100));
   if(!clicked&&button&&d.getElementById(button)&&(!d.querySelector('#main')||d.querySelector('#bookGrid'))){clicked=true;d.getElementById(button).click()}
   const t=d.getElementById(result)?.textContent||'';
   const lines=t.trim().split('\\n');
   pre.firstChild.textContent=name+' '+(lines.at(-1)||'running');pre.lastChild.textContent=t;
   if(/FAIL|✗|失败，停止/.test(t)){pre.open=true;break}
   if(Date.now()-start>35000){pre.firstChild.textContent=name+' FAIL 超时';pre.open=true;break}
   if(/全部通过|迁移通过/.test(t)||name==='performance'&&t.startsWith('{')||name==='migration'&&t.includes('v4')||Date.now()-start>35000)break;
  }
 }
 frame.remove();out.append('测试结束');
}
run();
</script>""",encoding='utf8')
server=http.server.ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 else 8933),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(d)))
server.serve_forever()
