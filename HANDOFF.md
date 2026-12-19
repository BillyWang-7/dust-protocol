# 交接文档 HANDOFF — 沙城协议 DUST PROTOCOL

> **接手人**：GPT6.3 Astra（运行于本机 Windows 与 Mac）
> **交接时间**：2026-12-19
> **交接版本**：**V0.0.2.2**（`package.json` = `0.0.2.2`；最新 commit `2ecebb7`；`tag v0.0.2.2` 指向 `0e3ac64`，其后 `2ecebb7` 为同版本修订）
> **交接人**：上一任开发助手

---

## 0. 先读这一段：你的权限与目标

用户（SWang）对你高度信任，明确表示：

> 「让他来检查并全面重做这个游戏，我对它很信任，你让他自由发挥。」

因此你拥有 **完全自由** 的决定权，包括但不限于：

- 审查整个项目、定位并修复任何 Bug、重构任意模块；
- 重新设计玩法 / 地图 / AI / 美术 / 界面 / 音频，甚至推倒重做；
- 更换技术方案或工程结构。

**本文档只提供现状、历史约定与风险提示，不是限制。** 唯一建议保留的三件事：

1. 用户最基础的体验目标：**`index.html` 双击/在浏览器打开即可直接游玩**（单文件、离线可玩是其特色；如果你重做后仍能保持最好）；
2. **Git 历史可回退**：已有 tag（`v0.0.0.3`、`v0.0.1.0`、`v0.0.2.0`、`v0.0.2.1`、`v0.0.2.2`）保留了每个版本的快照，请勿强推覆盖；你自己也可以延续发版打 tag 的习惯；
3. 用户的习惯：**每次升级完主动列出后续版本方向**，并主动自查 Bug（不要等用户逐条指出）。

### 用户最在意的点（根据历次反馈整理，供你重做时参考）

- **机制贴合 CS:GO / CS2**：MR17 每半场 8 回合先胜 9、8:8 进 MR3 加时；CS2 胜负条件；拆弹 10 秒（拆弹钳 5 秒）；购买阶段退款；回合结束 6 秒可自由移动/开火/拾取；回合结束后仍可下包拿 +$300 且炸弹继续读秒；燃烧瓶 3.8m 火区；C4 爆炸范围伤害（11m 必死 / 30m 衰减）。
- **AI 要像人**：急停再开火、远距离蹲射、接近包点静步、点射间隙横移；有判断地混烟（不是见烟就打）；架点与近点换枪看情况；T 方战术剧本（rush / split / default）；CT 随机分点与偶发前压；智能拾取并保留到下一回合；不卡死、不顶牛；投掷物对友方也生效。
- **画面/建模/UI 精细度**、流畅性能（当前 draw calls 已从 1113 降到 418，见 §7）。
- 用户会连续追加需求（队列消息），请逐条响应并并入当轮或明确排入后续版本。

---

## 1. 项目是什么

**《沙城协议 DUST PROTOCOL》**：单文件浏览器 3D 第一人称战术爆破射击游戏（5v5：玩家 + 4 AI 队友 vs 5 AI）。

- **全部资源程序化生成**：贴图（Canvas）、模型（Three.js 基础几何拼装）、音效（WebAudio 合成），不加载任何外部字体/图片/音频/网络资源，离线可玩。
- **Three.js r160** 内联在 `vendor/three.min.js`，由 `build.mjs` 打包进单个 `index.html`（当前约 1.2 MB）。
- **源码规模**：约 10.8k 行（`src/js/*.js` 10 个文件 + `src/style.css` + `src/index.template.html`）。
- **仓库**：本地 Git 仓库，分支 `main`，身份 `BillyWang-7 <356970337+BillyWang-7@users.noreply.github.com>`。

---

## 2. 快速开始

```bash
# 直接玩：用 Chrome / Edge 打开 index.html（桌面端、鼠标锁定体验最好）

# 重新构建（改过 src/ 之后）
node build.mjs            # 或 npm run build；等价于读取 package.json.version 并注入 index.html

# 发版流程见 §5
```

- 运行时零依赖；构建只用 Node 内置模块（`node:fs`、`node:url`），**无需 `npm install`**。
- 测试可选 `playwright-core`（仅本地临时安装，见 §4）。
- 目录结构：

