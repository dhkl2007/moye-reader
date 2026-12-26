
const out=document.querySelector('#output');let passed=0;
function assert(ok,msg){if(!ok)throw Error(msg)}
const txtParse=t=>[{title:'正文',text:t}];
async function parse(name,body){return MoyeImport.parseFile(new File([body],name),txtParse)}
async function book({v=3,drm=false,font=false,nohead=false,big=false}={}){
 const z=new JSZip();z.file('mimetype','application/epub+zip',{compression:'STORE'});
 z.file('META-INF/container.xml','<?xml version="1.0"?><container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
 z.file('OPS/book.opf',`<package xmlns="http://www.idpf.org/2007/opf" version="${v}.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>EPUB 导入验证</dc:title><dc:creator>墨页测试</dc:creator></metadata><manifest><item id="two" href="Text/ch2.xhtml" media-type="application/xhtml+xml"/><item id="one" href="Text/%E7%AC%AC%E4%B8%80%E7%AB%A0.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" ${v===3?'properties="nav"':''}/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest><spine toc="ncx"><itemref idref="one"/><itemref idref="two"/></spine></package>`);
 z.file('OPS/nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body><nav><a href="Text/%E7%AC%AC%E4%B8%80%E7%AB%A0.xhtml#start">目录第一章</a><a href="Text/ch2.xhtml">目录第二章</a></nav></body></html>');
 z.file('OPS/toc.ncx','<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint><navLabel><text>NCX 第一章</text></navLabel><content src="Text/%E7%AC%AC%E4%B8%80%E7%AB%A0.xhtml"/></navPoint><navPoint><navLabel><text>NCX 第二章</text></navLabel><content src="Text/ch2.xhtml"/></navPoint></navMap></ncx>');
 z.file('OPS/Text/第一章.xhtml',`<html xmlns="http://www.w3.org/1999/xhtml"><body>${nohead?'':'<h1>第一章 启程</h1>'}<p>甲内容 &amp; 中文</p><p>${big?'a'.repeat(8*1024*1024):'保留第二段'}</p><script>window.evil=1<\/script><img src="https://invalid.example/track.png" alt="远山"/></body></html>`);
 z.file('OPS/Text/ch2.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><body>'+(nohead?'':'<h1>第二章 归来</h1>')+'<p>乙内容</p></body></html>');
 if(drm||font)z.file('META-INF/encryption.xml',`<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><CipherData><CipherReference URI="${drm?'OPS/Text/第一章.xhtml':'OPS/fonts/book.ttf'}"/></CipherData></EncryptedData></encryption>`);
 return z.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
async function test(name,fn){try{await fn();passed++;out.textContent+='\n✓ '+name}catch(e){out.textContent+='\n✗ '+name+': '+e.message;throw e}}
async function rejects(fn,part){try{await fn()}catch(e){assert(e instanceof MoyeImport.ImportError,'错误应能友好显示');assert(e.message.includes(part),e.message);return}throw Error('应拒绝此文件')}
document.querySelector('#run').onclick=async()=>{out.textContent='测试中';passed=0;try{
 await test('EPUB 3 元数据、spine 顺序、编码路径和脚本移除',async()=>{const b=await parse('test.epub',await book());assert(b.title==='EPUB 导入验证'&&b.author==='墨页测试','元数据');assert(b.chapters.length===2,'章节数');assert(b.chapters[0].title==='第一章 启程','spine 顺序');assert(b.chapters[0].text.includes('甲内容 & 中文'),'实体');assert(!b.chapters[0].text.includes('window.evil'),'脚本应移除');assert(b.format==='EPUB','格式')});
 await test('EPUB 3 无标题正文使用 nav 章节名',async()=>{const b=await parse('test.epub',await book({nohead:true}));assert(b.chapters[0].title==='目录第一章','nav 标题')});
 await test('EPUB 2 NCX 目录与字体混淆兼容',async()=>{const b=await parse('test.epub',await book({v:2,nohead:true,font:true}));assert(b.chapters[0].title==='NCX 第一章','NCX 标题')});
 await test('DRM 正文明确拒绝',async()=>rejects(async()=>parse('test.epub',await book({drm:true})),'DRM'));
 await test('损坏 EPUB 明确拒绝',async()=>rejects(()=>parse('bad.epub','not a zip'),'无法打开'));
 await test('缺少容器明确拒绝',async()=>{const z=new JSZip();z.file('a','x');await rejects(async()=>parse('bad.epub',await z.generateAsync({type:'uint8array'})),'container.xml')});
 await test('HTML 分章、元数据和危险元素移除',async()=>{const b=await parse('test.html','<!doctype html><html><head><title>HTML 书名</title><style>evil</style></head><body><h1>第一篇</h1><p>你好<b>世界</b></p><script>evil()<\/script><iframe src="https://invalid.example/"></iframe><h2>第二篇</h2><p>结束</p></body></html>');assert(b.title==='HTML 书名','标题');assert(b.chapters.length===2,'分章');assert(b.chapters[0].text==='你好世界','安全正文')});
 await test('Markdown 标题、强调、链接和代码块',async()=>{const b=await parse('test.md','# 旅行日记\n起点\n## 第一章\n**明天**去[远方](https://example.com)\n```txt\n# 不是章节\n```\n## 第二章\n终点');assert(b.chapters.length===3,'标题分章');assert(b.chapters[1].text.includes('明天去远方'),'正文提取');assert(b.chapters[1].text.includes('# 不是章节'),'代码保留')});
 await test('TXT 旧书 ID 与解码兼容',async()=>{const b=await parse('old.txt','中文');assert(b.id.startsWith('txt-'),'旧 ID');assert(b.chapters[0].text==='中文','TXT');const u=new Uint8Array([255,254,0x2d,0x4e,0x87,0x65]);assert((await parse('utf16.txt',u)).chapters[0].text==='中文','UTF16')});
 await test('扩展名与空内容错误',async()=>{await rejects(()=>parse('x.pdf','x'),'支持');await rejects(()=>parse('x.html','<img src="x">'),'没有可阅读')});
 await test('解压上限能中止高压缩率文本',async()=>rejects(async()=>parse('big.epub',await book({big:true})),'文本过大'));
 await optimizedCases();
 out.textContent+='\n全部通过：'+passed+' 项';
 }catch(e){out.textContent+='\n测试失败，停止';}};
