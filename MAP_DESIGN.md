# 沙城地图重设计：CS:GO 对照、路线数据与验收

## 参考范围

以 CS:GO 末期 **5v5 竞技爆破图**为首要样本：Mirage、Inferno、Nuke、Overpass、Vertigo、Ancient、Anubis。Valve 明确说明巴黎 Major 周期用 Anubis 替换 Dust II，不表示 Dust II 退出普通竞技：[2022 地图更新](https://blog.counter-strike.net/2022/11/40368/)。扩展对照 Dust II、Train、Cache、Cobblestone、Tuscan、Canals 等轮换或有历史设计价值的地图。人质图、搭档、军备竞赛、合作和生存不直接当作对称爆破路线来套用。

[公开归档的 Source 1 客户端地图配置](https://github.com/SteamTracking/GameTracking-CS2/blob/0db18428d819d0aafef527e5d153855b4197618b/csgo/gamemodes.txt)只用来盘点条目；它保留历史和兼容键，和 Valve 赛事轮换公告不一致时以后者为准。附录是归档地图键排查表，不等于该日的排位清单，也不意味着每条都已重新试玩或观看录像。

### 地图类别与版本不能混用

- [Valve 首发 Canals](https://blog.counter-strike.net/2017/03/18185/)：开阔场地与小型连接空间并存；借的是快慢与开合对比，不照搬布局。
- [Valve Overpass 调整复盘](https://blog.counter-strike.net/2014/04/9284/)：分别调整先到点的时间和回防入口掩护；用它检查沙城新外线的时间成本，以及守方回防是不是只有一条实用线路。
- [Valve 2017 人质地图公告](https://blog.counter-strike.net/2017/11/19594/)、[激流大行动](https://blog.counter-strike.net/2021/09/35436/)、[2022 轮换](https://blog.counter-strike.net/2022/02/37199/)：历史竞技、人质、搭档与生存按版本分开。附录继续作为查漏清单；下一轮优先补 Basalt、Breach 等历史竞技样本，再看人质图布局作为非爆破模式参考，不宣称已经逐图复盘。

## 逐图借鉴，不搬运布局

| 地图 | 核对到的重点及对沙城的要求 |
| --- | --- |
| Mirage | Valve 重制先看热图、录像再保留角落和时间；[设计过程](https://blog.counter-strike.net/?s=Stream+Classic)。本地先测几处关键时点，角色高度背景要读得清；高窗必须能改变视线或路线。 |
| Inferno | [设计说明](https://www.counter-strike.net/inferno)把通行、角色可见性和投掷空间同时处理；备战口要容许队友经过，不把一面掩体做成卡人瓶颈。 |
| Nuke | [重制设计](https://www.counter-strike.net/reintroducing_nuke/)同时调整堆叠包点的转点时间和可达路线；层高不能只给俯视方单向优势。沙城的第一步只做真实地面高低，不冒称已经支持上下重叠的楼层。 |
| Overpass | [Valve 设计复盘](https://blog.counter-strike.net/2014/04/9284/)用出门时序与连接路调整转点；沙城新增的捷径要衡量双方而非单看最短路径。 |
| Vertigo | [坡道设计变更](https://blog.counter-strike.net/2019/05/24314/)显示坡顶空间与落脚点是玩法参数；不用隐形台阶代替攀高，玩家、AI 与投掷物均需验证。 |
| Ancient | [Valve 更新](https://blog.counter-strike.net/2022/12/40758/)微调可视边界和关卡通道，另对照实看 Ancient 录像中的明暗衔接；减少人高处噪声，不抹去遮挡物边界。 |
| Anubis | [官方 Anubis 记录](https://blog.counter-strike.net/?s=anubis)与[碰撞补丁](https://blog.counter-strike.net/2022/12/40758/)兼顾中路、水道和投掷；一条路加了风格不能算增加了独立进点。 |
| Dust II | [重制资料](https://www.counter-strike.net/dust2)注重保留路线辨认度；沙城的不同入口需要不同第一视线，不能只是雷达上画了三条线。 |
| Train | [CS:GO 回归公告](https://blog.counter-strike.net/2014/12/11049/)及 [Valve 后续重制说明](https://www.counter-strike.net/reintroducing_train/)作版本区分；用模块化掩体看清间距，不抄布置。 |
| Cache | [2019 轮换](https://blog.counter-strike.net/2019/04/23823/)属于 CS:GO；记录里的 2026 决赛是 CS2 版本，只借鉴看得到的遮挡和窗层，不混为同一布局。 |
| Cobblestone | [Valve 新旧图设计回顾](https://blog.counter-strike.net/2013/)与[移出服役公告](https://blog.counter-strike.net/2018/04/20339/)分别作为历史对照；长路线要有实际回报，不以地图面积衡量丰富度。 |
| Tuscan、Canals | [Tuscan 的官方匹配更新](https://blog.counter-strike.net/page/4/?s=maps)和归档配置验证的是地图范围，不代替逐项几何分析。后续分开核对这类轮换图和其他历史地图。 |

## 沙城这一轮实际变更与衡量

- 上一版 B 主路和 B 外路的各出生位估算中，第一视线同时落在同一片南部暴露口。五个 T 出生位置分别模拟时，二者第一接触约 5.1–7.4 秒，虽然地图画了两条线，第一批决策却一样。两个旧固定防守位都能看见这处入口。A 主路和外侧也有类似问题，仍是下一块目标。
- **B 外环**提前从出生区分离，通过 4 米宽的有墙掩护绕行，再由西侧进入；中路、原 B 主路以及 CT 北口和侧门保留。中央出生位外环约增加 20 米，换得更晚暴露、不同首视线。路线数据是栅格路径与固定视线估计，并非已经证明攻守平衡。
- **B 连接道**的 0.66 米缓坡有真实可走的斜面。人物、AI、镜头、掉落物、C4、烟火落地点、子弹与投掷物使用同一地形支撑。仍是每个水平坐标一层地面，不是已实现 Nuke 式双层重叠楼层。
- **下一段重构**：分开 A 外侧与主路的第一接触，做能够绕过一条视线却有时间成本的高廊；包点有两条互不复用同一门口的回防线。先过灰盒验收再增加墙饰和光影细节。

## V0.2.1.0：把入口分开，再测第一次交火

- A 小道从西南独立进点，实地爬升 1.12 米；A 长道从南面进点；东廊从东面进点，最高 1.28 米。三条路线不是三条线汇进一个门。全图可连通的地面从 1,524 格增至 1,624 格（约 400 平方米的水平投影）；仍不是同一坐标的上下两层。
- A 长道用错开的墙口打断旧视线，底下的路没有改成单人瓶颈。B 主道也增加错位遮挡。普通 A 进攻让 AI 支援去小道，长道仍保留先锋与持包者。
- 用同样的三个随机种子跑 A、B 的 5v5 默认手枪局；从开打时刻计时，分别记录首次被 AI 看到和首次扣血。对每个方案观察最多 75 秒。

| 方案 | A 首见（秒） | A 首次掉血（秒） | 到达 A 小道口的 AI | B 首见（秒） | B 首次掉血（秒） |
| --- | --- | --- | --- | --- | --- |
| V0.2.0.0 | 17.50–17.80 | 18.47–21.87 | 3/3 | 15.37 | 16.07–17.40 |
| 只加宽和拆口 | 16.63–16.73 | 17.33–19.03 | 5/6 | 15.33–15.40 | 15.90–17.03 |
| 加宽后只挡 A 长道一处 | 16.47–17.00 | 17.60–18.00 | 3/6 | 15.40–15.43 | 15.93–17.57 |
| 错位墙口但撤掉小道遮挡 | 18.37–20.00 | 19.53–20.97 | 4/6 | 16.60 | 17.90–20.13 |
| 最终错位墙口 | 18.47–20.10 | 20.80–22.37 | 6/6 | 16.57–16.63 | 18.63–21.63 |

- 5v5 表演赛旧版有一名可走小道的 AI；人类占一个 T 位并由 AI 持包时，另用两次同种子测试验证旧版没有安排人走小道。最终版两局都有 AI 被派去，一局在 24.77 秒抵达入口，另一局在入口外被击倒；撤掉小道遮挡，两局都没走到。样本小，不用这些数字推断胜率：东廊是否绕太远、守方回防先到多久、不同购买与多人时是否堵路仍需验证。
- 两次额外的 5v5 完整对局共 46 回合，分别为 CT 13:11 和 T 13:9；都完成换边、结算及重开，并有布包、拆包回合。不是胜率估计，也不覆盖加时与引爆分支。
- 复跑开局：`node tests/browser.mjs index.html --no-screenshot tests/browser-route-matrix.js`；跑整场：`node tests/browser.mjs index.html --no-screenshot tests/browser-soak.js`。录制工具 `tests/browser-replay-sample.js` 可抽取小道 AI 第一人称，复核准星所在视野和遮挡；录像与截图放在 Git 忽略的 `test/`。

## A 点新货台和东廊

- 新外线从南面货台转进东廊，五个出生位在 1–8 个栅格步内与 A 长道分开。两条线旧版分别在 `(48,35)` 和 `(51,43)` 首次暴露，但都落在同一个固定防守位的视线；货台新版在 `(54,49)` 首次暴露于另一组防守位。用三个不同固定防守视角复核，不把路线名字当作不同交火角度。
- A 外线中央路线 68→80 个节点（差约 24 米），A 长道 58、中路 54 不变。五个出生位共用格心从 23–30 降到 6–13。全图 1,524 个可走格均连通；不根据这些几何数值承诺对局平衡。
- 东廊坡面由真实世界碰撞支撑，窄廊中心最高 1.28 米；用独立材质、导向线和坡面清楚的边缘标出高度。没有虚构栏杆或藏在画外的障碍。该段是单层地形的高度变化，不是上下叠层。
- 下一阶段先测新货台和防守回防的路线选择与成功率，再做可以在同一水平位置从不同楼层通过的原创灰盒；届时另验收雷达、镜头、路径搜索与层间声音。

## 过关条件

1. 从所有出生点验证每条路径可走、第一接触不同、长短路成本可解释；AI 跑得过，不靠坐标传送。
2. 坡顶、坡面与掩体渲染、角色脚底、准星射线、投掷物反弹、C4、拾取同时核对；要比较真实录制路径而非只检查网格。
3. 检查两边到点与转点的时间，记录两阵营和多种种子的走位分布/胜率。未获得足够数据前不称为平衡。
4. 其他版本与历史地图不混淆；[录像和射击说明](CS2_REFERENCE.md)注明可观察事实、推断以及后续需要实测的问题。

## 归档地图键附录

- Classic defusal / variants (80): `de_abbey`, `de_ali`, `de_ancient`, `de_anubis`, `de_austria`, `de_aztec`, `de_bank`, `de_basalt`, `de_bazaar`, `de_biome`, `de_blackgold`, `de_blagai`, `de_boyard`, `de_breach`, `de_cache`, `de_cache_scrimmagemap`, `de_calavera`, `de_canals`, `de_castle`, `de_cbble`, `de_chalice`, `de_chinatown`, `de_chlorine`, `de_coast`, `de_crete`, `de_dust`, `de_dust2`, `de_elysion`, `de_empire`, `de_engage`, `de_extraction`, `de_facade`, `de_favela`, `de_grind`, `de_guard`, `de_gwalior`, `de_hive`, `de_inferno`, `de_iris`, `de_lake`, `de_library`, `de_lite`, `de_log`, `de_marquis`, `de_mikla`, `de_mirage`, `de_mirage_scrimmagemap`, `de_mist`, `de_mocha`, `de_mutiny`, `de_nuke`, `de_overgrown`, `de_overpass`, `de_pitstop`, `de_prime`, `de_rails`, `de_ravine`, `de_resort`, `de_royal`, `de_ruby`, `de_ruins`, `de_safehouse`, `de_santorini`, `de_seaside`, `de_season`, `de_shipped`, `de_shortdust`, `de_shortnuke`, `de_shorttrain`, `de_stmarc`, `de_studio`, `de_subzero`, `de_sugarcane`, `de_swamp`, `de_thrill`, `de_train`, `de_tulip`, `de_tuscan`, `de_vertigo`, `de_zoo`
- Hostage mode families (18): `cs_agency`, `cs_apollo`, `cs_assault`, `cs_backalley`, `cs_climb`, `cs_cruise`, `cs_downtown`, `cs_insertion`, `cs_insertion2`, `cs_italy`, `cs_militia`, `cs_motel`, `cs_museum`, `cs_office`, `cs_rush`, `cs_siege`, `cs_thunder`, `cs_workout`
- Arms Race (5): `ar_baggage`, `ar_dizzy`, `ar_lunacy`, `ar_monastery`, `ar_shoots`
- Danger Zone (7): `dz_blacksite`, `dz_county`, `dz_ember`, `dz_frostbite`, `dz_junglety`, `dz_sirocco`, `dz_vineyard`
- Guardian (8): `gd_bank`, `gd_cbble`, `gd_crashsite`, `gd_dizzy`, `gd_lake`, `gd_lunacy`, `gd_rialto`, `gd_sugarcane`
- Co-op (4): `coop_autumn`, `coop_cementplant`, `coop_fall`, `coop_kasbah`
- Utility / training (2): `lobby_mapveto`, `training1`