```
.
├── index.html              ← 构建产物（也是直接可玩的交付物）
├── build.mjs               ← 把 src/ 合并内联成单文件 index.html
├── package.json            ← version 是唯一版本源
├── README.md / CHANGELOG.md / ROADMAP.md / VERSIONING.md / HANDOFF.md
├── vendor/three.min.js     ← Three.js r160
├── src/
│   ├── index.template.html ← 页面结构（含 /*__CSS__*/ /*__THREE__*/ /*__GAME__*/ 占位符与 __VERSION__）
│   ├── style.css
│   └── js/{core,audio,textures,models,map,fx,player,bots,ui,main}.js
└── .git/                   ← 含全部历史与 tag（v0.0.0.3 … v0.0.2.2）
```

> 注意：`index.html` 是**入库**的（用户会直接打开它），改完源码务必 `node build.mjs` 再提交。

---

## 3. 源码地图（当前实现）

> 以下按 `build.mjs` 的拼接顺序（所有 js 拼进同一个 IIFE，共享作用域；模块间直接调用函数/读全局，**没有 import/export**）。

| 文件 | 行数 | 职责 |
| --- | --- | --- |
| `core.js` | ~482 | 常量（tile/回合/经济/爆炸/拆弹时间）、武器表 `WEAPONS`、购买列表 `BUY_SECTIONS_CT/T`、投掷物 `NADES`/`NADE_CAPS`、全局状态 `G`、设置读写 `loadSettings/saveSettings`（localStorage key `dust_protocol_settings_v1`）、图标 `ICONS`/`WEAPON_ICON`、工具函数 `clamp/lerp/damp/rand/pick/fmtMoney` 等 |
| `audio.js` | ~342 | WebAudio 程序化音效（枪声/脚步/爆炸/拆弹/UI 等） |
| `textures.js` | ~566 | Canvas 程序化纹理、凹凸贴图、材质 `MAT`/`TEX` |
| `models.js` | ~1422 | 第一人称武器 `VM`、角色 `createBotMesh`、世界武器 `createWorldGun`、摊位/喷泉/道具模型 |
| `map.js` | ~1351 | 56×56 网格、`FLOOR_RECTS`/`MAP_PAD=4` 平移、障碍 `buildBlockers`（`top/yMax/mat`）、空间哈希 `blockerGrid`、`circleBlocked`/`losClear`/`physicalBlockedAt(x,z,r,y)`/`groundHeightAt`/`rayWorld`、A* `findPath/planPath`、`buildWorld()` + `mergeStaticWorld`、小地图底图 |
| `fx.js` | ~195 | 弹道 `spawnTracer`、粒子/抛壳/弹孔、爆炸特效池 `spawnExplosionFx`、枪口/光效 |
| `player.js` | ~1574 | 玩家：移动/跳跃/蹲、射击 `fireGun`（准心优先+穿透+弹孔）、换弹、投掷物 `throwNade`/`launchGrenade`/轨迹预览、烟雾/火焰 `spawnSmoke`/`igniteFire`/`updateFires`、烟雾遮挡 `updateSmokeOcclusion`、拾取 `updatePickups`/`tryPickupNearby`/`tryPickupBomb`、`buyItem`/`refundItem`/`refundInfo`、观战 `updateSpectate`/`updateSpectateViewModel`、第一人称视图 `updateViewModel` |
| `bots.js` | ~2416 | 回合流程 `startMatch/startRound/beginLivePhase/endRound/updateRound`、换边/加时、C4 `plantBombByPlayer/updateBomb/explodeBomb/defuseBomb`、经济/助攻/击杀 `applyDamage/killBot/killPlayer/collectAssists/grantAssists`、掉落与拾取 `dropBotLoot/botTakeLoot/botFindLoot`、AI：`issueOrders`（T 路线与战术剧本）、`botThink`（感知+混烟）、`botStateUpdate`、`updateBot`（战斗/蹲/横移）、`botFire`、投掷物规划 `botConsiderGrenade/botThrowSetup/botLobPlan`、`defuseDecision/abortDefuse`、守点/轮转 `triggerCTRotation/updateCTRotation`、视野统计 `updateSpotted/botSeenBy`、`updateBotRoundEnd`（回合后拾取）、`botConsiderClutchWeapon`、`separateEntities`、`assignBotLoadout` |
| `ui.js` | ~1220 | HUD `updateHUD`、雷达 `drawRadar`（含 C4 圈与火区圈）、主菜单/购买菜单 `buildBuyMenu/refreshBuyMenu`、计分板 `renderScoreboard`、击杀播报 `addKillfeed`、观战条、设置与按键绑定、鼠标锁定/自由鼠标、结算界面、`onRoundStartUI` 等 |
| `main.js` | ~255 | 启动 `boot`、渲染器初始化、主循环 `mainLoop`、`stepSim(dt)`、`renderScene`、`window.__DP` 调试接口 |

