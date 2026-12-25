// Fast checks that need no browser: every file parses, every saver registers, and its card, options and picture are complete.
// node tools/check.mjs
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const web = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'web'), bad = [];
const any = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 1 : any()), set: () => true, apply: () => any(), construct: () => any() });
const w = { document: { createElement: () => any(), addEventListener() {}, write() {} }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, navigator: { languages: ['en'] }, performance, setTimeout, clearTimeout, setInterval: () => 0, console, Path2D: any(), DOMMatrix: any(), OffscreenCanvas: any(), Intl, URL, URLSearchParams, location: { search: '', hash: '' }, requestAnimationFrame() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
w.window = w; w.self = w; const ctx = vm.createContext(w);
const files = [...readFileSync(join(web, 'engine', 'load.js'), 'utf8').matchAll(/'((?:engine|savers)\/[\w-]+\.js)'/g)].map((m) => m[1]);
for (const f of files) { const p = join(web, f); if (!existsSync(p)) { bad.push(`load.js lists ${f}, which does not exist`); continue; } try { vm.runInContext(readFileSync(p, 'utf8'), ctx, { filename: f }); } catch (e) { bad.push(`${f}: ${e.message}`); } }
for (const f of readdirSync(join(web, 'savers'))) if (!files.includes('savers/' + f)) bad.push(`savers/${f} is missing from engine/load.js`);
const AG = w.AG, ids = new Set(), names = new Set();
for (const s of AG.list) {
  const e = (m) => bad.push(`${s.id}: ${m}`); if (ids.has(s.id)) e('id used twice'); ids.add(s.id); if (names.has(s.name)) e(`name "${s.name}" used twice`); names.add(s.name);
  if (!/^[a-z0-9-]+$/.test(s.id)) e('id must be lower case words and dashes'); if (!(Array.isArray(AG.cats) ? AG.cats.some((c) => c === s.cat || c.id === s.cat || c[0] === s.cat) : AG.cats[s.cat])) e(`unknown category ${s.cat}`);
  if (!s.desc || s.desc.length < 20) e('needs a description'); if (!s.tags || s.tags.length < 2) e('needs two or more tags'); if (!existsSync(join(web, 'thumbs', s.id + '.webp'))) e('has no picture in web/thumbs (see CONTRIBUTING.md)');
  try { const d = AG.defaults(s.id); for (const [k, v] of Object.entries(d)) if (v === undefined || Number.isNaN(v)) e(`option ${k} has no default`); } catch (x) { e(x.message); }
}
for (const id of ids) if (!AG.traits[id]) bad.push(`${id}: not measured yet, run node tools/traits.mjs --ids ${id}`); for (const id of Object.keys(AG.traits)) if (!ids.has(id)) bad.push(`traits.js measures ${id}, which is no saver`);
for (const id of AG.seasonal.keys()) if (!ids.has(id)) bad.push(`plays.js gives ${id} a season, but there is no such saver`);
for (const f of readdirSync(join(web, 'thumbs'))) if (!ids.has(f.replace('.webp', ''))) bad.push(`thumbs/${f} belongs to no saver`);
// live data: the page, the Windows program and the bundled samples must agree on which sources exist
const hosts = new Set(Object.values(AG.feeds).filter((f) => !f.fixed).flatMap((f) => AG.feedUrls(f)).map((u) => new URL(u).hostname)), cs = readFileSync(join(web, '..', 'host', 'Data.cs'), 'utf8').match(/WorldHosts = \{([^}]*)\}/), allowed = new Set(cs ? [...cs[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : []);
for (const h of hosts) if (!allowed.has(h)) bad.push(`host/Data.cs WorldHosts lacks ${h}`); for (const h of allowed) if (!hosts.has(h)) bad.push(`host/Data.cs WorldHosts lists ${h}, which no source uses`);
for (const f of Object.values(AG.feeds)) if (!f.fixed && !(AG.samples || {})[f.id]) bad.push(`samples.js has nothing for the source ${f.id}`);
for (const m of JSON.stringify(AG.samples).matchAll(/samples\/[\w-]+\.jpg/g)) if (!existsSync(join(web, m[0]))) bad.push(`${m[0]} is missing`);
console.log(bad.length ? bad.join('\n') + `\n${bad.length} problem(s)` : `${AG.list.length} savers in ${files.filter((f) => f.startsWith('savers/')).length} files and ${hosts.size} data sites: all complete`); process.exit(bad.length ? 1 : 0);
