import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

class Vec {
  constructor(x,y,z){Object.assign(this,{x,y,z});}
  length(){return Math.hypot(this.x,this.y,this.z);}
  divideScalar(n){this.x/=n;this.y/=n;this.z/=n;return this;}
}
const player={team:'CT',alive:true,isPlayer:true,pos:new Vec(0,0,0)};
const foe={team:'T',alive:true,pos:new Vec(5,0,4)};
const ally={team:'CT',alive:true,pos:new Vec(5,0,4)};
const G={time:1,flashTimer:0,cpuOnly:false},bomb={state:'planted',site:'B',pos:new Vec(5,0,5)};
const ctx=vm.createContext({TT:'T',G,player,bots:[foe],bomb,THREE:{Vector3:Vec},visible:false,wall:false});
const source=fs.readFileSync(new URL('../src/js/objective-hud.js',import.meta.url),'utf8');
vm.runInContext(`function botSeenBy(target,viewer){return visible||viewer!==player;} function rayWorld(){return wall?{}:null;}\n`+source+'\nthis.view=ObjectiveHUD;',ctx);
const view=ctx.view;
assert.equal(view.marker(),null,'enemy looking at its own device does not transfer knowledge to CT');
ctx.visible=true;ctx.wall=true;G.time=2;
assert.equal(view.marker(),null,'accurate collision blocks a nominal view');
ctx.wall=false;G.flashTimer=.9;G.time=3;
assert.equal(view.marker(),null,'blinded player cannot confirm a position');
ctx.bots.push(ally);G.time=4;
assert.equal(view.marker().site,'B','living teammate confirms position independently of radio toggles');
ally.alive=false;G.time=9;
assert.equal(view.marker().site,'B','fixed known position persists');
bomb.state='dropped';G.flashTimer=0;G.time=10;
assert.equal(view.marker().site,null,'dropped marker does not expose a planned site');
ctx.visible=false;bomb.pos.x=9;G.time=11;
assert.equal(view.marker().x,5,'observed drop is a snapshot, never a live hidden entity');
G.time=14;assert.equal(view.marker(),null,'unseen drop expires');
bomb.state='planted';G.time=15;G.cpuOnly=true;assert.equal(view.marker().site,'B','neutral exhibition sees the public observer position');
G.cpuOnly=false;assert.equal(view.marker(),null,'observer access does not leak into player-side knowledge');
player.team='T';assert.equal(view.marker().site,'B','own planting side knows its device');
view.reset();player.team='CT';assert.equal(view.marker(),null,'full reset discards previous knowledge');
console.log('Objective HUD: 12 cases; observer-only device info, real sight, report lifetime, side privacy, and round reset.');