### 关键数据/机制摘要

- **网格与坐标**：`TILE=2`，`GW=GH=56`，`HALF_W=HALF_H=28`。世界坐标 `x = (c - 28 + 0.5)*2` 近似（`tileCenter(c,r)`）。原 48×48 地图在加载时由 `MAP_PAD=4` 整体平移，新增四个街区（`FLOOR_RECTS.push(...)` 绝对坐标）。
- **核心常量**（`core.js`）：`HALF_ROUNDS=8`、`TARGET_SCORE=9`、`OT_HALF_ROUNDS=3`、`OT_WIN=4`、`OT_MONEY=10000`、`BUY_DURATION=12`、`LIVE_DURATION=115`、`BOMB_TIMER=40`、`DEFUSE_TIME=10`、`DEFUSE_KIT_TIME=5`、`PLANT_TIME=3.2`、`C4_BLAST_LETHAL=11`、`C4_BLAST_MAX=30`、`C4_BLAST_DAMAGE=140`、`MAX_MONEY=16000`、`NADE_CAPS={he:1,flash:2,smoke:1,molotov:1}`。
- **武器**：20 把枪 + 匕首（`knife`）；字段含 `slot/price/mag/reserve/damage/rpm/pen/scope/...`。`WEAPONS` 在 `core.js`。
- **买枪与退款**：`player.buyLog` 记录购买（`{id,type,price}`），`refundItem(id)` 全额退款；买新枪覆盖同槽位自动退旧枪；护甲组合包一并退；回合开始清空 `buyLog`。可退款卡片在 `refreshBuyMenu` 里显示「退款 +$xxx」。`defusekit`（CT，$400）在 `BUY_SECTIONS_CT` 护甲区；`player.defuseKit` 阵亡丢失。
- **C4 爆炸**：`explodeBomb` 对 `[player, ...bots]` 按距离：`<=11m` 必杀，11–30m 衰减，掩体（`losClear`）减伤；`G.exploding` 防止爆炸期间被队灭抢先结算。
- **回合结束 6 秒**：`G.phase='roundEnd'`，`G.roundEndT/G.roundEndDur=6`；可移动/开火（`applyDamage` 拦截不造成伤害）/拾取；可继续安放 C4（`plantBombByPlayer` 在 roundEnd 保持 phase、照发 +$300），安放的炸弹继续读秒（`updateBomb` 未屏蔽），窗口结束时 `startRound()` 重置；`updatePickups` 的 `nearBombDrop` 允许 roundEnd。
- **拖拽/翻越**：无。玩家可 `Ctrl/C` 下蹲、`Shift` 静步、`Space` 跳跃。
- **AI 关键字段**：`thinkT`（0.09–0.14s 感知）、`state`（idle/move/hold/retake_hold/retake_move/plant/defuse/…）、`target`（可为带 `isMemory:true` 的虚拟目标用于混烟）、`lastSeenPos/lastSeenT/alertT`（记忆/报点/警觉）、`crouch/crouchK/strafeMoving/walking`（急停/蹲射/静步）、`smokeSprayUntil/memTarget`（混烟）、`looted`（拾取保留）、`defuseKit`、`knownWeaponId`（敌方武器情报）。
- **调试接口**：`window.__DP`（见 `main.js` 末尾），暴露大量内部函数用于自动化：`debug.start/skipBuy/teleport/look/simulate/give/forcePlant/killBot/hurtPlayer/state`、`stepSim`、`updateBot/updateBomb/botStateUpdate/botThink/botFire`、`plantBombByPlayer`、`triggerCTRotation/updateSpotted`、`refundItem/refundInfo/buyRecordIndex`、`updateFires/igniteFire/fireAt`、`renderScene/updateHUD`、`get smokes/pickups/fires/projectiles/bots/player/bomb` 等。

---

## 4. 测试方法（Windows / Mac）

项目没有自带测试套件（测试脚本未入库，`.gitignore` 忽略 `test/`）。自动化方式：

