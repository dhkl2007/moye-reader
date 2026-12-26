# 墨页 2.1.1 · 分组书架

Android 8.0 及以上，包名 cn.moye.reader，版本码 211。与 2.1.0 签名证书一致。升级前请在旧版导出备份并保留原书，再直接覆盖安装。无需卸载。

## 如何整理

1. 在主书架导入小说。点「智能分组」查看建议。顶部可切换不同系列，下方勾选书籍、修改新组名称或选择已有分组。点「确认分组」仅处理当前建议中的勾选项。取消或关闭不生效。若有多组建议，逐组确认。
2. 主书架只展示分组和未分组的书。点分组封面进入独立书架，点「主书架」返回。主架搜索覆盖全部书籍，标出所属分组。组内搜索只查当前分组。
3. 在「整理书籍」中勾选多本书，选择目标分组或新建分组，再确认移动。选择「主书架（未分组）」可移出分组。也可以进入目标组，点「添加书籍」从其他位置选择。单本可使用书名旁的菜单。
4. 清空搜索并切回全部状态后，打开「整理书籍」，不勾选书籍，拖动左侧手柄或点上下箭头，点「保存顺序」。主书架有至少两个分组时可「调整分组顺序」。按书名或最近阅读排序只影响查看方式，切回「手动排序」显示已保存的顺序。
5. 解散分组需要确认，书籍回到主架，进度和书签保留。分组只影响墨页内部显示，不会移动或改名手机中的原文件。每本书归属一个分组，不支持多层嵌套。

## 识别与存储

书名规则在 dist/series.js，在本机识别卷次、上下册、番外、数字、副标题及相近前缀。导入样本以外的未分组书籍参与匹配。已归组书可用于识别同一系列的新卷，已有位置保持不变。规则可能漏掉完全不同名称的续作，或将相近书名归入同一建议。请在确认前核对，也可自行创建分组。

沿用 IndexedDB v4。组织和排序写入 groups 与 readingState，不重新写入章节。完整备份与仅进度备份都保留分组和顺序。轻量备份需要先重新导入原书。其他阅读功能参见 START-2.0.md，旧版版本号与 APK 校验值仅作历史记录。

## 构建和验证

使用 JDK 17 或 21、Android SDK Platform 35、Build Tools 35 和 Python 3.10+。签名材料保存在原始 1.3.2 工程的 signing 目录，未随新版工程提供。

```sh
python -X utf8 android/build.py --sdk /path/to/sdk --keystore /private/moye-release.jks --password-file /private/keystore-password.txt --out moye-reader-2.1.1.apk
npm install --no-save --ignore-scripts jsdom@26.1.0 fake-indexeddb@6.2.4
node tests/conflicts.cjs
node tests/series-test.cjs
node tests/stream-test.cjs
python -X utf8 tests/qa.py
```

打开 http://127.0.0.1:8933/check.html 检查全套回归，或单独打开 http://127.0.0.1:8933/folders.html 检查分组。使用独立的临时浏览器配置运行一次，重复测试时更换端口或使用新配置。

本次检查详见 QA-2.1.1.md。交叉测试使用 Node 24，依赖仅供测试。可在 node tests/conflicts.cjs 后追加旧版 dist 目录作为对照。

APK SHA-256 为 b04ce2967270f098e4f1969c6b7c38625cebc79f369184e1d4ce28307be956f5
