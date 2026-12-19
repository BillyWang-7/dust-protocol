import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Node {
  constructor(){ this.children=[];this.position={set(){}};this.rotation={};this.scale={set(){},setScalar(){}}; }
  add(n){this.children.push(n);n.parent=this;}
  remove(n){this.children=this.children.filter(x=>x!==n);n.parent=null;}
  traverse(fn){fn(this);for(const child of this.children)child.traverse(fn);}
}
class Disposable { dispose(){} }
const source=['pickups','combat'].map(n=>fs.readFileSync(new URL('../src/js/'+n+'.js',import.meta.url),'utf8')).join('\n');
const ct=(x,kit=false)=>({team:'CT',alive:true,pos:{x,z:0},defuseKit:kit});
const player=ct(0), subject=ct(.5), body={...ct(.15,true),alive:false,weapon:'knife'};
const bots=[subject], G={state:'playing',phase:'live',time:10};
let blocked=false;
const web=vm.createContext({G,player,bots,body,CT:'CT',TT:'T',WEAPONS:{},rand:()=>0,losClear:()=>!blocked,isBlockedAt:()=>false,
 circleBlocked:()=>false,THREE:{Group:Node,Mesh:Node,Sprite:Node,RingGeometry:Disposable,MeshBasicMaterial:Disposable,SpriteMaterial:Disposable},
 scene:new Node(),VM:{},TEX:{},addBox(){},Sound:{buy(){}},updateHUD(){},showToast(){}});
const run=(s)=>vm.runInContext(s,web);
run(source);
run('dropBotLoot(body); dropBotLoot(body)');
assert.equal(run('pickups.length'),1);
assert.equal(run('pickupDisplayName(pickups[0])'),'\u62c6\u5f39\u94b3');
assert.equal(body.defuseKit,false);
run('recoverNearbyKits()');
assert.equal(player.defuseKit,false);
G.time++;
blocked=true;run('recoverNearbyKits()');
assert.equal(run('pickups.length'),1);
blocked=false;player.team='T';run('recoverNearbyKits()');
assert.equal(player.defuseKit,false);
assert.equal(subject.defuseKit,true);
assert.equal(run('pickups.length'),0);
player.team='CT'; body.defuseKit=true;run('dropDefuseKit(body)');
G.time++;
player.pos.x=1.9;
run('player.nearPickup = pickups[0]');
assert.equal(run('tryPickupNearby()'),true);
assert.equal(player.defuseKit,true);
body.defuseKit=true;run('dropDefuseKit(body)');
G.time++;run('recoverNearbyKits()');
assert.equal(run('pickups.length'),1,'neither existing owner consumes duplicate');
subject.defuseKit=false;subject.defusing=true;run('recoverNearbyKits()');
assert.equal(run('pickups.length'),1,'does not alter active defuse duration');
subject.defusing=false;G.phase='buy';run('recoverNearbyKits()');
assert.equal(run('pickups.length'),1,'no collection in buy phase');
G.phase='live';player.defuseKit=false;player.pos.x=0;subject.pos.x=.14;
run('recoverNearbyKits()');
assert.equal(subject.defuseKit,true,'nearest eligible CT wins even when human also in range');
assert.equal(player.defuseKit,false);
run('clearPickups()');
assert.equal(run('pickups.length'),0);
console.log('Kit drop: one death drop, ready delay, wall, CT/T, bot/player, duplicate, active defuse, buy and cleanup.');
