import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(read('package.json'));
const version = pkg.version;
if (!/^\d+(?:\.\d+){3}$/.test(version)) throw new Error('Expected a four-part game version');

const jsFiles = [
  'src/js/core.js',
  'src/js/major-rosters.js',
  'src/js/major-history.js',
  'src/js/major-player-stats.js',
  'src/js/major-performance.js',
  'src/js/major-engine.js',
  'src/js/team-radio-audio.js',
  'src/js/audio.js',
  'src/js/textures.js',
  'src/js/models.js',
  'src/js/map-layout.js',
  'src/js/map.js',
  'src/js/fx.js',
  'src/js/inventory.js',
  'src/js/weapons.js',
  'src/js/ordnance.js',
  'src/js/pickups.js',
  'src/js/player.js',
  'src/js/match.js',
  'src/js/team-radio.js',
  'src/js/objective.js',
  'src/js/objective-hud.js',
  'src/js/combat.js',
  'src/js/bots.js',
  'src/js/runtime-clock.js',
  'src/js/input-bindings.js',
  'src/js/release-notes.js',
  'src/js/ui.js',
  'src/js/major-styles.js',
  'src/js/major-sim.js',
  'src/js/major-sim-view.js',
  'src/js/major-archive-view.js',
  'src/js/major-comparison-view.js',
  'src/js/major-hub.js',
  'src/js/major-ui.js',
  'src/js/online-host.js',
  'src/js/online-guest.js',
  'src/js/online-client.js',
  'src/js/main.js'
];

let game = jsFiles.map(f => `\n/* ===== ${f} ===== */\n` + read(f)).join('\n');
game = `(function(){\n'use strict';\n${game}\n})();`;
game = game.replace(/<\/script/gi, '<\\/script');

let three = read('vendor/three.min.js').replace(/^console\.warn\(/, 'void (');
three = three.replace(/<\/script/gi, '<\\/script');

// Release history is part of the single-file build, never fetched at runtime.
const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
function releaseInline(line){
  return escapeHtml(line)
    .replace(/\[([^\]]+)\]\([^)]*\)/g,'$1')
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
}
function renderReleaseBody(content){
  let html='', list=false, code=false, raw=[];
  function endList(){if(list){html+='</ul>';list=false;}}
  for(const line of content.split('\n')){
    if(/^\s*`{3}/.test(line)){
      endList();
      if(code){html+='<pre>'+escapeHtml(raw.join('\n'))+'</pre>';raw=[];}
      code=!code;continue;
    }
    if(code){raw.push(line);continue;}
    const bullet=/^\s*[-*+]\s+(.+)$/.exec(line);
    if(bullet){if(!list){html+='<ul>';list=true;}html+='<li>'+releaseInline(bullet[1])+'</li>';continue;}
    endList();
    if(!line.trim()||/^\s*(?:---+|\*\*\*)\s*$/.test(line))continue;
    const head=/^#{3,6}\s+(.+)$/.exec(line), quote=/^>\s*(.+)$/.exec(line);
    if(head)html+='<h4>'+releaseInline(head[1])+'</h4>';
    else if(quote)html+='<blockquote>'+releaseInline(quote[1])+'</blockquote>';
    else html+='<p>'+releaseInline(line)+'</p>';
  }
  endList();
  if(code&&raw.length)html+='<pre>'+escapeHtml(raw.join('\n'))+'</pre>';
  return html;
}
function releaseHistory(markdown) {
  const headings=[...markdown.matchAll(/^##\s+\[(V\d+(?:\.\d+){3})\]([^\n]*)$/gm)];
  if(!headings.length||new Set(headings.map(m=>m[1])).size!==headings.length)
    throw Error('CHANGELOG.md must contain unique four-part version headings');
  return headings.map((m,i)=>({version:m[1],label:m[2].trim().replace(/^\s*[—–-]\s*/,''),content:markdown.slice(m.index+m[0].length,headings[i+1]?.index)}));
}
const releases=releaseHistory(read('CHANGELOG.md'));
const releaseOptions=releases.map(r=>'<option value="'+r.version+'">'+escapeHtml(r.version+(r.label?' · '+r.label:''))+'</option>').join('\n');
const releaseContent=releases.map(r=>'<article data-release="'+r.version+'" hidden><h3>'+escapeHtml(r.version+(r.label?' · '+r.label:''))+'</h3>'+renderReleaseBody(r.content)+'</article>').join('\n');
const css = ['src/style.css','src/menu-v2.css','src/hud-readability.css','src/online.css','src/major-archive.css','src/major-comparison.css','src/major-sim.css'].map(read).join('\n');
let html = read('src/index.template.html');
for (const marker of ['/*__CSS__*/','/*__THREE__*/','/*__GAME__*/','/*__RELEASE_OPTIONS__*/','/*__RELEASE_CONTENT__*/']) {
  if (html.split(marker).length !== 2) throw new Error('Expected one template marker: '+marker);
}
html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__THREE__*/', () => three);
html = html.replace('/*__GAME__*/', () => game);
html = html.replace(/__VERSION__/g, version);
html = html.replace('/*__RELEASE_OPTIONS__*/', () => releaseOptions);
html = html.replace('/*__RELEASE_CONTENT__*/', () => releaseContent);

// Verify that the whole packed game parses before replacing the double-click entry.
new Function(game);
if (/<script\b[^>]+src=/i.test(html)) throw new Error('External scripts are not allowed in the offline build');
const args=process.argv.slice(2);
let output=path.join(root,'index.html');
if(args.length){
  if(args.length!==2 || args[0]!=='--output' || !args[1].endsWith('.html')) {
    throw new Error('Usage: node build.mjs [--output test/name.html]');
  }
  const scratch=path.join(root,'test');
  output=path.resolve(root,args[1]);
  const relative=path.relative(scratch,output);
  if(!relative||relative.startsWith('..')||path.isAbsolute(relative)) throw new Error('Alternate build outputs belong in test/');
  fs.mkdirSync(path.dirname(output),{recursive:true});
}
fs.writeFileSync(output, html, 'utf8');
const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`Built ${path.relative(root,output)} (${kb} KB) · V${version}`);
