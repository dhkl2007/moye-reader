# 墨页 2.3.0

Android 8.0 起，包名 cn.moye.reader，版本号 230。先导出备份，再直接覆盖安装。不要卸载或清除应用数据。首次启动会迁移旧版的书架及 2.2 卷架数据。旧版备份未包含的封面无法通过旧备份找回。

## 使用

- 书架管理里可查看智能分组建议，确认后归组。支持移动、排序、撤销部分整理操作。删除先进入回收站，彻底删除后无法撤销。
- EPUB 可按分卷提取插图。自动识别可能出错，可手动校对卷名、卷界与封面。无图纯文本无法提取插图。
- 通过系列目录或合订本跨卷阅读，支持系列搜索和按章节估算的进度。分页模式会随字号重排，纸张效果采用透视动画。
- 完整备份含正文、回收站、封面、合订本和外观，文件上限 100 MiB。轻量备份不含正文、图片、字体和回收站。保留原书文件。
- START 和 QA 历史文档记录先前版本，以本说明为准。

## 本地构建

准备 JDK、Python 3.12、Android SDK 35 和 Build Tools 35.0.0。在项目根目录执行以下命令。需自行提供别名为 moye 的签名库及密码文件，工程包不含密钥。使用不同证书构建的版本无法覆盖原应用。

    python android/build.py --sdk SDK_PATH --keystore KEYSTORE_PATH --password-file PASSWORD_PATH --out moye.apk

## 测试

使用 Node 24，安装 jsdom@26.1.0 和 fake-indexeddb@6.2.4。先运行 node tests/volumes23.cjs，再运行 node tests/volume-ui.cjs 和 node tests/conflicts.cjs。三项也可追加解包后的 assets/www 目录。浏览器测试入口为 python tests/qa.py 8933，访问 http://127.0.0.1:8933/check.html 。

签名包内资源离线检查通过 26 项解析、8 项界面集成与 24 项冲突测试。开发期间浏览器分页与封面 11 项通过。性能组仅在较早一轮完成。未进行 Android 真机覆盖安装、系统返回键和长时间阅读实测。
