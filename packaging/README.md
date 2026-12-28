# 《潮汐遗迹》v8.0.0 打包工程

交付成品见 [GitHub Releases v8.0.0](https://github.com/ydzhongxia/tide-ruins/releases/tag/v8.0.0)；旧版 v6、v4 的 Release 与附件保持不动。本目录只保留源码、锁文件与图标素材；两套包装都内嵌最终正式网页版，不修改玩法。

## PC · Electron portable

- 工程在 `pc/`：`main.js` 设置应用数据目录并收窄导航/窗口权限，标题页由内嵌 `app/index.html` 加载；`version.json`、`build/icon.ico`、`build/icon.png` 为版本与图标，图标由 `make_icons.py` 从游戏小鲸灵像素图生成。
- 重建：在 `pc/` 执行 `npm ci`，再用 electron-builder 构建 `win portable x64`，产物写至 `release/pc/`。当前版本 8.0.0，Electron 33.4.11、electron-builder 26.18.0；无商业代码签名。
- `main.js` 的关键启动顺序：先自行 `mkdirSync` 并 `app.setPath('userData', …)`，再 `requestSingleInstanceLock()`。默认目录为 `%APPDATA%\TideRuins`；`TIDE_RUINS_USER_DATA` 只用于隔离测试。启动打包后的 Electron 时应移除 DSH/Node 继承的 `ELECTRON_RUN_AS_NODE=1`。
- 网络受限时可设置 `ELECTRON_MIRROR`、`ELECTRON_BUILDER_BINARIES_MIRROR`；Windows 构建若下载 `winCodeSign` 失败，可提前放入 electron-builder 缓存或使用可用镜像。构建时使用 `CSC_IDENTITY_AUTO_DISCOVERY=false`（不签名）。
- 当前验收：electron-builder 构建成功；解包确认 `resources/app.asar` 内 `app/index.html`、`pc/app/index.html` 与根 `潮汐遗迹.html` 的 SHA-256 完全一致（`E654110230669C78E2C49656E72776C1FA7AB99EDAA6B5A1BCC9E3F27CC3EB90`，16,400,349 字节），`version.json` 为 8.0.0。**本版未在真实 Windows 桌面上启动复测**（便携 exe 被 SmartScreen 拦截）；v4.6.0 时代曾实测启动、移动与配乐解码。

## Android · Capacitor + Gradle

- 工程在 `android/`。包名 `com.jingjing.tideruins`，applicationId 同上，versionName `8.0.0` / versionCode `80`，强制横屏；release 使用本地专用密钥签名（v2）。`www/index.html` 是正式版副本，`cap sync android` 会把它与含 SystemBars 配置的 `capacitor.config.json` 复制进原生资源。
- `android/android/` 是 `npx cap add android` 生成后修改的原生工程。标准 Android 忽略规则排除的 Capacitor 生成配置（`capacitor.config.json`、`capacitor.plugins.json`、Cordova 桥接模块等）不纳入仓库；首次重建先在 `android/` 执行 `npm ci`，再把 `android/android/` 复制到 ASCII 构建目录并执行 `npx cap sync android` 恢复生成文件。
- 工具链：JDK 21、Android SDK platform 37.0（安装包名 `platforms;android-37.0`）、build-tools 37.0.0 / 36.0.0、platform-tools、Gradle wrapper 9.8.2。Capacitor 9.2.1；Gradle 包装器自动下载慢时可使用同版本官方/镜像发行包及 `GRADLE_USER_HOME` 隔离缓存。
- **Windows 路径注意**：Android Gradle Plugin 拒绝中文路径（`Failed to apply plugin ... non-ASCII`）。把 `android/android` 复制到纯 ASCII 暂存目录，例如 `D:\tide-ruins-build\android-v8\android`；将 `keystore/` 与 `keystore.properties` 置于暂存父级，在父级放 `node_modules`（可用目录联接），保持模板相对路径。构建后只把 `app/build/outputs/apk/release/app-release.apk` 复制回 `release/android/`，然后清理暂存目录。
- 签名材料 `android/keystore/tideruins-release.jks` 与 `android/keystore.properties` 只供本机更新签名，**绝不放进发布压缩包或提交到 GitHub**。公开源码不包含它们；自行重建时请另生成密钥，只在可信的本机环境保留。出厂成品由 `apksigner verify --verbose --print-certs` 验证 v2 签名。APK 使用系统 WebView，无额外原生 ABI 库。
- 当前验收：Gradle `assembleRelease` 成功；`apksigner` 校验通过（证书 `CN=Tide Ruins, OU=Game, O=Jingjing`）；`aapt2 dump badging` 确认 package `com.jingjing.tideruins`、versionCode 80、versionName 8.0.0、compileSdk 37、targetSdk 37、minSdk 26、label 潮汐遗迹；APK 内 `assets/public/index.html` 的 SHA-256 与根正式单文件一致（`E654110230669C78E2C49656E72776C1FA7AB99EDAA6B5A1BCC9E3F27CC3EB90`）。**本轮未在实体手机或模拟器重新安装实测**；v4.6.0 历史版本曾在 Android 15 x86_64 模拟器完成冷装、触控与 AAudio 验证。

## 维护提醒

1. 改网页版后先跑正式离线验收，再复制新正式 HTML 到 `pc/app/index.html` 与 `android/www/index.html`（`npx cap sync` 同步到原生资源）后重打包。
2. 只交付 `release/github-v8/assets/` 下的 zip、APK 与 `SHA256SUMS.txt`；不要分发 `node_modules`、`win-unpacked`、构建缓存、keystore、`keystore.properties` 或任何 GitHub 密钥。
3. 每次替换成品后同步更新发布页的 `SHA256SUMS.txt`、根 README 和 `release/README.md` 中的大小与指纹；旧版本附件与源码不删除。
