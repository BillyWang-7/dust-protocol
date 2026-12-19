import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(read('package.json'));
const version = pkg.version;

const jsFiles = [
  'src/js/core.js',
  'src/js/audio.js',
  'src/js/textures.js',
  'src/js/models.js',
  'src/js/map.js',
  'src/js/fx.js',
  'src/js/player.js',
  'src/js/bots.js',
  'src/js/ui.js',
  'src/js/main.js'
];

let game = jsFiles.map(f => `\n/* ===== ${f} ===== */\n` + read(f)).join('\n');
game = `(function(){\n'use strict';\n${game}\n})();`;
game = game.replace(/<\/script/gi, '<\\/script');

let three = read('vendor/three.min.js').replace(/^console\.warn\(/, 'void (');
three = three.replace(/<\/script/gi, '<\\/script');

const css = read('src/style.css');
let html = read('src/index.template.html');
html = html.replace('/*__CSS__*/', () => css);
html = html.replace('/*__THREE__*/', () => three);
html = html.replace('/*__GAME__*/', () => game);
html = html.replace(/__VERSION__/g, version);

fs.writeFileSync(path.join(root, 'index.html'), html, 'utf8');
const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`Built index.html (${kb} KB) · V${version}`);
