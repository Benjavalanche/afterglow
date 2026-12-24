// Calls every public source in web/engine/feeds.js for real and checks that the answer still has the expected shape.
//   node tools/feeds.mjs [id ...]        test all, or only these
//   node tools/feeds.mjs --save          also rewrite web/engine/samples.js, the labelled snapshot shown while live data is off
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web'), args = process.argv.slice(2), save = args.includes('--save'), want = args.filter((a) => !a.startsWith('--'));
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
const win = { addEventListener() {}, performance, document: stub(), console, setTimeout, clearTimeout, URL, Image: stub(), location: { href: 'file:///' } }; win.window = win; vm.createContext(win);
for (const f of ['core', 'world', 'feeds']) vm.runInContext(fs.readFileSync(path.join(web, 'engine', f + '.js'), 'utf8'), win, { filename: f });
const AG = win.AG, keep = { bikes: (d) => d.filter((_, i) => i % 2 === 0), ships: (d) => d.slice(0, 900), exoplanets: (d) => d.slice(0, 320), sightings: (d) => d.map(({ name, latin, kind, t }) => ({ name, latin, kind, where: '', t, credit: '', url: '' })), wiki: (d) => d, events: (d) => d.slice(0, 160) };
const get = async (u) => { for (let i = 0; ; i++) { try { const a = await fetch(u, { headers: { 'User-Agent': 'Afterglow-screensaver/1.0' }, signal: AbortSignal.timeout(30000) }); if (!a.ok) throw new Error('answered ' + a.status); return await a.text(); } catch (e) { if (i) throw e; await new Promise((r) => setTimeout(r, 1500)); } } };
const list = Object.values(AG.feeds).filter((f) => !f.fixed).filter((f) => !want.length || want.includes(f.id)), out = {}; let bad = 0;
await Promise.all(list.map(async (f) => {
  const t = Date.now();
  try { const d = AG.feedParse(f, await Promise.all(AG.feedUrls(f).map(get))), s = JSON.stringify(d); if (/null,null,null|NaN/.test(s)) throw new Error('holes in the data: ' + s.slice(0, 160)); if (!['epic', 'museum', 'nasa', 'onthisday'].includes(f.id)) /* their sample pictures are bundled in web/samples */ out[f.id] = { at: Date.now(), d: keep[f.id] ? keep[f.id](d) : d }; console.log(`ok    ${f.id.padEnd(12)} ${String(Array.isArray(d) ? d.length + ' items' : 'object').padEnd(11)} ${String((s.length / 1024) | 0).padStart(4)} KB ${String(Date.now() - t).padStart(6)} ms   ${want.length ? s.slice(0, 600) : s.slice(0, 90)}`); }
  catch (e) { bad++; console.log(`FAIL  ${f.id.padEnd(12)} ${e.message}`); }
}));
if (save) { const p = path.join(web, 'engine', 'samples.js'), old = {}; if (fs.existsSync(p)) { const w = { AG: {} }; w.window = w; vm.runInNewContext(fs.readFileSync(p, 'utf8') || '', w); Object.assign(old, w.AG.samples); } const all = Object.assign(old, out); fs.writeFileSync(p, '/* Real answers from the public sources in feeds.js, saved by tools/feeds.mjs. Shown, and labelled as a sample, while live data is off. */\nwindow.AG.samples = {\n' + Object.keys(all).sort().map((k) => `  ${k}: ${JSON.stringify(all[k])}`).join(',\n') + '\n};\n'); console.log('saved', Object.keys(all).length, 'samples,', (fs.statSync(p).size / 1024) | 0, 'KB'); }
console.log(bad ? `${bad} of ${list.length} sources failed` : `all ${list.length} sources answered`); process.exit(bad ? 1 : 0);
