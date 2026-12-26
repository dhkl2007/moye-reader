from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from PIL import Image, ImageDraw
from io import BytesIO
out=Path('/workspace/scratch/moye-rich-checks');out.mkdir(exist_ok=True)
im=Image.new('RGB',(900,380),'#dbe8df');d=ImageDraw.Draw(im);d.ellipse((680,30,780,130),fill='#f5cb82');d.polygon([(0,300),(230,70),(420,290),(600,110),(900,320),(900,380),(0,380)],fill='#538675');d.polygon([(0,340),(320,190),(580,350),(760,230),(900,320),(900,380),(0,380)],fill='#315d52');buf=BytesIO();im.save(buf,format='PNG');img=buf.getvalue()
container='<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
def make(name,fixed=False,svg=False):
 with ZipFile(out/name,'w',ZIP_DEFLATED) as z:
  z.writestr('OPS/mountain.png',img);z.writestr('mimetype','application/epub+zip');z.writestr('META-INF/container.xml',container)
  title='山色图文志' if not fixed else '山色画册 · 固定版式'
  if svg:title='SVG 单页画册'
  media='image/svg+xml' if svg else 'application/xhtml+xml';ext='svg' if svg else 'xhtml'
  z.writestr('OPS/book.opf',f'''<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">urn:uuid:moye-rich-test</dc:identifier><dc:title>{title}</dc:title><dc:creator>墨页图文测试</dc:creator>{'<meta property="rendition:layout">pre-paginated</meta><meta property="rendition:spread">none</meta>' if fixed or svg else ''}</metadata><manifest><item id="one" href="one.{ext}" media-type="{media}"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/><item id="pic" href="mountain.png" media-type="image/png"/></manifest><spine><itemref idref="one"/>{'' if svg else '<itemref idref="two"/>'}</spine></package>''')
  z.writestr('OPS/style.css','body{font-family:serif;color:#254b40;background:#faf8f0;margin:32px}h1{color:#315d52;font-size:34px;border-bottom:3px solid #d3ac70;padding-bottom:14px}figure{margin:20px 0}img{width:100%}figcaption{font-size:14px;color:#6c7d6c;text-align:center}table{border-collapse:collapse;width:100%;font-size:16px}td,th{border:1px solid #b7c9bc;padding:10px}th{background:#e1eadf}.callout{border-left:4px solid #ba915a;padding:10px 18px;background:#f0ead8}.fixed{position:absolute;left:40px;right:40px;top:30px}.vertical{writing-mode:vertical-rl;height:400px}')
  body='<h1>第一章 · 远山来信</h1><figure><img src="mountain.png" alt="远山插图"/><figcaption>图 1 · 青山与落日，保留原书图片与图注</figcaption></figure><p class="callout">山河有色，文字有声。原书的图片、样式和表格，应该一起被读到。</p><table><tr><th>地点</th><th>季节</th></tr><tr><td>南山</td><td>初秋</td></tr></table><p><a href="two.xhtml#note">前往第二章与注释 →</a></p>'
  if fixed:body='<div class="fixed">'+body+'</div>'
  one=f'<html xmlns="http://www.w3.org/1999/xhtml"><head><meta name="viewport" content="width=800, height=1000"/><link rel="stylesheet" href="style.css"/></head><body>{body}<script>parent.document.body.dataset.compromised="yes";</script><img src="https://invalid.example/tracker.png" onerror="parent.alert(1)"/></body></html>'
  if svg:one='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><rect width="800" height="1000" fill="#dbe8df"/><circle cx="570" cy="240" r="100" fill="#ebbd6c"/><path d="M0 900L350 200L800 900Z" fill="#315d52"/><text x="80" y="100" font-size="50">山色画册</text></svg>'
  z.writestr('OPS/one.'+ext,one)
  z.writestr('OPS/two.xhtml','<html xmlns="http://www.w3.org/1999/xhtml"><head><meta name="viewport" content="width=800, height=1000"/><link rel="stylesheet" href="style.css"/></head><body><h1 id="note">第二章 · 风过书页</h1><p class="vertical">山色入窗来，微风翻书页。竖排文字与原书样式一起保留。</p><p><a href="one.'+ext+'">返回第一章</a></p></body></html>')
  z.writestr('OPS/nav.xhtml',f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="one.{ext}">第一章 远山来信</a></li>{"" if svg else "<li><a href=\"two.xhtml#note\">第二章 风过书页</a></li>"}</ol></nav></body></html>')
make('illustrated.epub');make('fixed-layout.epub',True);make('svg-only.epub',True,True)
(out/'formatted.md').write_text('# 图文笔记\n\n**粗体**、*斜体*与表格。\n\n| 地点 | 季节 |\n| --- | --- |\n| 南山 | 秋 |\n\n> 静下心来，读一页书。\n')
print(out)
