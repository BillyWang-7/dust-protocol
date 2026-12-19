# 新加坡 Major：真实选手数据

数据来自 [PGL 官方赛事页面](https://www.pglesports.com/cs2/pgl-major-singapore-2026/) 使用的[赛后记分板](https://www.pglesports.com/data/scoreboards/pgl-major-singapore-2026.json)。PGL 将其标为比赛录像派生数据。共覆盖 32 队、160 名实际首发、107 个系列赛、208 张实际打完的地图；不包含未打的 0:0 占位地图。离线游戏只读取项目内的快照，不会向来源请求数据。

- 每张地图记录 K（击杀）、D（死亡）、A（助攻）、爆头击杀、ADR（每回合平均伤害）和 KAST（击杀、助攻、存活或被补枪的回合占比）。
- 全赛事 K/D/A 和爆头击杀为逐图求和。全赛事 ADR/KAST 以每张地图打完的回合数加权，从官方已四舍五入的逐图数值计算，显示为近似值；KAST 单位是百分比。
- 来源没有给出 HLTV Rating、首杀尝试、道具细分或实战角色，因此不补造。字段缺失以 `null` 表示，不当作 0。
- 玩家替换进阵容是模拟玩法。真实数据仍归原选手，模拟数据单独记录，不把原选手的 K/D 转给玩家。

## 索引

`MAJOR_PLAYER_STATS[handle]` 为赛事汇总；`MAJOR_PLAYER_MAP_STATS[fixtureId]` 为按 PGL 系列赛顺序排列的逐图数组。每张图的选手行是 `[kills,deaths,assists,headshotKills,adr,kast]`。关联使用阶段、队伍、地图和方向校准后的比分；全量匹配唯一，无剩余或复用地图。人名及队伍标识复用 `MAJOR_ROSTERS`。

复核：`node tests/major-player-stats.mjs`。
