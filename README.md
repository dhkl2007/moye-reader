# 墨页 MOYE
独立实现的中文小说阅读 Web APP。使用原生 HTML/CSS/JavaScript、IndexedDB，本地打包 JSZip 3.10.1 与 Marked 17.0.5（MIT），无需运行时 CDN。

## 功能
支持 EPUB 2/3 原书图文阅读及 Markdown、HTML 格式阅读，可切换纯文字，以及 TXT 导入（UTF-8 / GB18030 / UTF-16，20MB/本）、自动分章与长章分节、书架筛选与搜索、阅读位置记忆、章节跳转、书签、字号/行高/字体/纸张主题、JSON 导出与恢复、PWA 清单和离线资源缓存。内置五篇专门创作的完整原创微型小说。

## 参考
- https://github.com/readest/readest ：参考书库、书签和阅读排版的功能组织。该项目为 AGPL-3.0；本项目没有复制其源码、图标或其他素材。
- https://github.com/Stuk/jszip ：本地打包 3.10.1；许可证见 dist/vendor/JSZip-LICENSE.md。
- https://www.w3.org/TR/epub-33/ ：EPUB 容器、清单和阅读顺序。
- https://github.com/johnfactotum/foliate-js ：本地集成 EPUB 解析器、CFI 定位、流式与固定版式渲染器（MIT）；固定提交 78914aef4466eb960965702401634c2cb348e9b1。许可证与本地补丁说明见 dist/vendor/foliate/。原书 iframe 禁用脚本，加载前清理主动内容并注入 CSP。
- https://github.com/raikyou/novel-parser ：参考中英文章节规则的思路；未复制源码。
- https://github.com/markedjs/marked ：本地集成 17.0.5 的词法解析器，用真实 Markdown token 区分标题、引用和代码；许可证见 dist/vendor/Marked-LICENSE.md。
- 核实日期：2026-10-22。

## 本地运行
使用任意静态 HTTP 服务器托管 dist/，例如 `python3 -m http.server 8080 --directory dist`。使用 localhost 或 HTTPS 以启用 Service Worker。

## 数据与限制
数据保存在当前浏览器 IndexedDB。清除站点数据会删除书籍，请先导出备份。备份包含完整书籍、原书资源、进度及书签（JSON 备份恢复上限 100 MB）；恢复合并书库，相同 ID 采用备份内容。阅读偏好保存在 localStorage，备份恢复时一并恢复。无服务端同步或在线书源。已有 Android 容器，当前性能优化源码尚未打包新 APK。EPUB 按 OPF spine 顺序读取正文和元数据，优先使用 EPUB 3 nav 或 EPUB 2 NCX 的目录锚点分章，支持同一正文文件包含多个章节；无有效目录时回退 HTML 标题或文本规则。原书图文模式保留内嵌图片、CSS、表格、字体与竖排，固定版式按画布适配并提供整页/适合宽度/原始大小缩放；不支持混合版式和交互脚本。图像型 EPUB 及 SVG spine 可阅读，不做 OCR；DRM 不在本次支持范围。HTML/Markdown 支持格式与内嵌栅格图片；单独导入文件的相对路径图片没有配套文件，不能显示，外部网络资源不加载。文字提取单个解压文件限制 8 MB、累计 40 MB；图文模式资源单项 16 MB、累计 100 MB。PWA 安装入口与离线能力受浏览器及托管登录环境影响。支持浏览器内查看，可根据后续需求用原生外壳打包。

## 分章策略
- TXT：支持中英文、中文大小写数字、全角与空格标题；重复目录、连续编号列表和叙述句过滤。规则属于启发式，特殊排版仍可能需要调整模式。
- Markdown：基于 Marked token，代码块、缩进代码、引用中的标题不分章；支持 Setext 标题与引用链接。
- HTML：按真实标题层级拆分，无标题时回退文本规则；代码和引用内容不参与章名推断。
- EPUB：目录锚点去重、中文片段标识、NCX 回退、前言保留，始终按 spine 阅读顺序。
- 过长章节优先按段落、句末续分；不截断 UTF-16 代理对，保留续节标识。
- 阅读设置提供智能、主标题、所有标题三种模式。重新导入同一文件时先预览新目录，再更新原书；按正文尝试迁移进度和书签，无法精确定位时使用近似位置。更新前可导出备份。

## 图文阅读
新导入 EPUB、HTML、Markdown 默认打开原书图文，在阅读器右上角切换纯文字。两种模式独立保存阅读位置；图文书签采用 EPUB CFI（流式 EPUB）或页面/比例位置（固定版式、HTML/Markdown）。图文模式保持原书字体与配色，可调整流式正文字号、行距；固定版式请使用底部缩放。原书资源以 base64 随书保存到 IndexedDB，不保存临时 Blob URL。旧书需重新导入并更新目录与原书资源。不同浏览器对复杂 CSS、字体的支持存在差异；当前不保证像素级复现所有出版社排版。

## 格式解析测试
`tests/importers-test.js` 与 `tests/chapter-cases.js` 为浏览器回归测试。临时复制 `tests/importers.html` 到 `dist/importer-qa.html`，另将两份测试 JS 复制到 dist/，打开 `/importer-qa.html` 并点击“运行导入测试”。测试页面不随部署发布。

验证结果：27 项浏览器解析测试全部通过，覆盖 EPUB 2/3、目录锚点、中文路径、DRM 和损坏文件报错、解压上限、HTML 安全提取、Markdown 结构、TXT 解码与误判、长章文字保留以及进度迁移。实际文件选择器验证 Markdown 从 4 节更新为 2 章，书签迁移到正确章节，刷新后仍可跳转并保留原文。

## 图文渲染测试
`tests/make-rich-fixtures.py` 生成自制 EPUB 和 Markdown 样本（需 Pillow）；`tests/rich-test.html` / `tests/rich-test.js` 是浏览器测试入口。临时复制到 dist/rich-qa.html、dist/rich-test.js，并将样本放到 dist/qa-fixtures/。测试入口和样本不发布。

6 项专项检查全部通过：主动内容清理、插图实际解码及 CSS/表格、目录/竖排/CFI 恢复、固定版式翻页和缩放、SVG 页面、Markdown 格式与序列化。实际 UI 验证导入、模式切换、刷新后图文书签跳转、12 本书完整备份导出与恢复，并确认恢复后原书图片和样式仍然可读。原有 27 项分章解析测试再次全部通过。

## 20 MiB TXT 性能优化

TXT 使用后台线程解码/分章，导入后目录与正文分开存储，按需读取当前章并预读相邻章；阅读状态独立写入，目录分页。IndexedDB v3 自动迁移旧 TXT，并保持 moye-v1 JSON 备份兼容。详见 [性能与验证记录](docs/PERFORMANCE-20MB.md)。当前未打包新版 APK。

## 书籍分组

书架支持新建、自定义命名、重命名与删除分组。书籍「⋯」菜单可调整所属分组；组名和归属随 JSON 备份保存。删除分组会保留书籍。分组存储使用 IndexedDB v4，兼容旧书及旧备份；不会为调整分组重写大文本正文。详见 [分组说明](docs/BOOK-GROUPS.md)。

## 阅读方式与翻页（1.3.2）

Aa 设置中可选「翻页阅读」或「下滑阅读」。翻页方式支持左右点按区、左右滑动、页级按钮和可关闭的滑动动画；下滑方式可上下滚动并关闭翻页手势。设置随备份保存。详见 [阅读方式和验证](docs/READING-MODES-AND-TURNS.md)。固定版式保持原书页面，下滑仅在当前页内进行。
