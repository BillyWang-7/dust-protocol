import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const text = fs.readFileSync(new URL('../src/js/major-rosters.js', import.meta.url), 'utf8');
const data = JSON.parse(JSON.stringify(vm.runInNewContext(text + '\nMAJOR_ROSTERS', {})));
assert.equal(data.length, 32);
assert.equal(new Set(data.map(t => t.id)).size, 32);
assert.equal(new Set(data.map(t => t.tag)).size, 32);
for (const [stage, count] of [[1,16],[2,8],[3,8]]) {
  assert.deepEqual(data.filter(t => t.stage === stage).map(t => t.seed),
    Array.from({length: count}, (_, i) => i + 1));
}
const number = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const allowed = {
  svg: { xmlns: /^http:\/\/www\.w3\.org\/2000\/svg$/, viewBox: new RegExp('^[-.0-9 ]+$') },
  g: { fill: /^(?:#[0-9a-f]{3,8}|red|none)$/i, 'clip-path': /^url\(#clippath\)$/ },
  defs: {},
  path: { d: /^[MLHVCSQTAZmlhvcsqtaz0-9.,+\-Ee\s]+$/, fill: /^(?:#[0-9a-f]{3,8}|red|none)$/i, 'fill-rule': /^(?:nonzero|evenodd)$/ },
  polygon: { points: /^[0-9.,+\-Ee\s]+$/, fill: /^(?:#[0-9a-f]{3,8}|red|none)$/i },
  rect: { width: number, height: number, fill: /^(?:#[0-9a-f]{3,8}|red|none)$/i },
  clipPath: { id: /^clippath$/ }
};
function inspectSvg(src) {
  const stack = [];
  let i = 0, defs = 0, uses = 0;
  for (const token of src.matchAll(/<(\/?)([A-Za-z][\w-]*)([^<>]*?)(\/?)>/g)) {
    const [serialized, close, tag, attrs, selfClosing] = token;
    assert.equal(token.index, i, 'no text, declaration or unresolved content between SVG nodes');
    i += serialized.length;
    assert.ok(Object.hasOwn(allowed,tag), 'passive vector element only');
    if (close) { assert.equal(stack.pop(), tag); continue; }
    if (!stack.length) assert.equal(tag, 'svg');
    let attrIndex = 0;
    for (const attr of attrs.matchAll(/\s+([\w-]+)="([^"]*)"/g)) {
      assert.equal(attr.index, attrIndex, 'no unknown SVG attribute syntax');
      attrIndex += attr[0].length;
      const [, key, value] = attr;
      assert.ok(allowed[tag][key]?.test(value), tag+' '+key+' has safe literal value');
      if(key==='clip-path') uses++;
      if(tag==='clipPath'&&key==='id') defs++;
    }
    assert.equal(attrs.slice(attrIndex).trim(), '');
    if (!selfClosing) stack.push(tag);
  }
  assert.equal(i, src.length);
  assert.deepEqual(stack, []);
  assert.equal(uses,defs,'only a declared local geometric clip can be referenced');
}
const handles = new Set();
for (const team of data) {
  assert.match(team.id, /^[a-z0-9_]+$/);
  assert.equal(team.players.length, 5);
  for (const player of team.players) {
    assert.match(player.handle, /^[A-Za-z0-9-]+$/);
    assert.ok(!handles.has(player.handle.toLowerCase()));
    handles.add(player.handle.toLowerCase());
    assert.ok(typeof player.name === 'string' && player.name.trim().includes(' '));
    assert.doesNotMatch(player.name, /[<>\n\r]/);
  }
  const mime = team.logo.match(/^data:image\/(svg\+xml|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  assert.ok(mime, team.id + ' verified offline asset');
  const bytes = Buffer.from(mime[2], 'base64');
  assert.ok(bytes.length <= 60000);
  assert.equal(team.logoSource, 'https://www.pglesports.com/images/CS2_events/PglMajorSingapore/teams/' +
    team.id + (mime[1] === 'webp' ? '.webp' : '.svg'));
  if (mime[1] === 'webp') {
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  } else inspectSvg(bytes.toString('utf8'));
}
for (const [id, active, notActive] of [
  ['9z_globant','history','meyern'], ['fut_esports','SunPayus','cmtry'],
  ['astralis','Anlelele','jabbi'], ['legacy','ksloks','n1ssim'], ['vitality','apEX','jL']
]) {
  const players = data.find(t => t.id === id).players.map(p => p.handle);
  assert.ok(players.includes(active) && !players.includes(notActive));
}
console.log('Singapore Major: exact field/entry sizes, stage seeds, 160 names/handles, five starting substitutions and 32 validated offline PGL marks.');
