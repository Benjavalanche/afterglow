/* Settings model + bridge to the native host (or localStorage in a plain browser) */
(function () {
  'use strict';
  const AG = window.AG;

  AG.defaultSettings = () => ({
    version: 1,
    displays: { mode: 'independent', per: {} },          // independent | mirror | span | primary ; per: {name:{role:'follow'|'saver'|'black', saver:id}}
    zones: 'one',                                         // one | two | three | center | shuffle  (only on displays wider than about 2:1)
    playlist: { mode: 'shuffle', source: 'all', cats: [], items: [], single: 'glyph-rain', minutes: 5, transition: 'random', surprise: true, rated: true, seasons: true, noFlash: false, nights: { on: false, from: '21:30', to: '07:00' } },
    favorites: [], hidden: [], ratings: {}, seen: [],     // ratings: id -> 1..5; seen: sorted at least once
    opts: {},                                             // per-saver option overrides
    look: { quality: 'auto', fps: 60, finish: 'soft', brightness: 100, showName: true, pixelShift: true, dim: { on: false, from: '22:30', to: '07:00', level: 40 } },
    overlay: { on: false, place: 'right', widgets: ['clock', 'weather', 'sys'], ticker: false, opacity: 70, scale: 100 },
    sources: {
      sys: true,
      steam: { on: true },
      claude: { on: false, showProjects: false },
      ollama: { on: false, url: 'http://localhost:11434' },
      weather: { on: false, lat: 51.4769, lon: 0, place: 'Greenwich', unit: 'F' },
      world: { on: false, off: [] },                      // public live data (engine/feeds.js); off: ids the user does not want
      news: { on: false, feeds: ['https://feeds.bbci.co.uk/news/world/rss.xml', 'https://www.nasa.gov/feed/', 'https://hnrss.org/frontpage', 'https://feeds.arstechnica.com/arstechnica/index'] },
      photos: { folder: '' },
      audio: true,
      privacy: false,
    },
    server: { gentle: true, gentleFps: 20, busyCpu: 80, keepAwake: false, batteryFps: 30 },
    exit: { mouse: 12, hotkeys: true, grace: 1.2 },
    clock24: false,
  });

  const merge = (a, b) => { if (!b) return a; for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], b[k]); else if (b[k] !== undefined) a[k] = b[k]; } return a; };
  AG.mergeSettings = (s) => merge(AG.defaultSettings(), s);
  /* take over settings saved elsewhere without breaking references to the object everyone already holds */
  AG.adoptSettings = (S, s) => { const n = AG.mergeSettings(s); for (const k in S) if (!(k in n)) delete S[k]; return Object.assign(S, n); };

  /* ---------- host bridge ---------- */
  const wv = window.chrome && window.chrome.webview;
  const listeners = {}, waiting = {};
  let seq = 0;
  const H = (AG.host = {
    native: !!wv,
    post(cmd, data) { if (wv) wv.postMessage(JSON.stringify(Object.assign({ cmd }, data))); },
    ask(cmd, data, ms = 15000) { if (!wv) return Promise.resolve(null); const id = ++seq; H.post(cmd, Object.assign({ id }, data)); return new Promise((res) => { waiting[id] = res; setTimeout(() => { if (waiting[id]) { delete waiting[id]; res(null); } }, ms); }); },
    on(type, f) { (listeners[type] = listeners[type] || []).push(f); },
  });
  if (wv) wv.addEventListener('message', (e) => {
    const m = e.data; if (!m) return;
    if (m.reply && waiting[m.reply]) { const f = waiting[m.reply]; delete waiting[m.reply]; f(m.data); return; }
    (listeners[m.type] || []).forEach((f) => f(m.data));
  });
  H.on('data', (d) => { for (const k in d) AG.data[k] = d[k]; AG.data.live = true; });
  H.on('photos', (d) => { AG.data.photos = Array.isArray(d) ? d : []; });
  H.on('audio', (d) => { const A = AG.audio; for (let i = 0; i < 64; i++) A.bands[i] = Math.max(d.b[i] / 255, A.bands[i] * 0.82); if (d.w) for (let i = 0; i < 512; i++) A.wave[i] = d.w[i >> 1] / 127; A.stamp = performance.now(); });

  AG.loadSettings = async function () {
    if (wv) { const r = await H.ask('settings.get'); return AG.mergeSettings(r || {}); }
    try { return AG.mergeSettings(JSON.parse(localStorage.getItem('afterglow') || '{}')); } catch (e) { return AG.defaultSettings(); }
  };
  AG.saveSettings = function (s) { if (wv) H.post('settings.set', { settings: s }); else try { localStorage.setItem('afterglow', JSON.stringify(s)); } catch (e) { /* private mode */ } };

  /* ---------- the user's own savers: every .js file in Documents\\Afterglow\\Savers, loaded after the built-in ones ---------- */
  AG.own = { files: [], problems: {} };
  AG.loadOwn = async function () {
    const L = wv ? (await H.ask('mine', {}, 4000)) || [] : []; AG.own.files = L.map((f) => f.name); AG.own.problems = {};
    for (const f of L) await new Promise((done) => {
      const s = document.createElement('script'), oops = (e) => { AG.own.problems[f.name] = String((e.error && e.error.message) || e.message || e); }; s.crossOrigin = 'anonymous'; s.src = f.url; s.dataset.own = f.name; s.async = false;
      const n = AG.list.length, end = () => { removeEventListener('error', oops); if (!AG.own.problems[f.name] && !AG.list.some((d) => d.own === f.name)) AG.own.problems[f.name] = 'It does not call AG.add, so there is nothing to show'; s.remove(); done(n); };
      addEventListener('error', oops); s.onload = end; s.onerror = () => { AG.own.problems[f.name] = 'It could not be read'; end(); }; document.head.append(s);
    });
  };

  /* ---------- demo data so every dashboard looks alive before it is configured ---------- */
  AG.demoData = function () {
    const t = Date.now() / 1000, n = (k, s = 0.05) => AG.noise(t * s, k * 7.7) * 0.5 + 0.5, h = new Date().getHours();
    return {
      demo: true,
      sys: { host: 'demo-pc', cpu: 12 + 50 * n(1), cores: Array.from({ length: 16 }, (_, i) => 100 * AG.clamp(n(i + 20, 0.2) * 1.2 - 0.2)), memUsed: 14.2 + 4 * n(2), memTotal: 32, gpu: { name: 'Demo GPU', util: 20 + 70 * n(3), temp: 48 + 20 * n(4), memUsed: 5.1, memTotal: 16, power: 90 + 60 * n(5) }, net: { down: 8e6 * n(6), up: 3e6 * n(7) }, disks: [{ name: 'C:', free: 310, total: 1000 }, { name: 'D:', free: 640, total: 2000 }], uptime: 86400 * 23 + t % 86400 },
      steam: { ok: true, running: null, downloads: [{ name: 'Demo Game', pct: (t * 0.4) % 100, done: ((t * 0.4) % 100) * 48e7, total: 48e9 }], installed: 87, recent: [{ name: 'Demo Game', last: t - 7200 }] },
      claude: { ok: true, active: 2, sessions: [{ name: 'Session 1', ago: 4, model: 'demo' }, { name: 'Session 2', ago: 95, model: 'demo' }], out: 184000, input: 2300000, msgs: 412, hourly: Array.from({ length: 24 }, (_, i) => (i > h ? 0 : Math.round(9000 * AG.clamp(AG.noise(i * 0.7, 3) + 0.35)))), status: 'All systems operational' },
      ollama: { ok: true, loaded: [{ name: 'demo-model:8b', vram: 5.1 }], installed: 6 },
      weather: { ok: true, place: 'Greenwich', temp: 68, unit: 'F', code: 2, desc: 'Partly cloudy', hi: 71, lo: 57, wind: 8, hum: 61, hourly: Array.from({ length: 24 }, (_, i) => 62 + 8 * Math.sin((i - 8) / 24 * AG.TAU)), daily: [] },
      news: ['Headlines appear here once you add RSS feeds in Settings', 'This is placeholder text, not real news', 'Any RSS or Atom feed works: news, blogs, release notes', 'Afterglow fetches feeds locally and stores nothing online'].map((title, i) => ({ title, source: 'Demo feed', ts: t - i * 3600 })),
    };
  };
  /* live value if the host has it, otherwise clearly labelled demo data */
  AG.get = (k) => { const d = AG.data[k]; if (d) return d; if (AG.data.live && AG.data.noDemo) return null; const now = Date.now(); if (!AG._demo || now - AG._demoAt > 900) { AG._demo = AG.demoData(); AG._demoAt = now; } return Object.assign(Array.isArray(AG._demo[k]) ? [...AG._demo[k]] : { ...AG._demo[k] }, { demo: true }); };
  AG.isDemo = (k) => !AG.data[k];

  AG.fmt = {
    bytes: (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : (b / 1e3).toFixed(0) + ' KB'),
    k: (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n || 0))),
    dur: (s) => { s = Math.max(0, s | 0); const h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); },
    up: (s) => { const d = (s / 86400) | 0, h = ((s % 86400) / 3600) | 0, m = ((s % 3600) / 60) | 0; return d ? `${d}d ${h}h` : `${h}h ${m}m`; },
    ago: (s) => (s < 60 ? 'now' : s < 3600 ? ((s / 60) | 0) + 'm ago' : s < 86400 ? ((s / 3600) | 0) + 'h ago' : ((s / 86400) | 0) + 'd ago'),
    time: (d = new Date(), sec) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: sec ? '2-digit' : undefined, hour12: !(AG.settings && AG.settings.clock24) }),
  };
})();
