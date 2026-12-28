# 潮汐遗迹 · TIDE RUINS

**v8.0.0 · 二十层深海箱庭 roguelike · 单文件离线可玩**

潜入潮汐退去后的海床，在五章二十层的深海箱庭中挑选潮印、切换武器、击破首领。本仓库包含完整可玩的离线源码、资源生成工具与 Electron / Capacitor 打包工程。

![潮汐遗迹 v8 主菜单](docs/media/v8-menu.webp)

## 下载 v8.0.0

| 平台 | 下载 |
| --- | --- |
| Windows x64 便携版 | [TideRuins-v8.0.0-Windows-x64.zip](https://github.com/ydzhongxia/tide-ruins/releases/download/v8.0.0/TideRuins-v8.0.0-Windows-x64.zip) |
| Android 安装包（ZIP） | [TideRuins-v8.0.0-Android.zip](https://github.com/ydzhongxia/tide-ruins/releases/download/v8.0.0/TideRuins-v8.0.0-Android.zip) |
| Android 安装包（APK） | [TideRuins-v8.0.0-Android.apk](https://github.com/ydzhongxia/tide-ruins/releases/download/v8.0.0/TideRuins-v8.0.0-Android.apk) |

更多说明与校验值见 [v8.0.0 Release](https://github.com/ydzhongxia/tide-ruins/releases/tag/v8.0.0)。

> PC 端为免安装便携 exe，未做商业代码签名，首次运行可能出现 Windows SmartScreen 提示；Android 端为本地自签名 APK，安装时需允许来自该来源的安装。旧版 v6、v4 的 Release 与附件保留，不会覆盖。

## v8.0.0 更新内容

- **五章二十层**：微光浅海、沉船暗流、热泉裂谷、无光回廊、潮心王座。每四层为固定首领层：第 4/12/20 层渊底巨螯，第 8/16 层刃鲨。
- **六种新敌怪**：礁甲龟（缩壳破势）、潮岩藤壶（固定炮台）、雷纹电鳗（雷线麻痹）、噬星海星（再生棘刺）、伏沙刺鳐（追踪后半段锁定落点）、墨囊乌贼（墨弹与墨雾）。按层数分段进入敌人池。
- **巡游号令**：潮号手与暗潮旗手随行于巡游营地与自由游群；号手给周围敌人加攻击，旗手给周围敌人加移速，破防或死亡即失效。号手、旗手的立绘换成全新的低像素四姿态素材，刃鲨采用 12 帧低像素游泳动画并放大体型。
- **潮穴与素材重制**：潮穴、刃鲨、商人与武器素材重新抠图 / 低像素化；潮穴保留沉睡、惊醒、击破状态。
- **商店节点重做**：固定出现珠贝掌柜（潮印）与藏宝掌柜（藏品）；潮印货单白 / 蓝 / 金全随机，不再保证金印。其他节点小概率出现潮影黑市。
- **藏品与黑市**：藏品扩至 16 件；黑市出售暖泉散、改潮签、无瑕祝福、黑潮契，并可能带来碎壳、浓墨、贪贝、钝鳍四种负面诅咒。
- **层间二选一**：普通层清场后从战斗、事件、淬炼、商店随机推出两处不同潮域；首领层固定首领。事件「潮声里的低语」保留三选一。
- **高难不再无脑堆数值**：N1–N10 敌人数值温和成长；N6 起逐档追加固定、可见、可预期的负面规则（受疗降低、闪避冷却增加、最大生命降低、技能冷却增加、声呐上限降低）。
- **数量与节奏**：战斗波次与每波规模增加；最终构建包含 v8 收尾手感修订（刺尾鳐起手锁点、刃鲨溟流固定预警圈且可取脱、海星实体硬刺与旋转星刺弹幕、水母电场持续扣血）。
- **按键更顺**：`F` 登船 / 进入市场，`E` 潮汐声呐，`Q` 白鲸之歌，`R` 喷潮，`Space` 闪避，`X` 切换武器（经典模式），鼠标左键攻击，`Esc` 暂停。

![商店双掌柜与藏品牌照](docs/media/v8-shop.webp)

![潮影黑市](docs/media/v8-blackmarket.webp)

![刃鲨新低像素动画](docs/media/v8-shark.webp)

![噬星海星实体荆棘弹幕](docs/media/v8-crownstars.webp)

## 玩法速览

- **127 张潮印**：白 43 / 蓝 45 / 金 39；开局在珠光铳与珊瑚刃中二选一，一局只带一把。
- **局外成长**：潮辉技能树与潜海战绩保存在本机；经典轻雾潮图模式仍可从主菜单进入。
- **离线单文件**：`tide-ruins/build.mjs` 可把源码内联成单个 HTML，无需联网即可游玩；单位试验场另构建为独立 HTML。
- **潮穴、黑市、事件**：暗潮涌动中探索遗珍、观潮碑、沉船与古泉，按当下局势选择继续深入还是见好就收。

## 验收与已知边界

- 构建后的 `潮汐遗迹.html` 上与 v8 收尾回归：`v8-probe` **70/70**、`shopmusicprobe` **9/9**、`errors=0`。
- PC：`pc/app/index.html`、ASAR 内 `app/index.html` 与根单文件 HTML SHA-256 完全一致；版本信息 8.0.0。
- Android：APK 签名校验通过、`versionCode 80 / versionName 8.0.0`、`assets/public/index.html` 与根单文件 HTML SHA-256 完全一致。
- **未做**：实体手机安装、桌面便携版在干净 Windows 机器上的实际启动、完整 20 层真键鼠长跑与全量旧回归。发布包属于可自签名 / 非商业签名的开发发行版。

## 仓库结构

| 路径 | 内容 |
| --- | --- |
| `tide-ruins/` | 游戏源码、内联单文件构建脚本、素材与美术生成工具、自动化探针 |
| `packaging/pc/` | Electron 便携版打包工程（v8.0.0） |
| `packaging/android/` | Capacitor / Gradle Android 工程（v8.0.0，versionCode 80） |
| `docs/media/` | 仓库文档截图 |

签名证书、密钥、第三方安装包缓存与构建中间产物**不纳入仓库**。

## 许可

本仓库为个人游戏项目，未附带开源许可证；如需转载或再分发请先联系仓库作者。
