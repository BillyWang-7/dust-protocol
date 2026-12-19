/* ============================================================
   DUST PROTOCOL — authored zones, cover, spawn and route data
   ============================================================ */
// One absolute 56×56 grid. Layout, AI waypoints and world labels use the same coordinates.
// CS:GO-inspired 3-lane defuse map, not a direct copy: A long/short, mid dogleg, B tunnel/connector.
const FLOOR_RECTS = [
  [23,4,32,10], [29,7,40,10], [15,7,25,10],             // CT spawn & rotations
  [18,10,20,15], [16,13,20,15],                        // B retake elbow, separated from north gate
  [25,10,29,18], [26,17,34,19], [31,18,34,24],         // mid dogleg
  [21,23,34,32], [24,32,29,46], [22,45,34,51],         // market, T mid, T spawn
  [34,44,47,48], [35,42,45,46], [45,31,51,45], [47,24,51,34],         // A long: offset entries
  [44,19,49,26], [42,24,45,26], [44,15,48,20], [39,8,50,17],          // A gate/site
  [33,19,42,22], [35,22,39,32], [37,14,42,20], [30,27,37,32],                        // A short
  [50,33,53,42], [48,41,53,44], [53,12,54,34], [49,11,54,14], [49,15,52,17],
  [34,51,54,52], [52,44,54,52], [53,42,54,44],                        // A courtyard loop
  [8,44,23,48], [8,37,12,46], [8,30,14,39],            // B approach
  [11,23,16,31], [8,17,12,26], [12,19,14,23], [5,8,16,18],            // B tunnels and site
  [14,23,23,27],                                       // B window/connector route (ground-level)
  [4,31,8,43], [7,30,11,33], [7,41,10,43], [4,18,6,32],            // B back alley
  [4,51,23,52], [4,42,6,52]                             // independent B bypass, behind the southern wall
];
// Low stone rise in B connector: no ledges, dead ends or changed route grid.
const MASONRY_DIVIDERS = [[46,25],[47,25],[48,27],[38,21],[12,27],[54,47],[52,44],[53,44],[33,27],[34,25],[41,18],[12,42],[11,40]];
const TERRAIN_RISES = [{id:'b-connector-rise',c0:17,r0:23,c1:20,r1:25,rise:.66,slopeRun:1.5},
  {id:'a-east-gallery-rise',c0:53,r0:20,c1:54,r1:30,rise:1.28,slopeRun:1.25},
  {id:'a-short-rise',c0:35,r0:24,c1:39,r1:28,rise:1.12,slopeRun:1.7}];