```bash
# 1) 安装临时的无头浏览器驱动（不写入 package.json）
npm install --no-save --registry=https://registry.npmmirror.com playwright-core

# 2) 用本机 Edge / Chrome 跑无头
#   Windows: C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe
#   Mac:     /Applications/Google Chrome.app/Contents/MacOS/Google Chrome  （或 Edge）
#   启动参数建议：--use-gl=angle --use-angle=swiftshader --enable-webgl --no-sandbox --disable-dev-shm-usage
#   无头下做视觉/性能测量时注意 SwiftShader 是软渲染，只用于对比不用作真机帧率

# 3) 清理
rm -rf node_modules test package-lock.json
```

- 页面加载后 `window.__DP` 就绪（`await page.waitForFunction(() => !!window.__DP)`）。
- `window.__DP.version` = `GAME_VERSION`（形如 `V0.0.2.2`）。
- **测试陷阱（踩过的坑）**：
  1. `startRound()` 后是 `buy` 阶段，需 `beginLivePhase()` 才会进 `live`；`endRound()` 后必须 `simulate ≥ 6.2s` 才进下一回合。
  2. `applyDamage` 在 `G.phase === 'roundEnd'` 或 `G.state !== 'playing'` 时直接返回——测试回合结束开火要验证弹药消耗而不是伤害。
  3. `G.time` 初始为 0 时 `bot.lastSeenT || -10` 取 `-10`；测试手动设时间时注意。
  4. `updateBots` 跳过 `mesh.root.visible === false` 的 bot；`nearestFloorTile` 返回 `{c,r}` 不是世界坐标；`tileCenter(c,r)` 返回 `Vector3`。
  5. 回合结算每帧兜底检查；测试里手工把整队 `alive=false` 时注意 `G.exploding` 抑制。
  6. 校验“AI 看到敌人”时记得同时设 `yaw` 朝向与 `alertT`（否则 `botThink` 的角度过滤会跳过目标）。
  7. 静态网格合并后（`mergeStaticWorld`），`worldGroup` 里的旧 mesh 已被移除并合并，不要再按旧引用找对象；需要保留独立对象的道具在 `userData.noMerge = true`。
  8. 修改 `CT_HOLDS/CT_REINFORCE/T_ROUTES/T_HOLDS` 等坐标时记住运行时会被 `MAP_PAD=4` 平移；`CT_REINFORCE` 每个包点必须有 4 个可站立点（与 `holdIdx` 0..3 对应）。

---

## 5. 版本规范与发版流程（现有约定）

- **4 段式版本号**：`V<主>.<里程碑>.<特性>.<迭代>`（`package.json` 的 `version` 为唯一版本源，不带 `V`；`build.mjs` 用 `__VERSION__` 注入 `index.html` 与 `GAME_VERSION`）。
  - 常规迭代 → 迭代位 +1（如 0.0.2.1 → 0.0.2.2）；
  - 较大升级 → 特性位 +1、低位归零（如 0.0.2.x → 0.0.3.0）；
  - 里程碑（联机、编辑器等）→ 第 2 位 +1（如 0.1.0.0）。
- **发版流程**：改代码 → `node build.mjs` → 改 `package.json.version` → 在 `CHANGELOG.md` 顶部加条目 → 更新 `ROADMAP.md`（完成项移出，队尾续写后续 5 个迭代 + 下一个特性 + 长远规划）→ 回归验证 → `git add -A && git commit -m "release: Vx.y.z.w — 摘要"` → `git tag -a vx.y.z.w -m "…"`。
- **提交前缀**：`feat:` / `fix:` / `polish:` / `balance:` / `docs:` / `release:`。
- **回退**：`git checkout v0.0.2.1` 查看旧版；`git revert <commit>` 撤销单次改动；`git reset --hard v0.0.2.2` 整库回退（谨慎）。
- 详见 `VERSIONING.md`。

### Git 现状
- 分支 `main`；最新提交 `2ecebb7`（fix: 恢复回合结束后安放 C4 继续读秒）。
- tag：`v0.0.0.3`、`v0.0.1.0`、`v0.0.2.0`、`v0.0.2.1`、`v0.0.2.2`（`v0.0.2.2` 在 `0e3ac64`，其后有两笔同版本修订/文档提交）。
- 工作区干净（本交接文档提交后）。

---

## 6. 当前功能清单（供你检查 / 重做对照）

