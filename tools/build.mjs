// Builds a single self-contained HTML file: dist/Double-O-Dill-Food-Fight.html
// Needs esbuild (a dev dependency: `npm install`). The game itself has no runtime dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let esbuild;
try { esbuild = await import('esbuild'); } catch { console.error('esbuild is missing. Run `npm install` first.'); process.exit(1); }

const web = path.join(root, 'web');
const out = await esbuild.build({ entryPoints: [path.join(web, 'src/main.js')], bundle: true, minify: true, format: 'iife', write: false, target: 'es2020' });
let js = out.outputFiles[0].text;
// inline the portrait images as data URIs so the file works with no server
const assetDir = path.join(web, 'assets/portraits');
for (const f of fs.readdirSync(assetDir)) {
  const data = 'data:image/webp;base64,' + fs.readFileSync(path.join(assetDir, f)).toString('base64');
  js = js.split(`assets/portraits/${f}`).join(data);
}
const css = fs.readFileSync(path.join(web, 'style.css'), 'utf8');
let html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<script type="module"[^>]*><\/script>/, () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const file = path.join(root, 'dist', 'Double-O-Dill-Food-Fight.html');
fs.writeFileSync(file, html);
console.log(`Wrote ${path.relative(root, file)} (${(html.length / 1024).toFixed(0)} KB)`);
