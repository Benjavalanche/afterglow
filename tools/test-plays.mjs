// Checks what the playlist picks, without a browser: repeats, ratings, order, nights, flashing, seasons.
// node tools/test-plays.mjs
import { readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const web = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'web'), w = { document: { createElement: () => ({ getContext: () => ({}) }), addEventListener() {} }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, performance, setTimeout, console };
w.window = w; vm.createContext(w); for (const f of ['core', 'settings', 'traits', 'plays']) vm.runInContext(readFileSync(join(web, 'engine', f + '.js'), 'utf8'), w, { filename: f });
const AG = w.AG, cats = Object.keys(AG.cats), N = 260; let bad = 0; const check = (n, ok, x = '') => { console.log(`${ok ? 'pass' : 'FAIL'}  ${n}${x === '' ? '' : '  ' + x}`); if (!ok) bad++; };
for (let i = 0; i < N; i++) { AG.add({ id: 's' + i, name: 'S' + i, cat: cats[i % cats.length], desc: '', make() {} }); AG.traits['s' + i] = [i % 9 === 0 ? 2 : i % 9 === 1 ? 1 : 0, (i * 7) % 100, (i * 13) % 100]; }
const S = (p = {}, x = {}) => { const s = AG.defaultSettings(); Object.assign(s.playlist, p); return Object.assign(s, x); }, noon = new Date(2026, 5, 10, 12), late = new Date(2026, 5, 10, 23);
const play = (s, n, o = {}) => { const L = [], R = AG.rng(7); for (let i = 0; i < n; i++) { const pool = AG.poolOf(s, o.now || noon); L.push({ id: AG.choose(s, pool, { plays: L, rnd: R, now: o.now || noon }), d: '' }); } return L.map((x) => x.id); };
const gap = (L) => { const at = {}; let g = Infinity; L.forEach((id, i) => { if (id in at) g = Math.min(g, i - at[id]); at[id] = i; }); return g; }, count = (L, f) => L.filter(f).length, all = play(S(), 1300);
check('nothing repeats before most others had a turn', gap(all) >= N * 0.7 - 1, `closest repeat after ${gap(all)} of ${N}`);
check('everything gets its turn', new Set(all.slice(0, N * 2)).size > N * 0.97, `${new Set(all.slice(0, N * 2)).size} of ${N} within two rounds`);
check('two of a kind never follow each other', all.every((id, i) => !i || AG.savers[id].cat !== AG.savers[all[i - 1]].cat));
{ const r = {}; for (let i = 0; i < 40; i++) r['s' + i] = i < 20 ? 5 : 1; const L = play(S({}, { ratings: r }), 3000), hi = count(L, (x) => r[x] === 5) / 20, lo = count(L, (x) => r[x] === 1) / 20, mid = count(L, (x) => !r[x]) / (N - 40); check('high ratings come round more, low ones less', hi > mid * 1.9 && lo < mid * 0.75, `5 stars ${hi.toFixed(1)}, unrated ${mid.toFixed(1)}, 1 star ${lo.toFixed(1)} times each`); }
check('hidden ones never play', !play(S({}, { hidden: ['s3', 's4'] }), 600).some((x) => x === 's3' || x === 's4'));
check('flashing ones never play when left out', !play(S({ noFlash: true }), 600).some((x) => AG.traits[x][0] > 0));
check('also when only flashing ones are chosen', !play(S({ noFlash: true, source: 'custom', items: ['s0', 's9'] }), 100).some((x) => AG.traits[x][0] > 0));
{ const s = S({ nights: { on: true, from: '21:30', to: '07:00' } }); check('nights are dark and quiet', play(s, 200, { now: late }).every((x) => AG.mood.night(x))); check('days are not limited', new Set(play(s, 500)).size > 200); }
check('an empty choice plays something', play(S({ source: 'favorites' }), 20).length === 20 && play(S({ source: 'custom', items: ['s5'] }), 5).every((x) => x === 's5'));
{ const two = play(S({ source: 'custom', items: ['s5', 's6'] }), 8); check('two savers take turns', two.every((x, i) => !i || x !== two[i - 1]), two.join(' ')); }
{ const pool = AG.poolOf(S({ mode: 'order' }), noon), L = [{ id: 's41', d: 'A' }, { id: 's7', d: 'B' }]; check('order carries on where each display stopped', AG.following(pool, 'A', L) === 's42' && AG.following(pool, 'B', L) === 's8' && AG.following(pool, 'C', L) === 's0' && AG.following(pool, 'A', [{ id: 's' + (N - 1), d: 'A' }]) === 's0'); }
check('time ranges run past midnight', AG.between('22:30', '07:00', late) && !AG.between('22:30', '07:00', noon) && AG.between('09:00', '17:00', noon));
check('seasons, north and south', AG.seasonOf(new Date(2026, 11, 24)) === 'winter' && AG.seasonOf(new Date(2026, 6, 1)) === 'summer' && AG.seasonOf(new Date(2026, 11, 24), true) === 'summer' && AG.seasonOf(new Date(2026, 3, 1)) === 'spring' && AG.seasonOf(new Date(2026, 9, 1)) === 'autumn');
{ const a = AG.defaultSettings(), pl = a.playlist; AG.adoptSettings(a, { favorites: ['s1'], playlist: { minutes: 9 } }); check('settings saved elsewhere are taken over', a.favorites[0] === 's1' && a.playlist.minutes === 9 && a.playlist.nights.from === '21:30' && pl !== a.playlist); }
console.log(bad ? `${bad} problem(s)` : 'all good'); process.exit(bad ? 1 : 0);