const CRATE_PAIRS = [
  {id:'A1',tiles:[[47,10],[48,10]],dir:'h',type:'containerRed'},
  {id:'A2',tiles:[[41,11],[41,12]],dir:'v',type:'stackWood'},
  {id:'AL',tiles:[[48,36],[49,36]],dir:'h',type:'stackArmy'},
  {id:'AC',tiles:[[51,36],[52,36]],dir:'h',type:'stackWood'},
  {id:'B1',tiles:[[6,11],[6,12]],dir:'v',type:'containerTeal'},
  {id:'B2',tiles:[[13,15],[14,15]],dir:'h',type:'stackWood'},
  {id:'BT',tiles:[[11,28],[11,29]],dir:'v',type:'stackArmy'},
  {id:'MN',tiles:[[31,17],[32,17]],dir:'h',type:'stackWood'},
  {id:'MS',tiles:[[24,38],[24,39]],dir:'v',type:'stackArmy'},
  {id:'TX',tiles:[[33,49],[34,49]],dir:'h',type:'stackWood'}
];
const CRATE_SINGLES = [
  [24,5],[31,5],[36,9],[17,8],[18,14],
  [40,16],[43,24],[49,15],[46,21],[50,29],[52,39],[36,21],[44,47],
  [7,16],[13,20],[14,11],[9,20],[15,26],[8,34],[5,37],[9,46],[13,52],[4,46],
  [28,15],[34,22],[22,30],[33,28],[28,35],[23,48],[31,50]
];
const tilePairMid = (a,b) => {
  const p=tileCenter(...a),q=tileCenter(...b);
  return {x:(p.x+q.x)/2,z:(p.z+q.z)/2};
};
const FOUNTAIN = {tiles:[[27,26],[28,26],[27,27],[28,27]],cx:0,cz:-2};
const STALLS = [
  {tiles:[[22,25],[22,26]],...tilePairMid([22,25],[22,26]),alongZ:true,variant:0},
  {tiles:[[32,30],[33,30]],...tilePairMid([32,30],[33,30]),alongZ:false,variant:1}
];
const SPAWN_TILES = {
  CT:[[27,8],[25,7],[26,6],[29,6],[30,7]],
  T:[[27,47],[24,47],[26,49],[29,49],[31,47]]
};
const SPAWN_FLAGS = [
  {team:'CT',c:27,r:4,dc:0,dr:-1},
  {team:'T',c:27,r:51,dc:0,dr:1}
];
const PLANT_TILES = {A:[45,13],B:[10,13]};
const SITE_PLANT_RADIUS = 4.6;
const PREP_LANES = {
  A:{stage:[43,25],mouth:[47,19],entry:[46,16]},
  B:{stage:[14,22],mouth:[10,20],entry:[10,17]}
};
const SITE_TILES = {
  A:[[44,14],[46,14],[45,15],[45,11]],
  B:[[9,13],[11,13],[10,15],[10,11]]
};
const CT_HOLDS = {
  A:[[46,9],[43,15],[51,14],[44,17]],
  B:[[11,11],[7,12],[9,15],[12,17]]
};
const CT_REINFORCE = {
  A:[[43,11],[46,12],[46,15],[42,16]],
  B:[[11,10],[9,15],[15,14],[8,15]]
};
const T_HOLDS = {
  A:[[47,13],[43,13],[45,10],[44,15],[48,16]],
  B:[[7,13],[12,14],[9,11],[11,16],[8,16]]
};
const SITE_THREATS = {
  A:{fromCT:[[38,10],[41,10],[38,9]], fromT:[[47,24],[38,20],[53,17]]},
  B:{fromCT:[[16,9],[16,14],[14,9]], fromT:[[10,21],[5,21],[13,24]]}
};
function tacticalHoldYaw(site,side,hold,index=0) {
  const t=SITE_THREATS[site][side==='T'?'fromCT':'fromT'];
  const a=tileCenter(...hold),b=tileCenter(...t[index%t.length]);
  return yawTo(b.x-a.x,b.z-a.z);
}
const T_ROUTES = {
  A:[
    [[36,46],[47,45],[47,38],[48,31],[47,24],[47,19],[47,16]],
    [[27,40],[26,34],[31,29],[36,29],[37,23],[38,18],[39,15]],
    [[34,51],[43,51],[54,51],[53,47],[54,45],[54,43],[53,40],[53,35],[53,33],[53,27],[53,20],[53,17],[53,12],[50,12]]
  ],
  B:[
    [[18,46],[11,45],[10,39],[10,33],[13,30],[12,25],[10,22],[10,17]],
    [[27,40],[26,34],[24,29],[23,26],[18,25],[14,25],[11,24],[10,19],[9,17]],
    [[22,51],[15,51],[7,51],[5,49],[5,43],[6,40],[6,34],[5,28],[5,22],[6,18],[7,15]]
  ]
};
// Specific places come first; everything outside the walkable grid is marked non-playable.
const MAP_ZONES = [
  ['A \u9ad8\u574e',35,24,39,29,'a'], ['A \u9ad8\u5eca',51,11,54,17,'a'],
  ['A \u8d27\u53f0',35,51,54,52,'a'], ['A \u8d27\u53f0',53,44,54,50,'a'],
  ['B \u5916\u73af',4,51,22,52,'b'], ['B \u5916\u73af',4,43,6,50,'b'],
  ['B \u56de\u9632\u5eca',17,11,20,15,'ct'],
  ['A 东廊',53,17,54,34,'a'], ['B 西廊',4,18,6,32,'b'],
  ['CT 出生点',23,4,32,8,'ct'], ['T 出生点',22,46,34,51,'t'],
  ['A 爆破点',39,8,50,17,'a'], ['B 爆破点',5,8,16,18,'b'],
  ['A 侧庭院',50,33,53,43,'a'], ['B 后巷',4,30,8,43,'b'],
  ['A 小道',33,18,42,22,'a'], ['A 小道',39,14,42,20,'a'],
  ['A 大道',44,18,51,45,'a'], ['A 大道南口',34,44,47,48,'a'],
  ['B 窗口房',11,23,16,27,'b'], ['B 连接',14,23,23,27,'b'],
  ['B 通道',8,17,16,45,'b'], ['B 通道南口',8,44,23,48,'b'],
  ['中路集市',21,23,34,32,'mid'], ['中路北口',25,10,34,23,'mid'],
  ['中路南口',24,32,29,45,'mid'], ['A 警家通道',29,7,40,10,'ct'],
  ['B 警家通道',15,7,25,10,'ct']
];
const MAP_WAYFINDING = [
  ['A FREIGHT','A \u8d27\u53f0',43,52,0,1,'#eab77f'],
  ['B BYPASS','B \u5916\u73af',16,52,0,1,'#76d8cb'],
  ['A LONG','A \u957f\u9053',42,25,-1,0,'#eab77f'],
  ['B SITE','B \u7206\u7834\u70b9',14,21,1,0,'#76d8cb'],
  ['B ARCH','B \u56de\u9632\u5eca',20,14,1,0,'#76d8cb'],
  ['A EAST','A 东廊',54,25,1,0,'#eab77f'],
  ['B WEST','B 西廊',4,24,-1,0,'#76d8cb'],
  ['A LONG','A 大道',51,27,1,0,'#eab77f'],
  ['A SHORT','A 小道',37,17,-1,0,'#eab77f'],
  ['A YARD','A 侧庭院',53,38,1,0,'#eab77f'],
  ['B TUNNEL','B 通道',8,22,-1,0,'#76d8cb'],
  ['B CONNECT','B 连接',19,23,0,-1,'#76d8cb'],
  ['B ALLEY','B 后巷',4,37,-1,0,'#76d8cb'],
  ['MID MARKET','中路集市',22,32,0,1,'#eeddb8'],
  ['CT LINK','CT 回防通道',29,12,1,0,'#86c8ef'],
  ['T EXIT','T 出口',22,50,-1,0,'#ed9f6e']
];

function plantSiteAt(x,z) {
  for (const name of ['A','B']) {
    const [c,r]=PLANT_TILES[name], cx=tileEdgeX(c)+TILE/2, cz=tileEdgeZ(r)+TILE/2;
    if (Math.hypot(x-cx,z-cz)<SITE_PLANT_RADIUS && !circleBlocked(x,z,0.15)) return name;
  }
  return null;
}
