/* Afterglow engine core: registry, random, noise, palettes, stage helpers.
   Plain scripts (no modules, no build step) so the whole thing also runs from file:// */
(function () {
  'use strict';
  const AG = (window.AG = { savers: {}, list: [], version: '1.2.0' });

  /* ---------- categories ---------- */
  AG.cats = {
    classic: 'Classic revival', retro: 'Retro computing', nerd: 'Code & algorithms', maker: 'Makers & hardware',
    games: 'Games', screen: 'Stories & cinema', art: 'Art & design', nature: 'Nature', winter: 'Winter & climbing',
    places: 'Places', music: 'Music & sound', physics: 'Physics & light', space: 'Space', science: 'Science',
    clock: 'Clocks', live: 'Live from the world', info: 'Dashboards & info',
  };

  /* ---------- math ---------- */
  const TAU = Math.PI * 2;
  AG.TAU = TAU;
  AG.clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  AG.lerp = (a, b, t) => a + (b - a) * t;
  AG.map = (x, a, b, c, d) => c + ((x - a) / (b - a)) * (d - c);
  AG.smooth = (a, b, x) => { x = AG.clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  AG.ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  AG.easeOut = (t) => 1 - Math.pow(1 - AG.clamp(t), 3);
  AG.bounce = (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };
  AG.mod = (a, n) => ((a % n) + n) % n;

  /* ---------- seeded random ---------- */
  AG.rng = function (seed) {
    let a = seed >>> 0;
    const R = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    R.f = (lo, hi) => lo + (hi - lo) * R();
    R.i = (lo, hi) => Math.floor(lo + (hi - lo + 1) * R());
    R.p = (arr) => arr[Math.floor(R() * arr.length)];
    R.s = () => (R() < 0.5 ? -1 : 1);
    R.b = (p = 0.5) => R() < p;
    R.g = () => Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(TAU * R());
    R.sh = (arr) => { const o = arr.slice(); for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
    return R;
  };

  /* ---------- noise ---------- */
  const perm = new Uint8Array(512);
  { const r = AG.rng(1337), p = Array.from({ length: 256 }, (_, i) => i); const q = r.sh(p); for (let i = 0; i < 512; i++) perm[i] = q[i & 255]; }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y, z) => { const b = h & 15, u = b < 8 ? x : y, v = b < 4 ? y : b === 12 || b === 14 ? x : z; return ((b & 1) === 0 ? u : -u) + ((b & 2) === 0 ? v : -v); };
  /* Perlin noise, roughly -1..1 */
  AG.noise = function (x, y = 0, z = 0) {
    const X0 = Math.floor(x), Y0 = Math.floor(y), Z0 = Math.floor(z), X = X0 & 255, Y = Y0 & 255, Z = Z0 & 255;
    x -= X0; y -= Y0; z -= Z0;
    const u = fade(x), v = fade(y), w = fade(z), A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z, L = AG.lerp;
    return L(L(L(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u), L(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      L(L(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u), L(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  };
  AG.fbm = (x, y = 0, z = 0, o = 4) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += a * AG.noise(x, y, z); n += a; a *= 0.5; x *= 2.03; y *= 2.03; z *= 2.03; } return s / n; };
  AG.hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  /* ---------- colour ---------- */
  const hex = (h) => { if (h[0] === 'r') return h.match(/[\d.]+/g).slice(0, 3).map(Number); h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  AG.hex = hex;
  AG.rgba = (c, a) => { const [r, g, b] = typeof c === 'string' ? hex(c) : c; return `rgba(${r | 0},${g | 0},${b | 0},${a})`; };
  AG.mix = (a, b, t) => { const x = typeof a === 'string' ? hex(a) : a, y = typeof b === 'string' ? hex(b) : b; return '#' + [0, 1, 2].map((i) => Math.round(AG.clamp(x[i] + (y[i] - x[i]) * t, 0, 255)).toString(16).padStart(2, '0')).join(''); };
  AG.hsl = (h, s, l, a = 1) => `hsla(${AG.mod(h, 360)},${s}%,${l}%,${a})`;
  AG.hsv = (h, s, v) => { h = AG.mod(h, 1) * 6; const i = Math.floor(h), f = h - i, p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f)); return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6]; };

  AG.palettes = {
    'Afterglow': ['#0b0714', '#ff5e5b', '#ffb84d', '#c86bfa', '#4ed8ff', '#fff1d6'],
    'After hours': ['#05060d', '#3a86ff', '#8338ec', '#ff006e', '#fb5607', '#ffbe0b'],
    'Phosphor green': ['#010801', '#0f3d14', '#1f8a2c', '#39d353', '#8dff9a', '#e4ffe6'],
    'Amber CRT': ['#0c0500', '#5a2c00', '#a85a00', '#ff9a1f', '#ffc566', '#fff0cf'],
    'Ice': ['#04101c', '#12466b', '#2f8fc4', '#7fd0ee', '#c9f0ff', '#ffffff'],
    Lava: ['#12040a', '#ff3d1f', '#ff8a1f', '#ffc83a', '#e81f5a', '#8f1fd0'],
    Neon: ['#05040c', '#ff2a8a', '#22e0ff', '#a8ff3a', '#ffd23a', '#9b5bff'],
    'Ember': ['#0d0302', '#5c1007', '#b32d0c', '#f2661b', '#ffb03b', '#fff3c4'],
    'Synthwave': ['#12032b', '#ff2a8a', '#a020f0', '#2de2e6', '#ff8c42', '#f9f871'],
    'Pacific': ['#021a2b', '#0a4d68', '#088395', '#05bfdb', '#00ffca', '#f4f9d8'],
    'Forest': ['#07110a', '#1f4d2b', '#4b8b3b', '#9cc25a', '#dfe8a6', '#f5c86a'],
    'Desert': ['#1c0d06', '#7c3f1d', '#c9702f', '#eaa85a', '#f6d79b', '#7fb7be'],
    'Candy': ['#1b1030', '#ff70a6', '#ff9770', '#ffd670', '#e9ff70', '#70d6ff'],
    'Pastel': ['#2a2a3c', '#a0c4ff', '#ffadad', '#fdffb6', '#caffbf', '#ffc6ff'],
    'Bauhaus': ['#f1e8d5', '#d62f27', '#1f4e9e', '#f2b71c', '#1b1b1b', '#e98a7a'],
    'Mono': ['#000000', '#444444', '#888888', '#bbbbbb', '#dddddd', '#ffffff'],
    'Paper': ['#f4efe4', '#1d1c1a', '#8a2b1f', '#345a6e', '#c0913c', '#6d7f5b'],
    'Aurora': ['#020b16', '#0fd98b', '#3ff0c0', '#4a7dff', '#a24bff', '#e6fff5'],
    'Cherry': ['#190a12', '#8c1c3f', '#e0456f', '#ff9db5', '#ffd9e2', '#a7c796'],
    'Deep sea': ['#00060f', '#00324a', '#006b7d', '#18b8a6', '#8ff0d4', '#ff7f6b'],
    'Ultraviolet': ['#0a0218', '#3c0ca3', '#7209b7', '#b5179e', '#f72585', '#4cc9f0'],
    'Vaporwave': ['#1a0f3c', '#ff71ce', '#01cdfe', '#05ffa1', '#b967ff', '#fffb96'],
    'Copper': ['#0a0f0d', '#214a3f', '#3f8a73', '#b8703a', '#e39e5c', '#ffe0b8'],
    'Old Glory': ['#0a1128', '#c1121f', '#fdf0d5', '#669bbc', '#003049', '#ffffff'],
    'RGB': ['#000000', '#ff0033', '#00ff66', '#0066ff', '#ffee00', '#ff00dd'],
    'Mint': ['#0b1a17', '#1a936f', '#88d498', '#c6dabf', '#f3e9d2', '#ff8fa3'],
  };
  AG.paletteNames = Object.keys(AG.palettes);
  AG.pal = function (name, R) {
    if (name === 'Random' || !AG.palettes[name]) { const n = AG.paletteNames.filter((x) => x !== 'Mono' && x !== 'Phosphor green' && x !== 'Amber CRT'); name = n[Math.floor((R || Math.random)() * n.length)]; }
    const all = AG.palettes[name], c = all.slice(1), rg = c.map(hex);
    const light = hex(all[0]).reduce((a, b) => a + b, 0) > 380;
    const P = { name, bg: all[0], c, light, ink: light ? '#1a1a1a' : '#ffffff' };
    /* sample smoothly around the palette ring, t is any number */
    P.raw = (t) => { t = AG.mod(t, 1) * c.length; const i = Math.floor(t), f = t - i, a = rg[i % c.length], b = rg[(i + 1) % c.length]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
    P.at = (t, a = 1) => { const r = P.raw(t); return `rgba(${r[0] | 0},${r[1] | 0},${r[2] | 0},${a})`; };
    P.rgb = (t) => P.raw(t).map((v) => v / 255);
    P.i = (i) => c[AG.mod(i | 0, c.length)];
    P.i3 = (i) => rg[AG.mod(i | 0, c.length)].map((v) => v / 255);
    return P;
  };

  /* ---------- registry ----------
     AG.add({id,name,cat,desc,tags,kind:'2d'|'gl',opts,presets,make(S)->{draw(t,dt),end()}})
     Option shorthand: [min,max,default,label,step] | {sel:[...],def,label} | {on:true,label} | 'palette name' */
  AG.add = function (d) {
    const opts = {};
    for (const k in d.opts || {}) {
      const v = d.opts[k];
      if (Array.isArray(v)) opts[k] = { type: 'range', min: v[0], max: v[1], def: v[2], label: v[3] || k, step: v[4] || (Number.isInteger(v[0]) && Number.isInteger(v[1]) && Number.isInteger(v[2]) && v[1] - v[0] > 4 ? 1 : (v[1] - v[0]) / 100) };
      else if (k === 'pal') opts[k] = { type: 'pal', def: v, label: 'Colours' };
      else if (v.sel) opts[k] = { type: 'select', options: v.sel, def: v.def || v.sel[0], label: v.label || 'Style' };
      else if ('on' in v) opts[k] = { type: 'bool', def: v.on, label: v.label };
      else if ('text' in v) opts[k] = { type: 'text', def: v.text, label: v.label };
    }
    opts.speed = { type: 'range', min: 0.2, max: 3, def: 1, step: 0.1, label: 'Speed' };
    d.opts = opts;
    d.kind = d.kind || '2d';
    d.tags = d.tags || [];
    const own = typeof document !== 'undefined' && document.currentScript && document.currentScript.dataset && document.currentScript.dataset.own;
    if (typeof own === 'string') { d.id = 'own-' + String(d.id || d.name || own).toLowerCase().replace(/[^a-z0-9]+/g, '-'); d.own = own; d.name = d.name || d.id; d.desc = d.desc || `From ${own}.`; if (!AG.cats[d.cat]) d.cat = 'own'; if (d.cat === 'own') AG.cats.own = 'My own'; if (typeof d.make !== 'function') throw new Error('it has no make function'); const i = AG.list.findIndex((x) => x.id === d.id); if (i >= 0) AG.list.splice(i, 1); }
    else if (AG.savers[d.id]) console.error('duplicate saver id ' + d.id);
    AG.savers[d.id] = d;
    AG.list.push(d);
    return d;
  };
  AG.defaults = (id) => { const o = {}, d = AG.savers[id]; for (const k in d.opts) o[k] = d.opts[k].def; return o; };
  /* "Surprise me": random but sensible option values */
  AG.surprise = function (id, R) {
    const o = AG.defaults(id), d = AG.savers[id];
    for (const k in d.opts) {
      const p = d.opts[k];
      if (k === 'speed' || p.type === 'text' || p.fixed) continue;
      if (p.type === 'select') o[k] = R.p(p.options);
      else if (p.type === 'pal' && R.b(0.65)) o[k] = R.p(AG.paletteNames);
      else if (p.type === 'range') { const mid = p.def, v = mid + (R.b() ? p.max - mid : p.min - mid) * R() * 0.55; o[k] = Math.round(v / p.step) * p.step; }
    }
    return o;
  };

  /* ---------- fonts (system only, nothing to download) ---------- */
  AG.font = {
    ui: '"Segoe UI Variable Display","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Ubuntu,sans-serif',
    mono: '"Cascadia Mono",Consolas,Menlo,"DejaVu Sans Mono",monospace',
    din: 'Bahnschrift,"DIN Alternate","Avenir Next Condensed","Roboto Condensed","Arial Narrow",sans-serif',
    heavy: 'Impact,Haettenschweiler,"Arial Narrow Bold","Anton",sans-serif',
    serif: 'Georgia,"Times New Roman",serif',
    script: '"Segoe Script","Brush Script MT","Snell Roundhand",cursive',
    pixel: '"Lucida Console",Monaco,"Courier New",monospace',
    cjk: '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif',
    kai: 'KaiTi,STKaiti,"Kaiti SC","Noto Serif CJK SC",serif',
  };

  /* ---------- stage: everything a saver gets handed ---------- */
  AG.stage = function (def, canvas, o, seed, env) {
    const W = canvas.width, H = canvas.height, R = AG.rng(seed);
    const S = { def, c: canvas, W, H, o, R, seed, env, u: Math.min(H, W * 0.62) / 1080, asp: W / H, wide: W / H > 2.1, audio: AG.audio, data: AG.data, noise: AG.noise };
    S.P = AG.pal(o.pal || 'Afterglow', R);
    if (def.kind === '2d') {
      const g = (S.g = canvas.getContext('2d', { alpha: false }));
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      AG.tools2d(S, g, W, H);
    }
    return S;
  };

  /* array of n items; the callback also gets {length:n} */
  AG.times = (n, f) => { n = Math.max(0, Math.floor(n)); const a = { length: n }; return Array.from(a, (_, i) => f(i, a)); };
  AG.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };

  const glowCache = new Map();
  AG.glowSprite = function (col) {
    let s = glowCache.get(col);
    if (!s) {
      if (glowCache.size > 200) glowCache.clear();
      s = AG.canvas(128, 128); const g = s.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64), h = col[0] === '#' ? hex(col) : (col.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(Number);
      gr.addColorStop(0, AG.rgba(h, 1)); gr.addColorStop(0.25, AG.rgba(h, 0.45)); gr.addColorStop(0.55, AG.rgba(h, 0.12)); gr.addColorStop(1, AG.rgba(h, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowCache.set(col, s);
    }
    return s;
  };

  AG.tools2d = function (S, g, W, H) {
    S.bg = (c) => { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = c; g.fillRect(0, 0, W, H); };
    S.fade = (a, c = '#000') => { g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.fillStyle = c; g.fillRect(0, 0, W, H); g.globalAlpha = 1; };
    S.grad = (stops, x0 = 0, y0 = 0, x1 = 0, y1 = H) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => (Array.isArray(s) ? gr.addColorStop(s[0], s[1]) : gr.addColorStop(i / (stops.length - 1), s))); return gr; };
    S.rad = (x, y, r, stops) => { const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(0.01, r)); stops.forEach((s, i) => (Array.isArray(s) ? gr.addColorStop(s[0], s[1]) : gr.addColorStop(i / (stops.length - 1), s))); return gr; };
    S.circ = (x, y, r, f) => { if (f) g.fillStyle = f; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.fill(); };
    S.ring = (x, y, r, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); g.stroke(); };
    S.line = (x0, y0, x1, y1, col, w) => { if (col) g.strokeStyle = col; if (w) g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    S.poly = (pts, f, close = true) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath(); if (f) { g.fillStyle = f; g.fill(); } };
    S.rr = (x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (f) { g.fillStyle = f; g.fill(); } };
    /* additive glow without the cost of shadowBlur */
    S.glow = (x, y, r, col, a = 1) => { const op = g.globalCompositeOperation, ga = g.globalAlpha; g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, a); g.drawImage(AG.glowSprite(col), x - r, y - r, r * 2, r * 2); g.globalAlpha = ga; g.globalCompositeOperation = op; };
    S.txt = (s, x, y, px, col, f = {}) => { g.font = `${f.w || 400} ${px}px ${f.f || AG.font.ui}`; g.textAlign = f.a || 'left'; g.textBaseline = f.b || 'alphabetic'; if ('letterSpacing' in g) g.letterSpacing = (f.ls || 0) * px + 'px'; if (f.stroke) { g.strokeStyle = f.stroke; g.lineWidth = f.sw || px * 0.08; g.lineJoin = 'round'; g.strokeText(s, x, y); } if (col) { g.fillStyle = col; g.fillText(s, x, y); } };
    S.off = (w, h) => { const c = AG.canvas(w, h); const k = c.getContext('2d'); return { c, g: k, w: c.width, h: c.height }; };
    /* pre-rendered star field */
    S.starfield = (n, seed = 1, col = '#fff') => { const f = S.off(W, H), r = AG.rng(seed); for (let i = 0; i < n; i++) { const m = Math.pow(r(), 6); f.g.globalAlpha = 0.25 + m * 0.75; f.g.fillStyle = r() < 0.8 ? col : r() < 0.5 ? '#ffd9b0' : '#b8d4ff'; f.g.beginPath(); f.g.arc(r() * W, r() * H, (0.5 + m * 1.6) * S.u * 1.2, 0, TAU); f.g.fill(); } return f.c; };
    /* filled noise silhouette: base y, amplitude, frequency */
    S.ridge = (base, amp, freq, off, fill, step = 6, oct = 4) => { g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + step; x += step) g.lineTo(x, base - amp * AG.fbm((x + off) * freq, base * 0.013, 0, oct)); g.lineTo(W, H); g.closePath(); g.fillStyle = fill; g.fill(); };
    S.wrapText = (s, x, y, maxW, lh, max = 99) => { const words = String(s).split(/\s+/); let line = '', n = 0; for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { if (n === max - 1) { g.fillText(line.replace(/.{0,2}$/, '…'), x, y); return n + 1; } g.fillText(line, x, y); line = w; y += lh; n++; } else line = t; } g.fillText(line, x, y); return n + 1; };
  };

  /* ---------- shared audio + live data (filled by host, or simulated) ---------- */
  const A = (AG.audio = { bands: new Float32Array(64), wave: new Float32Array(512), bass: 0, mid: 0, treble: 0, level: 0, beat: 0, live: false, stamp: -1e9 });
  AG.tickAudio = function (now) {
    if (now - A.stamp > 1500) {
      /* nothing playing: a believable simulated track */
      A.live = false;
      const t = now / 1000, bpm = 112 / 60, ph = (t * bpm) % 1, bar = Math.floor(t * bpm) % 4;
      const kick = Math.exp(-ph * 7), snare = bar % 2 ? Math.exp(-ph * 9) : 0, hat = Math.exp(-((t * bpm * 2) % 1) * 10), swell = 0.6 + 0.4 * Math.sin(t * 0.21);
      for (let i = 0; i < 64; i++) {
        const f = i / 64, v = kick * Math.exp(-f * 14) * 1.05 + snare * Math.exp(-Math.pow((f - 0.35) * 4, 2)) * 0.5 + hat * f * f * 0.45 + swell * (0.32 + 0.3 * AG.noise(i * 0.31, t * 1.7)) * (1 - f * 0.65);
        A.bands[i] += (AG.clamp(v) - A.bands[i]) * 0.35;
      }
      const n1 = [110, 146.8, 164.8, 130.8][Math.floor(t * bpm / 4) % 4];
      for (let i = 0; i < 512; i++) { const x = i / 512; A.wave[i] = (Math.sin(TAU * (x * n1 / 40 + t * 1.3)) * 0.5 + Math.sin(TAU * (x * n1 / 20 + t * 2.1)) * 0.28 + Math.sin(TAU * x * 17 + t * 9) * 0.12) * (0.4 + kick * 0.6) * swell; }
    } else A.live = true;
    let b = 0, m = 0, h = 0;
    for (let i = 0; i < 6; i++) b += A.bands[i]; for (let i = 8; i < 28; i++) m += A.bands[i]; for (let i = 32; i < 64; i++) h += A.bands[i];
    b /= 6; m /= 20; h /= 32;
    A.beat = Math.max(A.beat * 0.9, b > A.bass * 1.25 + 0.05 ? 1 : 0); A.bass += (b - A.bass) * 0.4; A.mid += (m - A.mid) * 0.4; A.treble += (h - A.treble) * 0.4; A.level = (A.bass + A.mid + A.treble) / 3;
  };
  AG.data = { live: false, host: 'afterglow', sys: null, steam: null, claude: null, ollama: null, news: null, weather: null, photos: [] };
})();