- **赛制**：MR17（每半场 8 回合，先胜 9 分）；8:8 进 MR3 加时（换边、$10000、每半场 3 回合、先取 4 加时回合胜）；半场换边并重置经济（$800）；回合计时 115s，C4 40s。
- **经济**：初始 $800；击杀奖励按武器（$300 起、AWP $100、匕首 $1500）；胜 $3250 / 败 $1400+ 连败补贴；拆弹/安放 +$300；助攻 +$300；购买阶段按 `B` 开军火库（计时暂停），**可退款**；CT 可买 **拆弹钳 $400**。
- **投掷物**：高爆（10m 范围，11m 内必死——`C4` 是另一套：`C4_BLAST_*`）、闪光、烟雾（12s 浓烟，真正遮挡玩家与 AI 视线）、燃烧瓶（7s、半径 3.8m、约 30 dps、无视护甲、雷达显示火区）；**全部对友方也生效**；AI 会按局势使用全部投掷物，并有弹跳补偿的落点预演。
- **AI**：A* 寻路 + 路线点；T 方每回合随机剧本 `rush / split / default`（影响路线和错峰节奏）；CT 随机分点（`2-2/3A/3B/1A3B/stack`）+ 动态守点轮转 + 25% 概率前压；目标呼喊/枪声警觉/受击感知；急停射击、远距离蹲射、点射间隙横移、接近包点/回防静步；**混烟**（仅在有记忆/报点/枪声线索时按概率朝记忆位置打短点射，绝不追踪烟后实时位置）；拆弹决策（`commit/abort/fight`，带拆弹钳时间 5s）；智能拾取（价值 × 性格 ÷ 距离，回合结束速度更快）且**保留到下一回合**；切向错身防顶牛 + 卡住检测侧移；敌方武器情报只在看到/听到后记录。
- **玩家**：移动/跳跃/蹲/静步、20 把枪 + 瞄准镜、穿透（最多 3 层、每层 ×0.62）、投掷物轨迹预览、拾取循环（`E` / `X`）、丢枪（`G`）、购买/退款、设置（灵敏度/音量/难度/准星颜色、间隙、长度、中心点、开镜隐藏、投掷轨迹，`localStorage` 持久化）。
- **观战**：阵亡后 `V` 第三人称（鼠标自由环绕）/ 第一人称，`Space` 切换队友，HUD 跟随当前观战对象（生命/护甲/武器/弹药/投掷物）。
- **击杀标签**：穿墙 / 穿烟 / **盲杀**（自己被闪时击杀；「致盲」标签已移除）；助攻显示「击杀者 + 助攻者 击杀 受害者」；击杀播报含武器图标。
- **反馈**：击杀播报、命中/爆头/击杀提示、受击方向指示、闪光白屏、CS2 式血条（`−伤害` + 残影 + 剩余生命）、拆弹/安放进度、弹药告警、C4 爆炸范围圈（地面 + 雷达）、开镜遮罩。
- **性能优化（V0.0.2.2）**：`mergeStaticWorld` 静态网格按材质合并（场景网格 978→469、**draw calls 1113→418**，-62%）；阴影隔帧更新；`updateSpotted` 12.5Hz 节流。

---

## 7. 已知问题 / 待办 / 可优化方向（上一任的诚实清单）

### 性能（仍可继续）
- 418 draw calls 仍有空间：透明静态物（71 个）未合并、每个 bot 约 13 个 mesh（共 115 个）、烟雾/火焰 sprite overdraw（42 层/烟、26 个/火）较多。
- 没有画质档位 / 动态分辨率 / 帧时间自适应；`devicePixelRatio` 上限 1.5 固定；阴影每 2 帧更新，地图大改后阴影质量未细调。
- 每帧逻辑开销：`stepSim` 约 0.9–1.1ms（无头 SwiftShader 测量），`updateHUD` ~0.2ms；大量小对象分配（`new Vector3` 等）可能引起 GC 抖动。

### 视觉 / 美术（ROADMAP 下一版 V0.0.3.0 方向，尚未做）
- 场景美术与建模深度细化：建筑立面（檐口/窗框/百叶/阳台/电缆/招牌）、地面材质分区、道具重做（手推车/水桶/陶罐堆/木梯等）、兵种外观区分（狙击披风/耳机/背包）、第一人称手臂重做、夕阳/黄昏光照预设。
- 纹理/材质仍为少量程序化 Canvas 贴图，可进一步打磨。

