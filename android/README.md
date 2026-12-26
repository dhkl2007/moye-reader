# 墨页 Android 1.3.0

离线 APK，包名 cn.moye.reader，最低 Android 8.0（API 26），target API 35。
建议使用已更新的 Android System WebView。内置网页与 EPUB 图文引擎，无需网站登录，无 INTERNET、存储、联系人等权限。

- 通过系统文件选择器导入 EPUB / TXT / Markdown / HTML 或 JSON 备份，可多选。
- 备份通过 Android 的“创建文档”保存，恢复继续使用原有 JSON 格式。
- 原书图文、纯文字、书签、进度、阅读设置保存在 App 私有 WebView 数据中。
- 返回键先关闭弹窗或阅读器，再退出 App。卸载会清除 App 本地数据，请先导出备份。
- 网站和 APK 数据空间独立。网站“阅读设置 → 导出备份”，再在 APK 中“恢复备份”即可迁移。

## 构建

需要 JDK 17、Android SDK Platform 35 与 Build Tools 35.0.0（官方源）。不需要 Gradle 或第三方原生依赖。

```sh
python3 build.py --sdk /path/to/android-sdk --keystore /path/to/moye-release.jks --password-file /path/to/keystore-password.txt --out moye-reader-1.3.0.apk
```

源码包中的 web/ 是本次网页资源快照。仓库内运行则默认从 ../dist/ 复制。脚本仅对打包副本增加 Android 备份桥接、禁用 Service Worker 并调整 App 文字，不修改网站。
签名别名：moye。后续更新必须使用相同包名和签名，并提高 AndroidManifest.xml 的 versionCode。

## 验证范围

已完成 Java 编译、DEX 转换、资源打包、ZIP 对齐与 APK v2/v3 签名校验；网页版本已通过 33 项格式/图文检查。当前环境没有 Android 设备或模拟器，尚未进行真机启动、文件选择和系统备份对话框测试。

## 开源许可

web/vendor/ 保留 JSZip、Marked、Foliate.js 原许可证与固定版本信息。自制 Android 容器代码随本源码包提供，供本应用开发修改。
