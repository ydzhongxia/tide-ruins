# 潮汐遗迹 · Tide Ruins

深海像素动作 Roguelike。和小鲸灵一起游入被生物光唤醒的遗迹，在整片活海床上迎战潮群、精锐与渊底巨螯。

![潮汐遗迹 Windows 版标题页](docs/media/pc-title.webp)

## 下载游玩

**最新版：v4.6.0（游戏内容 v4.6）** · [查看全部 Releases](https://github.com/ydzhongxia/tide-ruins/releases)

| 平台 | 下载 | 大小 | 说明 |
|---|---|---:|---|
| Windows 10/11 x64 | [潮汐遗迹 PC 版压缩包](https://github.com/ydzhongxia/tide-ruins/releases/download/v4.6.0/TideRuins-v4.6.0-Windows-x64.zip) | 约 81 MB | 解压后双击 `潮汐遗迹-PC版-4.6.0.exe`，无需安装运行时或联网 |
| Android 8.0+ | [潮汐遗迹 APK](https://github.com/ydzhongxia/tide-ruins/releases/download/v4.6.0/TideRuins-v4.6.0-Android.apk) · [ZIP 压缩包](https://github.com/ydzhongxia/tide-ruins/releases/download/v4.6.0/TideRuins-v4.6.0-Android.zip) | 约 8.7 MB | 允许安装未知来源应用，安装后点桌面上的「潮汐遗迹」图标；横屏全屏 |

两套成品都内嵌完整的画面、音效、背景音乐《深海战歌》和本地存档，**离线可玩**。压缩包内的 `先读我.txt` 有该平台的安装、操作与签名说明；校验值见 [Releases](https://github.com/ydzhongxia/tide-ruins/releases/tag/v4.6.0) 的 `SHA256SUMS.txt`。

> PC 成品没有商业代码签名，其他电脑首次启动时 Windows SmartScreen 可能显示「未知发布者」；Android 成品是用项目自己的发布密钥签名的自签名版本，手机也可能提示「未知来源」。请核对下载来源与 SHA-256 后决定是否运行。PC 存档位于当前用户的 `%APPDATA%\TideRuins`；Android 数据由应用私有存储保管。重装或更新通常不会清掉旧存档。

## 预览

| Android 横屏全屏 · 活海床第一层 | 巨螯砸击 · 四段像素岩浪 |
|---|---|
| ![Android 版活海床](docs/media/android-dive.webp) | ![巨螯砸击](docs/media/crab-slam.webp) |

## 这一版有什么

- **活海床，不切场。** 探索与战斗发生在同一片实时移动的深海里：握紧珠光铳瞄准射击、闪避、用潮汐声呐先手惊动沉睡的巡卫，一边游动一边处理追来的潮群。
- **越深，潮路越丰盛。** 八层据点的节点总数为 **7 → 8 → 9 → 10 → 11 → 12 → 13 → 14**。精英、遗珍与珊瑚泉逐层增多，清场领牌会回息，珊瑚泉回复量随深度提高；更深的敌怪也更强，奖励与压力一起往上走。
- **每个选择都有下一层。** 普通祝福与金色大潮印三选一，扩充池容量后整局都能稳定选牌；潜海流程合计 38 次普通领牌、8 次金印抽取。遗珍与普通祝福叠层会在角色、弹道、生存和站场节奏上留下明显变化。
- **小鲸灵与像素深海。** 八层不同色调的像素海床，珊瑚、海草、珠贝与地标同环境成簇；角色、敌怪、巨螯部件与地面布景保留低颗粒的像素画风。
- **巨螯的五套能力。** 古纹反震、深海压力、巨钳砸击、远距擒拿、岩纹护盾与重力场。砸击的地面岩浪拆成四段完整单幅，从螯前由近及远错开生长，带青蓝符裂接缝；它们绘于角色下方，不遮挡巨螯本体。
- **声音是为不打扰而调。** 循环配乐《深海战歌》经过压低与烘焙，再以独立增益在首次真实点击/触摸后淡入；音效保持清晰，右上角可静音/恢复，不会重播叠轨。
- **经典玩法仍在。** 保留 6×4 轻雾潮图、双武、遗珍大潮印与旧规则，和活海床各用独立存档。同源的「单位试验场」用于单挑五类敌人和观察动作。

## 操作

| 平台 | 移动 | 瞄准 / 攻击 | 其他 |
|---|---|---|---|
| PC | `W` `A` `S` `D` | 鼠标瞄准，按住左键连射 | `Space` 闪避 · `F` 声呐 · `Esc` 暂停 · `F11` 全屏 |
| Android | 左下虚拟摇杆 | 右下「珠光铳」按住连射 | 「闪避」、右侧潮汐声呐；熄屏/滑动系统栏后自动收回 |

第一次打开/触摸前，系统会因浏览器自动播放规则保持安静；点过游戏后才会起配乐。部分定制安卓系统第一次进入全屏会弹一次性手势提示，确认即可。

## 工程结构

```text
tide-ruins/                游戏本体：index.html、game.js、像素美术与音频资产
  tools/                   程序化像素素材、音频转码与图标生成脚本
  *probe.mjs / *test.mjs   浏览器真机探针与回归测试
  README.md                详细开发记录、设计取舍、素材规格与各阶段验证
packaging/
  pc/                      Electron portable 包装工程（主进程、图标、锁文件）
  android/                 Capacitor + Gradle 原生包装工程（不含签名密钥）
  artwork/                 应用图标、安卓自适应前景与启动图源素材
release/github/            公开发布用的说明与压缩成品
docs/media/                README 预览截图
```

游戏源码是 `tide-ruins/`，打包不会改写游戏规则。修改源码后用 Node 运行 `tide-ruins/build.mjs` 生成正式离线 HTML；包装工程的制作、依赖版本、签名与重建步骤见 [packaging/README.md](packaging/README.md)，游戏本身的设计与素材说明见 [tide-ruins/README.md](tide-ruins/README.md)。

**安全提示：** 发布仓库不包含 Android 发布密钥或口令。想自己重建签名 APK 时，请生成并妥善保管你自己的密钥，不要把 `keystore.properties`、`.jks` 或访问令牌提交到版本控制。

## 验收记录

- v4.6 正式网页单文件：成长、配乐、轻雾、海床、巨螯、潜海和试验场共 **292/292** 项离线验收通过，`errors=0`。正式版与同源试验场分别在屏幕与控制台实测。
- PC：直接启动最终 portable 成品，真实鼠标点「潜入静海」、键盘移动、完整内嵌素材加载与 352.24 秒背景乐解码均正常。
- Android：最终发布 APK 验签通过；在 Android 15 x86_64 系统镜像中冷装冷启，真实触屏进入第一层、拖动虚拟摇杆移动，AAudio 媒体流进入播放，沉浸式全屏正常。安卓端目前是模拟器实测，尚未在实体手机上逐一适配厂商 ROM。
- 两套成品都从同一份正式 v4.6 单文件打包，SHA-256 `25bd699db8ca7dcc21be8f8b5c29835587aa42bb6c0cc5ad6164abbadf7da0b3`。
