// Builds the standalone version as ONE offline HTML file:  bun tools/build-standalone.mjs [output.html]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'OMQM-Lite.html');
const r = await Bun.build({
	entrypoints: [join(root, 'src/web/main.js')], minify: true, target: 'browser', format: 'esm',
	plugins: [{ name: 'web-book', setup(b) {
		b.onResolve({ filter: /core\/excel\.js$/ }, () => ({ path: join(root, 'src/web/book.js') }));
		b.onResolve({ filter: /selftest\.js$/ }, () => ({ path: 'selftest', namespace: 'stub' }));
		b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const runSelfTest = async () => ({ skipped: true });', loader: 'js' }));
	} }],
});
if (!r.success || r.outputs.length !== 1) { console.error(r.logs, r.outputs.length); process.exit(1); }
const js = (await r.outputs[0].text()).replace(/<\/script/gi, '<\\/script');
const css = readFileSync(join(root, 'taskpane.css'), 'utf8') + readFileSync(join(root, 'src/web/web.css'), 'utf8');
const icon = readFileSync(join(root, 'assets/icon-32.png')).toString('base64');
writeFileSync(out, `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OM/QM Lite</title><link rel="icon" href="data:image/png;base64,${icon}">
<style>${css}</style></head><body>
<div id="app"></div><main id="book"></main>
<script>setTimeout(function () { if (!window.OMQM_WEB) document.getElementById('book').innerHTML = '<p style="padding:20px">Tr\\u00ecnh duy\\u1ec7t n\\u00e0y qu\\u00e1 c\\u0169. H\\u00e3y m\\u1edf file b\\u1eb1ng Microsoft Edge ho\\u1eb7c Google Chrome.</p>'; }, 1500);</script>
<script type="module">${js}</script>
</body></html>`);
console.log('Đã tạo:', out, Math.round(readFileSync(out).length / 1024) + ' KB');
