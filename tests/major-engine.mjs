import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const get=name=>fs.readFileSync(new URL('../src/js/'+name+'.js',import.meta.url),'utf8');
const M=vm.runInNewContext(get('major-engine')+'\nMajorEngine');
const copy=x=>JSON.parse(JSON.stringify(x));
const teams=copy(M.teams);
assert.equal(teams.length,32);
function play(s,outcome) {
  let n=0;
  for(let next;(next=M.current(s));){
    assert.ok(++n<70);
    const previous=copy(s);
    assert.equal(M.playMap(s,true,'not-a-valid-result'),false);
    assert.deepEqual(copy(s),previous);
    assert.equal(M.playMap(s,outcome(next),next.token),true);
    const accepted=copy(s);
    assert.equal(M.playMap(s,true,next.token),false,'duplicate score event was accepted');
    assert.deepEqual(copy(s),accepted);
    s=copy(s); // materialize new object identities after every map as storage does.
  }
  return s;
}
function validate(s){
  assert.equal(s.matches.length,106);
  assert.equal(s.history.length,106);
  for(const stage of [1,2,3]){
    const matches=s.matches.filter(m=>m.stage===stage);
    assert.equal(matches.length,33);
    const rows=copy(M.standings(s,stage));
    assert.equal(rows.filter(r=>r.status==='advanced').length,8);
    assert.equal(rows.filter(r=>r.status==='eliminated').length,8);
    const prior=new Map(rows.map(t=>[t.id,{w:0,l:0,opponents:[]}]));
    function canAvoidRepeats(ids){
      if(!ids.length)return true;
      const [a,...others]=ids;
      return others.some((b,i)=>!prior.get(a).opponents.includes(b)&&canAvoidRepeats(others.filter((_,j)=>j!==i)));
    }
    for(let round=1;round<=5;round++){
      const batch=matches.filter(m=>m.round===round), groups=new Map();
      for(const m of batch){
        const a=prior.get(m.teamA),key=a.w+':'+a.l;
        (groups.get(key)||groups.set(key,[]).get(key)).push(m);
      }
      if(round>1)for(const group of groups.values()){
        const ids=group.flatMap(m=>[m.teamA,m.teamB]);
        if(canAvoidRepeats(ids))assert.ok(group.every(m=>!prior.get(m.teamA).opponents.includes(m.teamB)));
      }
      for(const m of batch){
      const a=prior.get(m.teamA),b=prior.get(m.teamB);
      assert.ok(a.w<3&&a.l<3);
      assert.equal(a.w,b.w);assert.equal(a.l,b.l);
      assert.equal(m.bestOf,stage===3||a.w===2||a.l===2?3:1);
      if(m.round===1){
        const u=rows.find(r=>r.id===m.teamA),v=rows.find(r=>r.id===m.teamB);
        assert.equal(v.seed-u.seed,8);
      }
      if(m.winner===m.teamA){a.w++;b.l++}else{a.l++;b.w++}
      a.opponents.push(m.teamB);b.opponents.push(m.teamA);
    }
    }
    for(const r of rows){
      const p=prior.get(r.id);
      assert.equal(r.buchholz,p.opponents.reduce((sum,id)=>sum+prior.get(id).w-prior.get(id).l,0));
      assert.equal(p.w,r.wins);
      assert.equal(p.l,r.losses);
    }
  }
  const brackets=s.matches.filter(m=>m.stage===4);
  assert.deepEqual(brackets.map(m=>m.bestOf),[3,3,3,3,3,3,5]);
  assert.equal(brackets.at(-1).winner,s.champion);
  for(const m of s.matches) {
    assert.ok(m.winner);
    assert.equal(Math.max(...m.score),(m.bestOf+1)/2);
    assert.equal(m.maps.length,m.score[0]+m.score[1]);
  }
}
for(const stage of [1,2,3]){
  const teamId=teams.find(t=>t.stage===stage).id;
  const start=M.create({seed:72,teamId});
  assert.equal(M.current(start).stage,stage);
  const champion=play(start,()=>true);
  assert.equal(champion.status,'champion');
  assert.equal(champion.champion,teamId);
  validate(champion);
  const defeat=play(M.create({seed:72,teamId}),()=>false);
  assert.equal(defeat.status,'eliminated');
  assert.equal(defeat.finish,'stage'+stage);
  assert.notEqual(defeat.champion,teamId);
  validate(defeat);
}
const teamId=teams.find(t=>t.stage===1).id;
const make=()=>play(M.create({seed:'frozen-seed',teamId}),t=>t.mapIndex===0&&t.bestOf>1?false:true);
const run=make();
assert.deepEqual(make(),run,'seeded sim determinism');
assert.equal(run.status,'champion');
const final=run.matches.at(-1);
assert.equal(final.score[0]+final.score[1],4);
for(let seed=1;seed<=24;seed++){
  const state=M.create({seed,teamId:teams[seed].id});
  let next;
  while(next=M.current(state))assert.equal(M.playMap(state, (seed+next.round+next.mapIndex)%3!==0,next.token),true);
  validate(copy(state));
}
console.log('Major career: 32 invitees, 3 seeds, 3x33 Swiss + 7 bracket series, correct thresholds/BO lengths, full seeded runs, retry and JSON reload.');
