# 《沙城协议》CS2 竞技机制对照

基线：`df5be83`。研究范围只含虚构电子游戏规则、玩家反馈、地图与 AI，不包含现实战术。比较的是规则与反馈，不搬用 Valve 素材。资料截至 2026-12-19。

## 当前版本基准

| 子系统 | 已核实的公开基准 | 基线差异与验收点 |
| --- | --- | --- |
| 赛制 | [Valve 2023 MR12 公告](https://store.steampowered.com/news/posts/?appids=730&enddate=1693615397&feed=steam_community_announcements)：常规最多 24 局；平局加赛 6 局。[5EPC 2026 §2.2 和 §2.7](https://github.com/5EPlay-Official/5EPC-S2-2026/blob/main/5EPC-S2-2026-Rulebook-EN.md#22-match-settings) 明确 12 局换边，常规先到 13；12:12 后每半场 3 局，先赢 4 局赢得该组；3:3 再打。第一组加时沿用下半场阵营，不在第 24 局结束后多换一次。 | 基线为 MR8、先到 9，且进入加时额外换边。测试比分与人物/经济阵营映射，不只测单一领先方。 |
| 比赛预设 | [Valve Major 规则](https://github.com/ValveSoftware/counter-strike_rules_and_regs/blob/main/major-supplemental-rulebook.md#convars-1) 明确 Major 的加时上限覆盖为 0（不设上限）；不要把赛事规则一概当作线上默认。 [ESL 赛制](https://pro.eslgaming.com/tour/2023/10/esl-pro-tour-fall-2023-rule-book-update/) 与上述 5EPC 规则一致：行动 1:55、下包后 40 秒、开局 $800、冻结与购买各 20 秒、重开延迟 5 秒；赛事加时起始 $12,500。职业赛事转播等待与离线游戏的等待不必完全相同。 | 不把“暂停买枪”和“冻结/购买截止”混同。下包之后即使攻击方都出局仍按装置处理；检查同一模拟步中到期和互动结束的先后。赛事型重复加时与休闲压缩节奏宜明确命名。 |
| 经济 | [Valve 2019 经济规则](https://blog.counter-strike.net/fi/2019/03/23517/)：输局后提高失败补助档位，胜局下降一档而非清零；基线 $1,400／$1,900／$2,400／$2,900／$3,400，开半场以第一档以上为起点，即手枪局败方 $1,900。 [Valve 2025-07-16](https://www.counter-strike.net/newsentry/529852487375519749?l=english) 另加入竞技 CT 每个被击败 T 的 $50 团队奖励。 | 基线采用胜即清零、赢家固定 $3,250，失败首级 $1,400；应给玩家和机器人共用同一记账函数，购买/退款与阵营更换有独立回归。2019 经济历史与 2025 调整分别标明；不能据此声称所有现金细节已 1:1。 |
| 换弹 | [Valve 2026-03-18 换弹公告](https://www.counter-strike.net/newsentry/532126482488623353)；[补丁明细](https://www.counter-strike.net/newsentry/532126482488623360)。弹匣供弹武器换弹会丢弃原匣余量，耗一个满匣；多数枪三只备用匣，但不是所有枪；备用数单位随弹匣、逐发装填的霰弹或子弹而不同。 [Valve 2026-09-22](https://www.counter-strike.net/newsentry/674006995886407685) 支持按住慢速静音换弹。 | 基线没有把弹匣机会成本与散弹单发恢复区分为首等概念。验证部分弹匣、无备匣、打断换弹、捡回武器、BOT 和 HUD 的备弹单位。拖弹量不得回收进备用；切枪不得凭空创建弹药。 |
| 烟与投掷物 | [Valve CS2 特性](https://www.counter-strike.net/cs2)：三维烟受地图约束、连续空间与其他烟融合，枪击和 HE 可制造暂时的可视变化。[Valve 2026-09-22](https://www.counter-strike.net/newsentry/674006995886407685) 新增每局投掷物累计购买上限。 | 基线是有效圆与径向阻挡的近似，不是 CS2 三维体素。避免因低画质破坏同一遮挡；把视觉空隙、光线判定、AI 记忆分开测试；购买累计上限与携带上限各自记账。 |
| 枪感与界面 | [Valve 2026-09-23](https://www.counter-strike.net/newsentry/674006995886408819) 准心的粗细与长度用像素并随显示分辨率等比例缩放；[9 月 30 日](https://www.counter-strike.net/newsentry/675133527946166402) 修正对实际散布和不精准度的显示。Valve 早期为 [短点／长扫射不同恢复](https://blog.counter-strike.net/second-shot/) 与 [空中速度对精度的影响](https://blog.counter-strike.net/air-time/) 提供解释，仅作设计沿革。 | 动态准心应从实际散布得出，不重新硬编码一套“动画散布”；可用训练墙做定格测试来区分停步首发、移动、落地、连射、开镜。 |
| 地图与观战 | [Valve Dust II 改版](https://www.counter-strike.net/dust2/) 把人物可读性、掩体附近通行、地图视觉作为不同验收目标。 | 不照着截图复刻；按路径、首接触、遮挡、回防时间、点位与站姿跑配对随机种子。观战是读局势的工具，不应把只在全知转播中可见的信息提供给玩家或机器人。 |

## 赛事样本与证据等级

- **常规结算**：[Valve 的 2026 新加坡 Major 赛后战报](https://store.steampowered.com/news/app/730/view/687524885344290673) 确认 FURIA 对 NAVI 的 Dust II 以 13:5 结算。对应 [PGL 公开全程](https://www.youtube.com/watch?v=46rF9XLm4N0) 和 [PGL 官方集锦](https://www.youtube.com/watch?v=Qri_SDpx2gc)。集锦不能替代全回合，用它统计安静期、购买频率或保枪比例会有选择偏差。
- **加时结算**：[Valve 的科隆 Major 战报](https://store.steampowered.com/news/posts/?appids=730&enddate=1783551042&feed=steam_community_announcements) 确认 2026 半决赛 Team Falcons 与 Team Spirit 的决胜 Dust II 打到 16:12；这可以作为 12:12 后加时 4:0 的规则样例，而非 16 分常规赛。
- **建议复盘字段**：实际赛事与地图、局号、起始阵营、观察窗口、购买类别、首接触发生在哪条路线、是否出现转点/转防、下包或回合结束后状态。稀疏截图只能证明显示出来的读数，不能证明动作先后；赛事战报不代替画面。本段的赛事结算依据 Valve 文字记录，不声称已经观完录像。


### 实际抽看：PGL 新加坡 Major 决赛台（Dust II）

来源：[PGL 官方 Twitch，约 05:30:10 起](https://www.twitch.tv/videos/2957376109?t=5h30m10s)。以下时间为 VOD 播放器时间；括号内是比赛 HUD 时间。对照过连续变化的比赛画面，不是视频标题、评论或缩略图。

- **05:30:28–05:30:33，第二回合，NAVI 0:1 FURIA（1:29→1:24）**：B 点附近在两种第一人称镜头下，烟体与日照中的门口、墙和车辆有很强的明暗层次。转播轮廓和道具路线允许观众在烟旁读局势，却不属于选手视角能力。项目应分别验收玩家/普通死亡观战/中立观摩的可见信息，不从特效层反推出命中和遮挡。
- **05:30:57–05:31:04**：先回放第二回合另一个选手视角，随后回到回合结束，顶栏变为 0:2。不能用这段剪播的间隔倒推游戏冻结秒数。
- **05:31:09–05:31:15，第三回合（1:50→1:44）**：开局有俯视镜头及两队装备价值面板，画面显示装备价值约 $2,900 对 $21,250，同时各角色有不同装备、走向和间距；转回第一人称时从画面局部开始闪白，局势在 HUD 上依然可读。项目可以重点检查手枪局后的装备差异与 HUD 是否让差异易懂，而不是让每个机器人买同一把武器或固定间隔一字排开。

## 工程取舍

这是离线单文件浏览器游戏。Source 2 网络 sub-tick、原版资产及匹配系统不是当前交付。固定模拟步长可以把输入顺序与渲染帧率解耦，但不是 Valve 的联网实现。发布前先跑确定性的规则测试、实际鼠标键盘与离线网络测试，再跑多局不同种子的点位回归。把待查差异当成明确的测试任务，不用高低画质、阵营暗中加成或局部截图掩盖问题。

## 实际抽看（不把转播信息当作选手所知）

- [PGL Singapore Major，Dust II，05:30:28–05:31:15](https://www.twitch.tv/videos/2957376109?t=5h30m28s)：烟遮入口，观战轮廓与玩家第一人称分离；装备价值在下一回合早段仍有明显差异。
- [ESL Cologne Major，Mirage，02:22:19–02:22:51](https://www.twitch.tv/videos/2793944191?t=2h22m19s)：下包后目标倒计时持续显示；最后一名远处守方未马上回防。另看[第 5 回合 02:27:30 附近](https://www.twitch.tv/videos/2793944191?t=2h27m30s)：时钟 22 到 18 秒，两名守方留在 A 点一侧，进攻方在另一侧；相互可见的角度由具体掩体决定。
- [PGL Singapore Major，Ancient，06:55:08–06:55:44](https://www.twitch.tv/videos/2957376109?t=6h55m08s)：下半场手枪局，低暗走廊和亮出口很清晰；箱堆只挡住部分射线，下包后仍有不同角度和可走空间。参考这个做引导和层次，不复制地图。
- [ESL Mirage，02:25:25–02:26:29](https://www.twitch.tv/videos/2793944191?t=2h25m25s)：高窗与低门不是同一条射线，门口烟封后仍要看高处。用它检查沙城的高低差能否真实改变移动、视线、烟边和雷达；目前仍主要是平面图。

## 地图设计与攻防回归

[Valve Dust II](https://www.counter-strike.net/dust2)、[Mirage](https://blog.counter-strike.net/?s=Stream+Classic)、[Inferno](https://www.counter-strike.net/inferno/)、[Nuke](https://www.counter-strike.net/reintroducing_nuke/) 的设计记录共同指向：先确认线路在对局中的作用，再谈加宽、改变高低差或美术刷新。Inferno 的路线给了到口前投掷和多人移动的空间；Mirage 的重做保留了主要到点时间及跳跃；Nuke 的高处是实用动线，不只是高处的装饰。沙城应独立测不同出生位首接触、进点前遮蔽、侧线最后汇合点、回防替代入口和角色背景对比。进攻至少区分控图、分推和进点；守方按接触转点，回防保留最短拆弹路和非同门支援，确认已来不及才后撤。不能用单局胜率替代几何审计。