### AI（可继续深化）
- 没有真正的**听觉模型**（脚步/换弹/落地声事件，目前只有枪声 `alertBotsNear`）；静步只在速度/动画层，没有"降低被听到距离"的真实收益。
- 混烟是概率启发式；没有假动作、佯攻协同（以及 T 方 AI 假下包/假撤离等）。
- 没有难度细项独立滑杆（目前整体三档）；没有观察 AI 状态的调试 UI/观战显示。
- 视觉发现只看 `losClear` + 朝向 + `alert`，没有"余光/侧身/烟雾边缘"等更细的感知模型。

### 玩法 / 内容
- **只有一张地图**（56×56 沙城）；无第二张地图、无模式选择（只有 5v5 爆破）、无训练场/回放/生涯数据。
- 武器平衡未根据实战数据统计微调；霰弹枪逐弹丸衰减/换弹节奏、移动散布曲线可细调。
- 仅玩家是 CT 起步（半场换边 T）；没有观战/录像；没有键位重绑定 UI（准星/灵敏度/音量有）。
- 没有真正的脚步声系统（`Shift` 静步只影响速度与动画；玩家听不到 AI 脚步）。音效是 WebAudio 合成，非 3D 定位（有简单 pan）。

### 代码层面的坑（改之前请注意）
- `bots.js` 单文件 2400+ 行、状态机分支多且互相 `return`（`updateBot` 的 `if (bot.target)` 分支会提前 return，`botStateUpdate` 在它之后调用；顺序影响 crouch/strafe/walking 的 1 帧延迟）。
- 地图硬编码坐标多：改地图需要同步 `FLOOR_RECTS / CRATE_PAIRS / CRATE_SINGLES / STALLS / T_ROUTES / CT_HOLDS / CT_REINFORCE / T_HOLDS / PLANT_TILES / SPAWN_TILES` 以及小地图底图与测试；注意 `MAP_PAD` 平移。
- `mergeStaticWorld` 之后 `worldGroup` 的旧 mesh 不再单独存在（合并进每材质批次）；新增需要单独引用的道具请设 `userData.noMerge = true`。
- `window.__DP` 只暴露了部分内部函数；新加需要自动化测试的函数记得在 `main.js` 末尾暴露。
- `README.md` 里部分旧段落（如 V0.0.2.0 的武器/标签描述）以本次更新为准；`CHANGELOG.md` 是权威变更记录。

---

## 8. 迁移与交接（Windows ↔ Mac）

### 同机（这台 Windows 电脑）
- 项目就在 `<PROJECT_ROOT>`，直接读取本目录即可。
- 用浏览器打开 `index.html` 即可试玩；`node build.mjs` 构建。

### 到 Mac
交接包位于项目**上一级目录**的 `dust-protocol-handoff/`（不随仓库提交）：

- `dust-protocol-v0.0.2.2.bundle` —— `git bundle`（含全部提交与 tag，体积小，推荐）
- `dust-protocol-v0.0.2.2.zip` —— 完整项目目录（含 `.git`，可直接拷贝解压）
- `README-交接.txt` —— 还原步骤

还原方式（二选一）：

```bash
# 方式 A：git bundle（推荐）
git clone dust-protocol-v0.0.2.2.bundle dust-protocol
cd dust-protocol && git log --oneline -5 && git tag

# 方式 B：zip 解压后直接进入目录（已含 .git）
```

Mac 上测试依赖（可选）：

```bash
npm install --no-save --registry=https://registry.npmmirror.com playwright-core
# 然后用本机 Chrome / Edge 的路径启动（见 §4）
```

### 建议接手步骤
1. 读 `README.md`、`HANDOFF.md`（本文）、`CHANGELOG.md`、`ROADMAP.md`、`VERSIONING.md`。
2. 打开 `index.html` 亲眼玩几局；`node build.mjs` 确认构建可用；`git log` 看历史。
3. 审查代码与运行表现，列出你自己的问题清单与重做计划。
4. 按你的判断自由修改/重做——完成一步就提交，别忘了更新 CHANGELOG/ROADMAP（或你自己的记录方式）。

---

## 9. 给 Astra 的最后一句话

用户说「我对它很信任，你让他自由发挥」。所以：**不要被这份文档或现有代码束缚**。这份文档只是把「现在是什么样、踩过哪些坑、用户在意什么」讲清楚。你完全可以重写架构、重做玩法与美术、换掉 AI 系统，做出一版你认为更好的《沙城协议》。只建议保留 `index.html` 直接可玩和 Git 可回退这两点，让用户随时能回到 V0.0.2.2 对比。

—— 祝顺利，上一任开发助手
