# 潮汐遗迹 · Tide Ruins

深海像素动作 Roguelike。和小鲸灵一起游入被生物光唤醒的遗迹，在整片活海床上迎战潮群、潮穴、号手旗手与渊底巨螯，用潮印、潮贝与潮辉把每一次下潜变成自己的流派。

![潮汐遗迹 v6 主界面](docs/media/v6-menu.webp)

## 下载游玩

**最新版：v6.0.0（游戏内容 v6）** · [查看全部 Releases](https://github.com/ydzhongxia/tide-ruins/releases)

| 平台 | 下载 | 大小 | 说明 |
|---|---|---:|---|
| Windows 10/11 x64 | [潮汐遗迹 PC 版压缩包](https://github.com/ydzhongxia/tide-ruins/releases/download/v6.0.0/TideRuins-v6.0.0-Windows-x64.zip) | 约 82 MB | 解压后双击 `潮汐遗迹-PC版-6.0.0.exe`，无需安装运行时或联网 |
| Android 8.0+ | [潮汐遗迹 APK](https://github.com/ydzhongxia/tide-ruins/releases/download/v6.0.0/TideRuins-v6.0.0-Android.apk) · [ZIP 压缩包](https://github.com/ydzhongxia/tide-ruins/releases/download/v6.0.0/TideRuins-v6.0.0-Android.zip) | 约 9.3 MB | 允许安装未知来源应用，安装后点桌面上的「潮汐遗迹」图标；横屏全屏 |

两套成品都内嵌完整的画面、音效、背景音乐《深海战歌》和本地存档，**离线可玩**。压缩包内的 `先读我.txt` 有该平台的安装、操作与签名说明；校验值见 [Releases](https://github.com/ydzhongxia/tide-ruins/releases/tag/v6.0.0) 的 `SHA256SUMS.txt`。旧版 **v4.6.0** 的 Release、附件与标签仍然保留，可随时下回旧包。

> PC 成品没有商业代码签名，其他电脑首次启动时 Windows SmartScreen 可能显示「未知发布者」；Android 成品是用项目自己的发布密钥签名的自签名版本，手机也可能提示「未知来源」。请核对下载来源与 SHA-256 后决定是否运行。PC 存档位于当前用户的 `%APPDATA%\TideRuins`；Android 数据由应用私有存储保管。重装或更新通常不会清掉旧存档。

## 预览

| 潮印三选一 · 无层数上限 | 每艘商船都有金印 · 主动登船 |
|---|---|
| ![潮印奖励三选一](docs/media/v6-reward.webp) | ![商船与当前持有潮贝](docs/media/v6-shop.webp) |

| 潮号手与暗潮旗手 | 双端冷却与手机触屏 |
|---|---|
| ![号手旗手与潮穴](docs/media/v6-heralds.webp) | ![手机触屏冷却显示](docs/media/v6-mobile-cd.webp) |

## 这一版有什么

- **白鲸 · 逐潮铳士。** 全新活海床种族与职业：85 张潮印（30 白 / 30 蓝 / 25 金）、18 种敌怪词条（含 5 种王冠词条）、局外潮辉技能树。潮印层数**不再设上限**，所有商店都会陈列金印；「潮贝共鸣」取消 800 潮贝上限，持有潮贝越多增伤与购买返还越高（每 100 潮贝为 1 档，每层 +4% 伤害、购买返还 8%×层）。
- **潮贝与潮辉。** 局内击败、化解营地、破巢与商船使用**潮贝**；结算后按潮汐评分转为局外**潮辉**。潮贝、潮辉与所有价格只保留整数，小数一律向上进位。主菜单、潜游 HUD、商船、结算与战绩都能直接看到当前持有货币。
- **潮群营地 1+2+3。** 首波 1 波预置巡游队，后续由 2–4 个可见潮穴依次游出。**潮号手**与**暗潮旗手**是独立敌怪单位：号手会吹号唤出下一波并扇射潮音弹，旗手守着精锐营地，主号手倒下后补位。清掉每波普通潮群时留下号手一命，可以打满全部波次拿到「满潮击溃」；误杀或拆穴后未出场波次仍**全额化解**潮贝与评分。击破潮穴还会额外爆出潮贝与生命珠。
- **自由游群。** 每层另有 1–2 支独立巡游群（每群 2–3 只），没有号手与潮穴；擦肩不醒，声呐或先手命中会整群追来。
- **四章十二层。** 微光浅海（1–3）→ 沉船暗流（4–6）→ 热泉裂谷（7–9）→ 潮心王座（10–12）。第 3、6、9、12 层是章末/终局巨螯；每 3 层结束可选下一条潮路。每层都有可选的潮汐商船、沉船、珊瑚泉与潮穴营地。
- **商船与淬炼。** 靠近商船只显示提示，**按 Enter 或点按提示登船**，关闭后原地不会自动重开。用潮贝购买白蓝牌、刷新货单、淬炼已有潮印；沉船潮路另有黑市寄售金印。货单随存档保存，不能刷新页面重抽。
- **副手把、自定义键位与手机布局。** 桌面与手机都能重绑按键，鼠标左/中/右键也能重绑且不会误触界面；手机按钮可拖动布局并保存，闪避、鲸歌、喷潮与白鲸 HUD 显示真实冷却倒计时。主菜单与各子面板左上角都有醒目的「← 返回灯塔」。
- **局外图鉴与攻略。** 七页图鉴：敌怪、Boss、卡牌、词条、武器、白鲸与规则、攻略；所有内容局外开放，可随时查阅。潜海战绩保留最近 80 条记录，潮辉技能树支持免费重置。
- **视觉与操作修补。** 潮穴现在是带礁石、潮膜与血条的实体，不再留下「生成光圈」；敌怪词条用紧凑徽章显示，悬停或长按可看完整说明。经典模式（轻雾潮图）与同源「单位试验场」仍然保留。

## 操作

| 平台 | 移动 | 瞄准 / 攻击 | 其他 |
|---|---|---|---|
| PC | `W` `A` `S` `D` | 鼠标瞄准，按住左键连射 | `Space` 闪避 · `F` 声呐 · `Q` 切武器 · `E` 白鲸之歌 · `R` 喷潮 · `Enter` 登船 · `Esc` 暂停 · `F11` 全屏 |
| Android | 左下虚拟摇杆 | 右下「珠光铳」按住连射 | 「闪避」、右侧潮汐声呐、鲸歌/喷潮与点按登船；按钮可在设置/暂停中拖动布局 |

按键均可在「键位与操控」中重绑；鼠标键重绑会交换冲突动作。第一次打开/触摸前，系统会因浏览器自动播放规则保持安静；点过游戏后才会起配乐。

## 工程结构

```text
tide-ruins/                游戏本体：index.html、game.js、像素美术与音频资产
  tools/                   程序化像素素材、音频转码与图标生成脚本
  *probe.mjs / *test.mjs   浏览器真机探针与回归测试（v6 主套件 v6-probe.mjs / v6-probe-page.js）
  README.md                详细开发记录、设计取舍、素材规格与各阶段验证
packaging/
  pc/                      Electron portable 包装工程（主进程、图标、锁文件）
  android/                 Capacitor + Gradle 原生包装工程（不含签名密钥）
  artwork/                 应用图标、安卓自适应前景与启动图源素材
docs/media/                README 预览截图
```

游戏源码是 `tide-ruins/`，打包不会改写游戏规则。修改源码后用 Node 运行 `tide-ruins/build.mjs` 生成正式离线 HTML；包装工程的制作、依赖版本、签名与重建步骤见 [packaging/README.md](packaging/README.md)，游戏本身的设计与素材说明见 [tide-ruins/README.md](tide-ruins/README.md)。

**安全提示：** 发布仓库不包含 Android 发布密钥或口令。想自己重建签名 APK 时，请生成并妥善保管你自己的密钥，不要把 `keystore.properties`、`.jks` 或访问令牌提交到版本控制。

## 验收记录（v6.0.0）

- v6 正式网页单文件由 `node tide-ruins/build.mjs` 从同一份 `tide-ruins/game.js` 与 `tide-ruins/index.html` 构建；根目录 `潮汐遗迹.html`、试验场 `潮汐遗迹-单位试验场.html` 与打包工程内嵌副本的 SHA-256 一致。
- v6 正式单文件上 `v6-probe`（白鲸种族/技能、18 词条、85 张潮印无上限、潮群营地与号手旗手、破巢爆奖、货币整数、商店与淬炼、自定义键位、触屏布局与冷却、四章十二层、图鉴战绩）**235/235** 通过；经典回归 fogtest、playtest、growthtest、critcopy、crabprobe、abyss、lab、v5-smoke 全绿（本轮合计 535/535 项，`errors=0`）。
- **PC**：Electron 33.4.11 portable x64；`app.asar` 内 `app/index.html` 的 SHA-256 与正式单文件一致（`2C05EA9C…EEA2E`）；最终 exe 未做商业代码签名。
- **Android**：Capacitor 9.2.1 + Gradle 9.8.2，versionName `6.0.0`、versionCode `60`、minSdk 26 / targetSdk 37；APK 通过 APK Signature Scheme v2 验签；`assets/public/index.html` 的 SHA-256 与正式单文件一致。本轮完成工程构建、验签与包内资源核对，未在实体手机/模拟器重新逐项实测。

## 旧版本

- `v4.6.0`：仍保留在 [Releases](https://github.com/ydzhongxia/tide-ruins/releases/tag/v4.6.0) 与 Git 历史中，附件与标签未删除。
- `v6.0.0` 起以本 README 与 `packaging/` 为准。
