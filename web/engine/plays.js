/* What has played, and what should play next: a memory that lasts from one run to the next, seasons, and which savers suit the night */
(function () {
  'use strict';
  const AG = window.AG, MAX = 400, KEY = 'afterglow-plays';

  /* ---------- measured character of every saver (engine/traits.js, made by tools/traits.mjs) ----------
     [0 steady, 1 flickers from busy movement, 2 flashes; movement 0..100; light 0..100]. A saver can also say `flash: true` itself. */
  AG.traits = AG.traits || {};
  const T = (id) => AG.traits[id];
  AG.mood = {
    flashes: (id) => { const t = T(id); return !!(t && t[0] === 2) || !!(AG.savers[id] && AG.savers[id].flash); },
    flickers: (id) => { const t = T(id); return !!t && t[0] === 1 && !AG.mood.flashes(id); },
    unsteady: (id) => AG.mood.flashes(id) || AG.mood.flickers(id),
    calm: (id) => { const t = T(id); return !!t && !AG.mood.unsteady(id) && t[1] <= 16; },
    lively: (id) => { const t = T(id); return !!t && t[1] >= 50; },
    dark: (id) => { const t = T(id); return !!t && t[2] <= 24; },
    bright: (id) => { const t = T(id); return !!t && t[2] >= 58; },
    night: (id) => { const t = T(id); return !!t && !AG.mood.unsteady(id) && t[1] <= 40 && t[2] <= 24; },
  };

  /* is it between two times of day? "22:30" to "07:00" runs past midnight */
  AG.between = (from, to, d = new Date()) => { const m = (x) => { const [h, k] = String(x).split(':').map(Number); return (h || 0) * 60 + (k || 0); }, n = d.getHours() * 60 + d.getMinutes(), a = m(from), z = m(to); return a < z ? n >= a && n < z : n >= a || n < z; };

  /* ---------- seasons ---------- */
  const SEASON = {
    winter: ['snowed-in', 'snow-people', 'snow-globes', 'frost', 'pond-skaters', 'powder-run', 'half-pipe', 'gondola-village', 'campfire', 'finnish-trains', 'cabin-window'],
    spring: ['cherry-blossom', 'butterflies', 'server-garden', 'herbarium', 'kite-festival', 'vines', 'rain-on-glass'],
    summer: ['sandcastles', 'surf-break', 'pacific-sunset', 'tide-line', 'tide-pools', 'fireflies', 'caustics', 'laundry-day', 'rubber-ducks'],
    autumn: ['acorn-bounce', 'thunderstorm', 'boids', 'night-train'],
  };
  AG.seasonOf = (d = new Date(), south = false) => ['winter', 'spring', 'summer', 'autumn'][(Math.floor(((d.getMonth() + 1) % 12) / 3) + (south ? 2 : 0)) % 4];
  const seasonal = new Map(Object.entries(SEASON).flatMap(([k, L]) => L.map((id) => [id, k]))); AG.seasonal = seasonal;

  /* ---------- the pool: everything the playlist may pick from ---------- */
  AG.allowed = (s, id) => !s.hidden.includes(id) && !(s.playlist.noFlash && AG.mood.unsteady(id));
  AG.isNight = (s, d) => { const n = s.playlist.nights; return !!(n && n.on && AG.between(n.from, n.to, d)); };
  AG.poolOf = (s, d) => {
    const p = s.playlist, all = AG.list.map((x) => x.id); let ids = all;
    if (p.source === 'favorites') ids = ids.filter((i) => s.favorites.includes(i)); else if (p.source === 'cats') ids = ids.filter((i) => p.cats.includes(AG.savers[i].cat)); else if (p.source === 'rated') ids = ids.filter((i) => (s.ratings[i] || 0) >= 4); else if (p.source === 'custom') ids = p.items.filter((i) => AG.savers[i]);
    ids = ids.filter((i) => AG.allowed(s, i));
    if (!ids.length) ids = all.filter((i) => AG.allowed(s, i));                       /* nothing chosen: play everything, but still nothing that was ruled out */
    if (!ids.length) ids = all.filter((i) => !(p.noFlash && AG.mood.unsteady(i)));
    if (AG.isNight(s, d)) { const q = ids.filter(AG.mood.night); if (q.length) return q; const r = all.filter((i) => AG.allowed(s, i) && AG.mood.night(i)); if (r.length) return r; }
    return ids;
  };

  /* ---------- memory ---------- */
  const P = (AG.plays = { list: [] });
  P.load = async () => { let l = null; if (AG.host.native) l = await AG.host.ask('plays', {}, 4000); else try { l = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { /* private mode */ } P.list = (Array.isArray(l) ? l : []).filter((x) => x && AG.savers[x.id]).slice(-MAX); return P.list; };
  P.note = (p) => { P.list.push(p); if (P.list.length > MAX) P.list.shift(); if (AG.host.native) AG.host.post('played', { play: p }); else try { localStorage.setItem(KEY, JSON.stringify(P.list)); } catch (e) { /* private mode */ } };
  P.clear = () => { P.list = []; if (AG.host.native) AG.host.post('plays.clear'); else try { localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };
  AG.host.on('played', (p) => { if (p && AG.savers[p.id]) { P.list.push(p); if (P.list.length > MAX) P.list.shift(); } });

  /* How often something comes round: five stars three times as often as three, one or two stars half as often, and what fits the season a little more. */
  AG.weight = (s, id, d) => { let w = 1; if (s.playlist.rated) { const r = s.ratings[id] || 3; w = r >= 5 ? 3 : r === 4 ? 2 : r <= 2 ? 0.5 : 1; } if (s.playlist.seasons && seasonal.has(id)) w *= seasonal.get(id) === AG.seasonOf(d, s.sources.weather.on && s.sources.weather.lat < 0) ? 1.6 : 0.6; return w; };

  /* Next one. A saver rests until most of the others have had a turn, longest unseen first, and two of a kind do not follow each other. */
  AG.choose = (s, pool, o = {}) => {
    const rnd = o.rnd || Math.random, L = o.plays || P.list, not = o.not || new Set(), age = new Map(); for (let i = L.length - 1, a = 1; i >= 0; i--, a++) if (!age.has(L[i].id)) age.set(L[i].id, a);
    let c = pool.filter((id) => !not.has(id)); if (!c.length) c = pool; const last = L.length && AG.savers[L[L.length - 1].id];
    c = c.map((id) => { const w = AG.weight(s, id, o.now), rest = (pool.length * 0.7) / w, k = age.has(id) ? age.get(id) / rest : 9; return { id, k, w: w * (k >= 9 ? 3 : Math.min(2.5, k)) }; });
    let q = c.filter((x) => x.k >= 1); if (!q.length) { const m = Math.max(...c.map((x) => x.k)); q = c.filter((x) => x.k === m); }
    if (last) { const v = q.filter((x) => AG.savers[x.id].cat !== last.cat); if (v.length) q = v; }
    let t = rnd() * q.reduce((a, x) => a + x.w, 0); for (const x of q) if ((t -= x.w) <= 0) return x.id; return q[q.length - 1].id;
  };
  /* in order: carry on after the one that came last on this display */
  AG.following = (pool, display, L = P.list) => { for (let i = L.length - 1; i >= 0; i--) if (L[i].d === display) { const k = pool.indexOf(L[i].id); if (k >= 0) return pool[(k + 1) % pool.length]; } return pool[0]; };
})();
