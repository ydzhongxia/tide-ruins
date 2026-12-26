# 《潮汐遗迹》v4.6.0 打包工程

交付成品见 [GitHub Releases](https://github.com/ydzhongxia/tide-ruins/releases/latest)；本目录只保留最小源码、锁文件与图标素材，不参与游戏运行。两套包装均内嵌最终正式网页版，不改玩法。

## PC · Electron portable

- 工程在 `pc/`：`main.js` 固定应用数据目录、收窄导航/窗口权限，标题页由内嵌 `app/index.html` 加载；`version.json`、`build/icon.ico`、`build/icon.png` 为版本与图标；应用图标由 `make_icons.py` 从游戏的小鲸灵像素图生成。
- 重建：安装 Node/npm 后在 `pc/` 执行 `npm ci`，再用 electron-builder 构建 `win portable x64`，产物写至 `release/pc/`；最终版使用 Electron 33.4.11、electron-builder 26.18.0。若网络慢，可设置 `ELECTRON_MIRROR`、`ELECTRON_BUILDER_BINARIES_MIRROR` 后重装/重试。
- `main.js` 的关键启动顺序：先自行 `mkdirSync` 并 `app.setPath('userData', …)`，再 `requestSingleInstanceLock()`。默认目录为 `%APPDATA%\TideRuins`；`TIDE_RUINS_USER_DATA` 只用于隔离测试。启动打包后的 Electron 时应移除 DSH/Node 继承的 `ELECTRON_RUN_AS_NODE=1`。
- 成品已实测进入活海床、键盘移动与配乐解码；测试用 `--no-sandbox --disable-gpu --remote-debugging-port=9244` 和独立数据目录只用于当前自动化桌面环境，正式普通桌面启动不需要这些参数。

## Android · Capacitor + Gradle

- 工程在 `android/`。`capacitor.config.json` 的 `plugins.SystemBars.insetsHandling="disable"` 交给 `MainActivity` 统一处理沉浸式，避免 Capacitor 在部分旧 WebView 上给装饰视图/网页加内边距。`MainActivity.onCreate` 先 `EdgeToEdge.enable`，等视图挂载后隐藏系统栏，并在 `onWindowFocusChanged` 再次应用；边缘滑动仍可临时唤出系统栏。`styles.xml` 使用深色窗口底，启动画面与图标资源由 `make_android_resources.py` 生成。
- `android/android/` 是 `npx cap add android` 生成后修改过的原生工程：包名 `com.jingjing.tideruins`，versionCode 46 / versionName 4.6.0，强制横屏，release 使用本地专用密钥签名。`www/index.html` 是正式版副本，`cap sync android` 会把它和含 SystemBars 配置的 `capacitor.config.json` 复制进原生资源。标准 Android 忽略规则排除的 Capacitor 生成配置（如 `capacitor.config.json`、`capacitor.plugins.json` 和 Cordova 桥接模块）不纳入仓库；首次重建请先在 `android/` 执行 `npm ci`，再把整个 `android/android/` 复制到 ASCII 构建目录并执行 `npx cap sync android`，以恢复这些生成文件。
- 构建工具链：JDK 21、Android SDK platform 37 / build-tools 37.0.0（构建过程可能还会取 36.0.0）、platform-tools、Gradle 9.8.2。Capacitor 9.2.1 模板的 Gradle wrapper 会自动下载发行包；本机网络下载慢时曾直接使用同版本官方/镜像发行包运行 `gradle.bat --no-daemon assembleRelease --console=plain`，并以 `GRADLE_USER_HOME` 隔离缓存。
- **Windows 路径注意**：Android Gradle Plugin 拒绝工作区中文路径（`Failed to apply plugin 'com.android.internal.application' ... non-ASCII`）。重建时把 `android/android` 复制到纯 ASCII 临时目录，例如 `D:\tide-ruins-build\android-src\android`；同时将 `keystore/` 与 `keystore.properties` 放到该临时目录的父级，把 `node_modules` 以目录联接放到同一父级，保持模板里的相对路径。构建后仅把 `app/build/outputs/apk/release/app-release.apk` 复制回 `release/android/`。本轮临时工具链完成后已清理，磁盘上不保留该目录。
- 签名材料 `android/keystore/tideruins-release.jks` 与 `android/keystore.properties`（密码是本地随机值）只供本机更新签名，**不要放进分发压缩包或提交到别处**。开源仓库与发布压缩包有意不含它们；自行重建时请另生成密钥，或只在可信的本机环境补回。成品由 `apksigner verify` 验证 v2 签名；若重新生成密钥，覆盖安装会因签名不同失败。APK 使用系统 WebView，无额外原生 ABI 库。
- 成品实测在 Android 15（API 35，Pixel 6 模板，2400×1080 横屏）安装启动、触屏开始、虚拟摇杆拖动与 AAudio 播放正常；没有在实体手机上实拍。首见系统全屏手势提示属于 Android 的一次性提示。验收截图为 `tide-ruins/shots/312-android-installed-title.png`、`313-android-installed-dive.png`、`314-android-touch-move.png`。

## 维护提醒

1. 改网页版后先重跑正式离线验收并复制新正式 HTML 到两套 `app/index.html`、`www/index.html`，再重打包；本轮两个内嵌副本 SHA-256 均为 `25BD699DB8CA7DCC21BE8F8B5C29835587AA42BB6C0CC5AD6164ABBADF7DA0B3`，未改任何游戏脚本。
2. 只交付 `release/pc/` 下的单个 exe 与 `release/android/` 下的单个 apk；不要分发 `node_modules`、`win-unpacked`、构建缓存、keystore 密码。每次替换成品后同步更新发布页的 `SHA256SUMS.txt` 和 README 中的大小、指纹。
