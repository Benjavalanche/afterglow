// Lists every registered saver: node tools/list.mjs [--json | --md | --data]   (--md is what docs/SAVERS.md is made from)
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
const win = { URL, devicePixelRatio: 1, addEventListener() {}, performance, localStorage: { getItem: () => null, setItem() {} }, location: { search: '', href: '', protocol: 'file:' } };
const ctx = vm.createContext(Object.assign(win, { window: win, document: stub(), navigator: { userAgent: '' }, console, setTimeout, clearTimeout, setInterval: () => 0, URLSearchParams, Intl, Image: stub(), matchMedia: () => ({ matches: false, addEventListener() {} }) }));
const order = [...fs.readFileSync(path.join(root, 'engine', 'load.js'), 'utf8').matchAll(/'([\w/.-]+\.js)'/g)].map((m) => m[1]);
const files = order.length ? order : [];
const run = (f) => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
for (const f of ['core', 'gl', 'world', 'feeds']) { const p = path.join(root, 'engine', f + '.js'); if (fs.existsSync(p)) run(p); }
for (const f of fs.readdirSync(path.join(root, 'savers')).sort()) run(path.join(root, 'savers', f));
const L = win.AG.list || win.AG.savers || [];
const all = (Array.isArray(L) ? L : Object.values(L));
if (process.argv.includes('--json')) console.log(JSON.stringify(all.map(({ id, name, cat, desc, tags, opts }) => ({ id, name, cat, desc, tags, options: Object.keys(opts || {}).length })), null, 1));
else if (process.argv.includes('--data')) {
  // docs/DATA.md: every public source, how often it is asked, and which savers use it
  const src = fs.readdirSync(path.join(root, 'savers')).map((f) => fs.readFileSync(path.join(root, 'savers', f), 'utf8')).join('\n'), at = [...src.matchAll(/\bid: '([\w-]+)', name:/g)].map((m) => [m.index, m[1]]), F = win.AG.feeds, uses = {};
  at.forEach(([a, id], i) => { const s = win.AG.savers[id], body = src.slice(a, (at[i + 1] || [src.length])[0]); if (s.cat === 'live') for (const k in F) if (body.slice(body.indexOf('make')).includes(`'${k}'`)) (uses[k] = uses[k] || new Set()).add(s.name); });
  const often = (s) => (s < 90 ? `${s} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : s < 172800 ? `${Math.round(s / 3600)} hours` : `${Math.round(s / 86400)} days`), hosts = (f) => (f.fixed ? f.fixed(true).map((q) => q.url) : win.AG.feedUrls(f)).map((u) => new URL(u).hostname);
  console.log(['# Public data', '', 'Made by `node tools/list.mjs --data > docs/DATA.md`. All of it is off until you turn on **Live world data**, each source can be turned off on its own, and only sources a running saver or card needs are asked. No key or account is needed for any of them. Requests carry no name, address or location of yours; the service sees your internet address, as any website does.', '', '| Source | From | Asked at most every | Address | Used by |', '| --- | --- | --- | --- | --- |', ...Object.values(F).map((f) => `| ${f.name} | ${f.by} | ${often(f.every || f.ttl)} | ${[...new Set(hosts(f))].join('<br>')} | ${[...(uses[f.id] || ['Overlay cards'])].join('<br>')} |`), '', 'Samples in `web/engine/samples.js` and `web/samples` are saved answers from the same places, shown and labelled as samples while live data is off. NASA, NOAA and USGS material is in the public domain. The paintings are CC0 from the Cleveland Museum of Art. Train and ship positions are from Fintraffic, digitraffic.fi, under CC BY 4.0. Wikipedia text appears only live, under CC BY-SA, with its source named on screen. None of these organisations are involved in or endorse Afterglow.'].join('\n'));
} else if (process.argv.includes('--md')) {
  const C = win.AG.cats, cats = Array.isArray(C) ? C.map((c) => (Array.isArray(c) ? c : [c.id, c.name])) : Object.entries(C).map(([k, v]) => [k, typeof v === 'string' ? v : v.name]), out = [`# All ${all.length} savers`, '', 'Made by `node tools/list.mjs --md > docs/SAVERS.md`. Every saver has a speed setting besides the options counted here.', ''];
  for (const [id, name] of cats) { const l = all.filter((s) => s.cat === id); if (!l.length) continue; out.push(`## ${name} (${l.length})`, '', '| Saver | What happens | Options |', '| --- | --- | --- |'); for (const s of l) out.push(`| **${s.name}**<br>\`${s.id}\` | ${s.desc} | ${Object.keys(s.opts || {}).filter((k) => k !== 'speed').length} |`); out.push(''); }
  console.log(out.join('\n').trimEnd());
} else for (const s of all) console.log([s.cat, s.id, s.name, s.desc, (s.tags || []).join(',')].join(' | '));
console.error(all.length + ' savers');
void files;
