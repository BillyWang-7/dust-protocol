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
  'src/js/combat.js',
  'src/js/bots.js',
  'src/js/runtime-clock.js',
  'src/js/input-bindings.js',
  'src/js/ui.js',
  'src/js/major-styles.js',
  'src/js/major-hub.js',
  'src/js/major-ui.js',
  'src/js/main.js'
];

let game = jsFiles.map(f => `\n/* ===== ${f} ===== */\n` + read(f)).join('\n');
game = `(function(){\n'use strict';\n${game}\n})();`;
game = game.replace(/<\/script/gi, '<\\/script');

let three = read('vendor/three.min.js').replace(/^console\.warn\(/, 'void (');
three = three.replace(/<\/script/gi, '<\\/script');

const css = read('src/style.css');
let html = read('src/index.template.html');
for (const marker of ['/*__CSS__*/','/*__THREE__*/','/*__GAME__*/']) {
  if (html.split(marker).length !== 2) throw new Error('Expected one template marker: '+marker);
}
html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__THREE__*/', () => three);
html = html.replace('/*__GAME__*/', () => game);
html = html.replace(/__VERSION__/g, version);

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
