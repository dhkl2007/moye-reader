"""Generate temporary browser QA pages. Remove them from dist before publishing."""
from pathlib import Path
import base64,json
r=Path(__file__).resolve().parent.parent
d=r/'dist'; app=(d/'app.js').read_text()
fixtures={e:base64.b64encode(('\ufeff' if e=='utf-16le' else '').encode(e)+'第一章 编码\n正文。\n第二章 结束\n尾声。'.encode(e)).decode() for e in ['utf-16le','gb18030']}
script='const encodingFixtures='+json.dumps(fixtures)+';\n'+(r/'tests/performance-test.js').read_text()
(d/'performance-test.js').write_text(script)
(d/'performance-app.js').write_text(app.replace("indexedDB.open('moye-reader',4)","indexedDB.open('moye-performance-v4-qa',4)").replace("if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})",''))
(d/'performance.html').write_text((d/'index.html').read_text().replace('src="app.js"','src="performance-app.js"').replace('</body>','<script src="performance-test.js"></script></body>'))
func=app[app.index('function openDB()'):app.index('// Three formatted')].replace("indexedDB.open('moye-reader',4)","indexedDB.open(migrationName,4)")
body=(r/'tests/migration-test.js').read_text()
(d/'migration-qa.html').write_text('<!doctype html><meta charset="utf-8"><button id="run">验证旧数据库升级</button><pre id="out"></pre><script>let db,migrationName;const toast=console.log,chapterHTMLCache=new Map();\n'+func+'\n'+body+'</script>')
