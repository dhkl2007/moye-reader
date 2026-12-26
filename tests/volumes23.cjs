const path=require('node:path'),fs=require('node:fs')
const src=fs.readFileSync(path.join(process.argv[2]||path.join(__dirname,'../dist'),'volumes23.js'),'utf8')
const [engine,archiveSupport]=new Function(src.slice(src.indexOf('function engine(){'),src.indexOf('function start(host){'))+'\nreturn [engine,archiveSupport]')()
function check(E,A){
 let total=0;const eq=(x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error([JSON.stringify(x),JSON.stringify(y)].join(' ≠ '));total++}
 for(const [title,v] of [['远山 第十二卷（下）.epub','第12卷 · 下'],['远山 第十二卷（上）.epub','第12卷 · 上'],['远山 Vol. 7.5','第7.5卷'],['远山 02','第2卷'],['远山 Ⅲ','第3卷'],['远山 第１２册','第12卷'],['远山 外传','外传'],['远山 下册','下册'],['三体',''],['1984',''],['第十章 风雪',''],['远山 第三部分',''],['远山 第100卷','第100卷'],['远山 Volume 3','第3卷']])eq(E.parse(title).label,v)
 eq(E.parse('长书名 第十二卷（下） 帝国来袭篇').sub,'帝国来袭篇')
 const ch=A.txt('第一卷 甲\n第一章 雨\n第一段\n第二章 月\n正文\n第二卷 乙\n第三章 山\n正文'),c=E.scan(ch)
 eq(c.map(x=>x.i),[0,3]);eq(E.locate(c,3,ch.length).cut.label,'第2卷');eq(E.locate(c,2,ch.length,.25).percent,75)
 eq(E.scan(['第一章','第二章','第三章','第一章'].map(title=>({title}))).map(x=>x.source),['推测','推测'])
 eq(E.scan([{title:'第一章'},{title:'第二章'}]),[])
 eq(E.audit(['云 01','云 02','云 05','云 05','云 7.5'].map(E.parse)),{gaps:['3–4'],duplicates:['第5卷']})
 eq(E.audit(['云 第三卷 上册','云 第三卷 下册'].map(E.parse)).duplicates,[])
 eq(A.resolve('OEBPS/Text/a.xhtml','../Images/b.jpg'),'OEBPS/Images/b.jpg');eq(A.resolve('a','https://any.invalid/a.png'),'')
 eq(A.txt('一段正文')[0].text,'一段正文')
 eq(A.txt('第一章 长文\n'+'字'.repeat(50000)+'\n第二章 结束\n正文').length,2)
 return total
}
console.log('PASS',check(engine(),archiveSupport()))