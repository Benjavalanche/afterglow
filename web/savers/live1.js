/* Live from the world, part 1: space. Every saver here draws real public data (engine/feeds.js) or a labelled snapshot of it. */
(function () {
  const AG = window.AG, { TAU, clamp, lerp, noise, fbm, hash, rgba, mix, smooth, times } = AG, FT = AG.font, D = Math.PI / 180;
  const add = (d) => { d.cat = 'live'; d.tags = ['live', 'real data', ...d.tags]; AG.add(d); };
  const vec = (lo, la) => { const c = Math.cos(la * D); return [c * Math.cos(lo * D), c * Math.sin(lo * D), Math.sin(la * D)]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const ago = (t) => { const s = (Date.now() - t) / 1000, a = Math.abs(s), k = a < 5400 ? Math.max(1, Math.round(a / 60)) + ' min' : a < 129600 ? Math.round(a / 3600) + ' h' : Math.round(a / 86400) + ' days'; return s < 0 ? 'in ' + k : k + ' ago'; };
  AG.ago = ago;
  /* a readable name for a spot on Earth */
  AG.placeName = (lo, la) => { const p = vec(lo, la); let b = null, m = 0.978; for (const c of AG.world.cities) { const k = dot(p, vec(c[2], c[1])); if (k > m) { m = k; b = c[0]; } } if (b) return 'near ' + b; if (AG.world.isLand(lo, la)) return 'over ' + (la < -60 ? 'Antarctica' : lo < -30 ? (la > 15 ? 'North America' : 'South America') : lo < 52 && la < 36 ? 'Africa' : la > 36 && lo < 45 ? 'Europe' : lo > 110 && la < -10 ? 'Australia' : 'Asia'); if (la > 66) return 'over the Arctic Ocean'; if (la < -55) return 'over the Southern Ocean'; const n = la > 0 ? 'North ' : 'South '; return 'over the ' + (lo > -70 && lo < 20 ? n + 'Atlantic' : lo >= 20 && lo < 115 && la < 28 ? 'Indian Ocean' : n + 'Pacific'); };

  /* ---- a dotted Earth with day, night, city lights and air ---- */
  const city = AG.world.cities.map((c) => [c[2], c[1]]), land = {};
  AG.earth = function (S, cx, cy, r, lon0, lat0, o = {}) {
    const { g, circ, glow, rad } = S, p = AG.ball(cx, cy, r, lon0, lat0), step = o.step || 2, L = land[step] || (land[step] = AG.landDots(step).map(([a, b], i) => [a, b, vec(a, b), hash(i)])), su = AG.world.sun(), sv = vec(su.lon, su.lat), sp = p(su.lon, su.lat), lit = o.land || '#8fd3a8', sea = o.sea || ['#1d5f8f', '#0a2b4d', '#03101f'];
    glow(cx, cy, r * 1.42, o.air || '#3f9be8', 0.55); circ(cx, cy, r, rad(cx + (sp[0] - cx) * 0.55, cy + (sp[1] - cy) * 0.55, r * 1.7, sp[2] > -0.2 ? sea : [sea[1], sea[2], sea[2]]));
    const B = [[], [], [], [], []]; for (const [lo, la, v, h] of L) { const q = p(lo, la); if (q[2] < 0.03) continue; const s = dot(v, sv), k = s > 0.35 ? 0 : s > 0.05 ? 1 : s > -0.12 ? 2 : h > 0.965 ? 4 : 3; B[k].push(q); }
    const cols = [lit, mix(lit, '#0d3a48', 0.35), mix(lit, '#0a2436', 0.68), mix(lit, '#061422', 0.86), '#ffd58a'], z = r * step * 0.0125; B.forEach((b, k) => { g.fillStyle = cols[k]; for (const q of b) { const d = z * (0.45 + 0.55 * q[2]) * (k === 4 ? 0.6 : 1); g.fillRect(q[0] - d / 2, q[1] - d / 2, d, d); } });
    for (const c of city) { const q = p(c[0], c[1]); if (q[2] > 0.05 && dot(vec(c[0], c[1]), sv) < -0.05) glow(q[0], q[1], r * 0.045, '#ffc56b', 0.75 * q[2]); }
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip(); const nx = cx - (sp[0] - cx) * 0.9, ny = cy - (sp[1] - cy) * 0.9; g.fillStyle = rad(nx, ny, r * 1.5, [[0, 'rgba(0,2,10,.62)'], [0.55, 'rgba(0,2,10,.4)'], [1, 'rgba(0,2,10,0)']]); g.fillRect(cx - r, cy - r, r * 2, r * 2); g.restore();
    g.strokeStyle = 'rgba(150,210,255,.35)'; g.lineWidth = r * 0.006; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); return p;
  };
  /* wrap text into a column, returns the next free y */
  const para = (S, s, x, y, w, px, col, f) => { S.txt('', 0, 0, px, col, f); S.g.fillStyle = col; return y + S.wrapText(s, x, y, w, px * 1.28) * px * 1.28; };
  AG.para = para;

  /* ================= where the station is ================= */
  add({
    id: 'iss-now', name: 'Right Now, Overhead', desc: 'The space station where it really is this minute, the path it is about to fly, and everyone who is off the planet today.', tags: ['iss', 'nasa', 'space', 'earth', 'globe'],
    opts: { zoom: [0.7, 1.5, 1.05, 'Earth size', 0.05], crew: { on: true, label: 'Names of people in space' }, speed2: { sel: ['Real time', '60 times faster'], label: 'Time' } },
    make(S) {
      const { g, W, H, u, o, txt, glow, circ, rad, line, wide } = S, st = S.starfield(900 * W / H), r = Math.min(H * 0.43, W * 0.3) * o.zoom, cx = wide ? W * 0.4 : W * 0.36, cy = H * 0.52; let off = 0;
      return { draw(t, dt) {
        S.bg('#03050c'); g.drawImage(st, 0, 0); const sats = AG.feed('sats'), iss = AG.feed('iss'), ppl = AG.feed('people'), el = sats.d.find((s) => /ISS \(ZARYA\)|^ISS/.test(s[0])); if (o.speed2 !== 'Real time') off += dt * 59000; const now = Date.now() + off;
        const at = (w) => (el ? AG.satAt(el, w) : [iss.d.lon, iss.d.lat, 0.066]), me = at(now), p = AG.earth(S, cx, cy, r, me[0] - 18, me[1] * 0.6 + 4), k = 7;
        for (let i = -46; i < 92; i++) { const a = at(now + i * 6e4), b = at(now + (i + 1) * 6e4), A = p(a[0], a[1], a[2] * 1.6), B = p(b[0], b[1], b[2] * 1.6), hid = (A[2] < 0 && Math.hypot(A[0] - cx, A[1] - cy) < r); if (hid) continue; line(A[0], A[1], B[0], B[1], i < 0 ? rgba('#7fd0ee', 0.5 * (1 + i / 46)) : rgba('#ffd9a0', 0.75 * (1 - i / 95)), (i < 0 ? 3 : 2) * u); if (i > 0 && i % 15 === 0) { circ(A[0], A[1], 4 * u, '#ffd9a0'); txt('+' + i + ' min', A[0] + 10 * u, A[1] - 8 * u, 15 * u, 'rgba(255,217,160,.8)'); } }
        const q = p(me[0], me[1], me[2] * 1.6), gr = p(me[0], me[1]); line(q[0], q[1], gr[0], gr[1], 'rgba(255,255,255,.35)', 1.5 * u); S.ring(gr[0], gr[1], (8 + 10 * ((t * 0.7) % 1)) * u, `rgba(255,255,255,${0.7 * (1 - (t * 0.7) % 1)})`, 2 * u); glow(q[0], q[1], 60 * u, '#ffe9c0', 0.7);
        g.save(); g.translate(q[0], q[1]); g.rotate(0.5 + 0.1 * Math.sin(t * 0.2)); g.fillStyle = '#cfd8e2'; g.fillRect(-k * 5 * u, -1.4 * u, k * 10 * u, 2.8 * u); for (const s of [-1, 1]) for (const j of [0, 1]) { g.fillStyle = '#d99a3a'; g.fillRect(s * (18 + j * 11) * u - 4 * u, -19 * u, 8 * u, 38 * u); g.strokeStyle = 'rgba(60,30,0,.5)'; g.lineWidth = u; g.strokeRect(s * (18 + j * 11) * u - 4 * u, -19 * u, 8 * u, 38 * u); } g.fillStyle = '#ffffff'; g.fillRect(-5 * u, -10 * u, 10 * u, 20 * u); g.restore();
        const x = cx + r * 1.24 + 40 * u, w = Math.min(W - x - 50 * u, 900 * u); let y = H * 0.27; const v = (me[2] * 6378), dark = dot(vec(me[0], me[1]), vec(AG.world.sun(new Date(now)).lon, AG.world.sun(new Date(now)).lat)) < -0.28;
        txt('The space station is', x, y, 24 * u, '#8fb4d8'); y = para(S, AG.placeName(me[0], me[1]), x, y + 62 * u, w, 54 * u, '#ffffff', { w: 600 }); txt(`${Math.round(v)} km up, 27,600 km/h, ${dark ? 'in the night' : 'in sunlight'}`, x, y - 8 * u, 22 * u, '#ffd9a0'); y += 58 * u;
        if (o.crew && ppl.d.length) { txt(`${ppl.d.length} people are in space`, x, y, 24 * u, '#8fb4d8'); y += 40 * u; const two = w > 640 * u ? 2 : 1, cw = w / two; ppl.d.slice(0, 14).forEach((c, i) => { const X = x + (i % two) * cw, Y = y + Math.floor(i / two) * 52 * u; if (Y > H - 60 * u) return; circ(X + 7 * u, Y - 7 * u, 6 * u, c.iss ? '#7fd0ee' : '#ff9d6b'); txt(c.name, X + 24 * u, Y, 21 * u, '#fff'); txt(`${c.craft}, ${Math.max(1, Math.round((Date.now() / 1000 - c.since) / 86400))} days`, X + 24 * u, Y + 20 * u, 15 * u, 'rgba(255,255,255,.6)'); }); }
        AG.credit(S, [iss, sats, ppl]);
      } };
    },
  });

  /* ================= satellites ================= */
  add({
    id: 'satellites-live', name: 'Everything Up There', desc: 'The brightest satellites and rocket stages, each on its own true orbit, with the navigation fleet far outside.', tags: ['satellite', 'space', 'orbit', 'globe'],
    opts: { rate: [1, 300, 90, 'Times faster than real', 1], tail: [0, 30, 12, 'Trail, minutes', 1], names: { on: true, label: 'Show names' }, pal: 'Pacific' },
    make(S) {
      const { g, W, H, u, o, P, txt, glow, circ, line, wide } = S, st = S.starfield(1100 * W / H), r = Math.min(H * 0.3, W * 0.15), cx = W * 0.5, cy = H * 0.5; let sim = Date.now(), pick = [], next = 0;
      return { draw(t, dt) {
        S.bg('#03050c'); g.drawImage(st, 0, 0); sim += dt * 1000 * o.rate; const a = AG.feed('sats'), b = AG.feed('navsats'), lon = -t * 1.2 * 3 % 360, lat = 18 + 10 * Math.sin(t * 0.05), all = [...a.d.map((s) => [s, 0]), ...b.d.map((s) => [s, 1])], tl = 5, back = [], front = []; let near = 0;
        for (const [s, k] of all) { const pts = []; for (let i = 0; i <= tl; i++) { const w = sim - (i / tl) * o.tail * 6e4 * (k ? 4 : 1); pts.push(AG.satAt(s, w)); } (pts.p = pts).k = k; pts.s = s; const up = pts[0][2]; if (up < 0.35) near++; const z = AG.ball(cx, cy, r, lon, lat)(pts[0][0], pts[0][1], up); pts.q = z; (z[2] > 0 ? front : back).push(pts); }
        const B = AG.ball(cx, cy, r, lon, lat), draw = (l) => { for (const pts of l) { const c = pts.k ? P.i(3) : pts.s[4] > 80 ? P.i(4) : P.i(2); let q = pts.q; const hid = q[2] < 0 && Math.hypot(q[0] - cx, q[1] - cy) < r; if (hid) continue; let pr = q; for (let i = 1; i < pts.length; i++) { const n = B(pts[i][0], pts[i][1], pts[i][2]); line(pr[0], pr[1], n[0], n[1], rgba(c, 0.5 * (1 - i / pts.length) * (q[2] > 0 ? 1 : 0.4)), (pts.k ? 2.2 : 1.6) * u); pr = n; } const z = (pts.k ? 4.5 : 3) * u * (q[2] > 0 ? 1 : 0.7); if (pts.k) glow(q[0], q[1], z * 4, c, 0.6); circ(q[0], q[1], z, q[2] > 0 ? '#ffffff' : rgba('#ffffff', 0.45)); } };
        draw(back); AG.earth(S, cx, cy, r, lon, lat, { step: 2 }); draw(front);
        if (o.names) { if (t > next) { next = t + 7; pick = S.R.sh(all).slice(0, wide ? 9 : 5).map((x) => x[0]); } for (const s of pick) { const f = front.find((q) => q.s === s); if (!f || f.q[2] < 0.15) continue; const x = f.q[0], y = f.q[1], sd = x < cx ? -1 : 1; line(x, y, x + sd * 34 * u, y - 26 * u, 'rgba(255,255,255,.45)', 1.2 * u); txt(s[0].replace(/\s*\(.*/, '') || s[0], x + sd * 40 * u, y - 26 * u, 16 * u, 'rgba(255,255,255,.9)', { a: sd < 0 ? 'right' : 'left' }); txt(`${Math.round(f[0][2] * 6378).toLocaleString()} km up`, x + sd * 40 * u, y - 9 * u, 13 * u, 'rgba(255,255,255,.55)', { a: sd < 0 ? 'right' : 'left' }); } }
        const d = new Date(sim); txt(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), W - 40 * u, 74 * u, 44 * u, 'rgba(255,255,255,.9)', { a: 'right', w: 300 }); txt(`${d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}, ${o.rate} times real speed`, W - 40 * u, 102 * u, 16 * u, 'rgba(255,255,255,.6)', { a: 'right' }); txt(`${near} low satellites, ${b.d.length} navigation satellites`, W - 40 * u, 126 * u, 16 * u, 'rgba(255,255,255,.6)', { a: 'right' }); AG.credit(S, [a, b]);
      } };
    },
  });

  /* ================= deep space network ================= */
  const CRAFT = { VGR1: 'Voyager 1', VGR2: 'Voyager 2', JWST: 'Webb telescope', MRO: 'Mars Reconnaissance Orbiter', M20: 'Perseverance, on Mars', MSL: 'Curiosity, on Mars', MVN: 'MAVEN, at Mars', M01O: 'Mars Odyssey', JNO: 'Juno, at Jupiter', EURC: 'Europa Clipper', PSYC: 'Psyche', LUCY: 'Lucy', NHPC: 'New Horizons', SOHO: 'SOHO, by the Sun', ACE: 'ACE', DSCO: 'DSCOVR', CAPS: 'CAPSTONE, at the Moon', LRO: 'Lunar Reconnaissance Orbiter', TESS: 'TESS', CHDR: 'Chandra', BEPI: 'BepiColombo', JUIC: 'JUICE', HYB2: 'Hayabusa2', ORX: 'OSIRIS-APEX', SPP: 'Parker Solar Probe', STA: 'STEREO-A', KPLO: 'Danuri, at the Moon', EMM: 'Hope, at Mars', WIND: 'Wind', GTL: 'Geotail', MMS1: 'MMS 1', MMS2: 'MMS 2', MMS3: 'MMS 3', MMS4: 'MMS 4', CH3O: 'Chandrayaan orbiter', IMAP: 'IMAP', ESCB: 'ESCAPADE Blue', ESCG: 'ESCAPADE Gold' };
  add({
    id: 'deep-space-calls', name: 'Long Distance Calls', desc: 'Which giant dish is talking to which spacecraft right now, and how long the words take to arrive.', tags: ['nasa', 'voyager', 'antenna', 'space', 'radio'],
    opts: { idle: { on: true, label: 'Show resting dishes' }, pal: 'Desert' },
    make(S) {
      const { g, W, H, u, o, P, txt, glow, circ, rad, grad, R } = S, st = S.starfield(1000 * W / H), base = H * 0.8, hills = [0, 1, 2].map((i) => S.off(W, H)), wv = []; hills.forEach((f, i) => { const K = {}; AG.tools2d(K, f.g, W, H); K.ridge(H * (0.72 + i * 0.05), H * (0.12 - i * 0.03), 0.0016 / u * (1 + i * 0.6), i * 900, mix('#2b1c33', '#0b0710', i / 2.4)); });
      const dish = (x, y, s, el, az, on) => { const a = -clamp(el, 8, 90) * D, dir = az > 180 ? -1 : 1, ang = dir > 0 ? a : Math.PI - a; g.strokeStyle = on ? '#d9cfc6' : '#6b6270'; g.fillStyle = on ? '#d9cfc6' : '#6b6270'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(x - s * 0.34, y); g.lineTo(x, y - s * 0.62); g.lineTo(x + s * 0.34, y); g.moveTo(x - s * 0.2, y - s * 0.25); g.lineTo(x + s * 0.2, y - s * 0.25); g.stroke(); g.fillRect(x - s * 0.4, y - s * 0.04, s * 0.8, s * 0.08); g.save(); g.translate(x, y - s * 0.66); g.rotate(ang); g.beginPath(); g.moveTo(s * 0.24, -s * 0.6); g.quadraticCurveTo(-s * 0.2, 0, s * 0.24, s * 0.6); g.closePath(); g.fillStyle = g.createLinearGradient ? (() => { const q = g.createLinearGradient(0, -s * 0.6, 0, s * 0.6); q.addColorStop(0, on ? '#ffffff' : '#8d8492'); q.addColorStop(1, on ? '#9c8f98' : '#4c4452'); return q; })() : '#fff'; g.fill(); g.strokeStyle = on ? '#fff' : '#8d8492'; g.lineWidth = s * 0.018; g.beginPath(); g.moveTo(s * 0.22, -s * 0.42); g.lineTo(s * 0.62, 0); g.lineTo(s * 0.22, s * 0.42); g.stroke(); circ(s * 0.62, 0, s * 0.045); g.restore(); const c = Math.cos(ang), q = Math.sin(ang); return [x + c * s * 0.65, y - s * 0.66 + q * s * 0.65, c, q]; };
      return { draw(t, dt) {
        S.bg('#03050c'); g.drawImage(st, 0, 0); g.fillStyle = grad(['rgba(10,6,24,0)', 'rgba(120,50,60,.35)', 'rgba(240,140,80,.35)'], 0, H * 0.3, 0, H * 0.82); g.fillRect(0, 0, W, H); hills.forEach((f) => g.drawImage(f.c, 0, 0));
        const f = AG.feed('dsn'), l = f.d.filter((d) => o.idle || d.up || d.down), talk = l.filter((d) => d.craft && (d.up || d.down)).length, n = Math.max(1, l.length), cw = W / (n + 0.2); let site = '';
        l.forEach((d, i) => { const x = cw * (i + 0.6), s = Math.min(cw * 0.62, H * 0.2) * (/14|43|63/.test(d.dish) ? 1.15 : 0.92), on = d.up || d.down, tip = dish(x, base + (i % 2) * H * 0.025, s, d.el, d.az, on), c = P.i(i);
          if (d.site !== site) { site = d.site; txt(site, x - s * 0.4, H - 78 * u, 26 * u, '#ffffff', { w: 600 }); txt({ Goldstone: 'California', Madrid: 'Spain', Canberra: 'Australia' }[site] || '', x - s * 0.4, H - 54 * u, 16 * u, 'rgba(255,255,255,.6)'); }
          if (!on) return; const far = H * 1.1, ph = (t * 0.35 + i * 0.37) % 1; g.save(); g.globalCompositeOperation = 'lighter'; const bg = g.createLinearGradient(tip[0], tip[1], tip[0] + tip[2] * far, tip[1] + tip[3] * far); bg.addColorStop(0, rgba(c, 0.32)); bg.addColorStop(1, rgba(c, 0)); g.fillStyle = bg; const px = -tip[3], py = tip[2]; g.beginPath(); g.moveTo(tip[0] - px * 3 * u, tip[1] - py * 3 * u); g.lineTo(tip[0] + tip[2] * far - px * 34 * u, tip[1] + tip[3] * far - py * 34 * u); g.lineTo(tip[0] + tip[2] * far + px * 34 * u, tip[1] + tip[3] * far + py * 34 * u); g.lineTo(tip[0] + px * 3 * u, tip[1] + py * 3 * u); g.fill(); g.restore();
          for (let k = 0; k < 5; k++) { if (d.up) { const q = ((ph + k / 5) % 1) * far * 0.8; glow(tip[0] + tip[2] * q, tip[1] + tip[3] * q, 15 * u, '#fff1c8', 0.9 * (1 - q / far)); } if (d.down) { const q = (1 - ((ph * 0.8 + k / 5 + 0.1) % 1)) * far * 0.8; glow(tip[0] + tip[2] * q, tip[1] + tip[3] * q, 12 * u, c, 0.95 * (1 - q / far)); } }
          const ty = H * (0.13 + 0.105 * (i % 4)), name = CRAFT[d.craft] || d.craft || 'Test signal', far1 = d.rtlt > 1 ? d.rtlt / 2 : 0, fs = Math.min(23 * u, cw * 0.12 + 8 * u); txt(name, clamp(x, 130 * u, W - 130 * u), ty, fs, '#ffffff', { a: 'center', w: 600 }); txt(far1 ? (far1 < 90 ? far1.toFixed(1) + ' light seconds' : far1 < 5400 ? (far1 / 60).toFixed(0) + ' light minutes' : (far1 / 3600).toFixed(1) + ' light hours') + ' away' : d.up && d.down ? 'talking both ways' : d.up ? 'sending' : 'listening', clamp(x, 130 * u, W - 130 * u), ty + 21 * u, 15 * u, rgba('#ffe3c0', 0.85), { a: 'center' });
        });
        txt(`${talk} conversations across the solar system`, 26 * u, 46 * u, 24 * u, '#fff', { w: 600 }); AG.credit(S, f);
      } };
    },
  });

  /* ================= solar wind ================= */
  add({
    id: 'solar-wind-live', name: 'Weather From the Sun', desc: "The wind that left the Sun a few days ago, at today's real speed, parting around the Earth.", tags: ['nasa', 'noaa', 'aurora', 'sun', 'space'],
    opts: { grains: [300, 2600, 1300, 'Particles', 50], pal: 'Lava' },
    make(S) {
      const { g, W, H, u, o, P, R, txt, glow, circ, rad, bg, wide } = S, ex = W * (wide ? 0.68 : 0.7), ey = H * 0.5, er = H * 0.052, n = Math.round(o.grains * W / H / 1.8), X = times(n, () => ({ x: R() * W, y: R() * H, v: R.f(0.7, 1.3), c: R() })), st = S.starfield(500 * W / H); bg('#05030a');
      return { draw(t, dt) {
        S.fade(1 - Math.pow(0.02, dt), '#05030a'); const f = AG.feed('sunwind'), d = f.d, sp = d.speed / 420, m = er * (3.6 - clamp((d.speed - 300) / 500) * 1.1), kp = d.kp[d.kp.length - 1] || 2; g.globalAlpha = 0.05; g.drawImage(st, 0, 0); g.globalAlpha = 1;
        const sx = -H * 0.52; circ(sx, ey, H * 0.72, rad(sx, ey, H * 0.72, ['#fff6cf', '#ffd35a', '#ff8a1f', '#c9370c'])); glow(sx, ey, H * 1.25, '#ff7a1f', 0.10); const act = times(Math.round(n * clamp(0.35 + d.dens / 12, 0.35, 1)), (i) => X[i]);
        g.lineCap = 'round'; for (const p of act) { const ox = p.x, oy = p.y; let vx = 240 * u * sp * p.v, vy = 26 * u * noise(p.x * 0.002 / u, p.y * 0.003 / u, t * 0.1) * 6; const dx = p.x - ex, dy = p.y - ey, q = Math.hypot(dx, dy), nose = m * (dx < 0 ? 1 : 1 + dx / (m * 3.6)); if (q < nose * 1.55 && dx < m * 9) { const k = smooth(nose * 1.55, nose * 0.86, q), s = dy >= 0 ? 1 : -1; vy += s * k * 420 * u * sp * (dx < 0 ? 1 : 0.35); vx *= 1 - 0.75 * k * (dx < 0 ? 1 : 0.2); } p.x += vx * dt; p.y += vy * dt; if (p.x > W + 20 || p.y < -20 || p.y > H + 20) { p.x = R() * H * 0.2; p.y = R() * H; continue; } g.strokeStyle = P.at(0.02 + p.c * 0.34, 0.75); g.lineWidth = (1 + p.c * 1.3) * u; g.beginPath(); g.moveTo(ox, oy); g.lineTo(p.x, p.y); g.stroke(); }
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(80,190,255,.10)'; for (let i = 0; i < 7; i++) { const k = 0.35 + i * 0.12, a = m * k * 1.1; g.lineWidth = 2.2 * u; g.beginPath(); g.moveTo(ex, ey - er * 0.8); g.bezierCurveTo(ex - a * 0.95, ey - a * 1.5, ex - a * 0.95, ey + a * 1.5, ex, ey + er * 0.8); g.stroke(); g.beginPath(); g.moveTo(ex, ey - er * 0.8); g.bezierCurveTo(ex + a * 1.4, ey - a * 1.6, ex + a * (3 + i * 1.6), ey - a * 0.3, ex + a * (3 + i * 1.6), ey); g.bezierCurveTo(ex + a * (3 + i * 1.6), ey + a * 0.3, ex + a * 1.4, ey + a * 1.6, ex, ey + er * 0.8); g.stroke(); } g.restore();
        AG.earth(S, ex, ey, er, -t * 8, 12, { step: 6 }); const au = clamp(0.25 + kp / 9); for (const s of [-1, 1]) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(80,255,170,${(0.4 + 0.2 * Math.sin(t * 3)) * au})`; g.lineWidth = er * 0.09; g.beginPath(); g.ellipse(ex, ey + s * er * 0.86, er * 0.42, er * 0.11, 0, 0, TAU); g.stroke(); g.restore(); glow(ex, ey + s * er * 0.86, er * 0.8, '#4dffb0', 0.55 * au); }
        const bx = W - 56 * u - 24 * 15 * u, by = H - 96 * u; g.fillStyle = 'rgba(5,3,10,.66)'; g.fillRect(bx - 24 * u, by - 124 * u, 24 * 15 * u + 60 * u, 180 * u); d.kp.slice(-24).forEach((k, i) => { const h = (k / 9) * 92 * u + 3 * u; g.fillStyle = k >= 5 ? '#ff5e5b' : k >= 4 ? '#ffb84d' : '#5fd6a0'; g.fillRect(bx + i * 15 * u, by - h, 11 * u, h); }); txt('Geomagnetic activity, last 3 days', bx, by + 22 * u, 15 * u, 'rgba(255,255,255,.75)'); txt(kp >= 7 ? 'Strong storm. Aurora far from the poles.' : kp >= 5 ? 'Geomagnetic storm under way' : kp >= 4 ? 'Unsettled' : 'Quiet', bx, by + 42 * u, 15 * u, kp >= 5 ? '#ff9d8a' : 'rgba(255,255,255,.75)');
        const tx = H * 0.27; g.fillStyle = 'rgba(5,3,10,.55)'; g.fillRect(tx - 20 * u, 36 * u, 560 * u, 152 * u); txt(`${Math.round(d.speed)} km/s`, tx, 108 * u, 66 * u, '#fff', { w: 300 }); txt(`${d.dens.toFixed(1)} particles in every cubic centimetre`, tx, 142 * u, 18 * u, '#ffd9a0'); txt(`About ${(149.6e6 / d.speed / 86400).toFixed(1)} days from the Sun to here`, tx, 168 * u, 18 * u, '#ffd9a0'); AG.credit(S, f);
      } };
    },
  });

  /* ================= aurora ================= */
  add({
    id: 'aurora-tonight', name: 'Aurora Tonight', desc: 'Both polar rings of light as forecast for the next hour, drawn as curtains standing on the globe.', tags: ['aurora', 'noaa', 'space', 'globe', 'northern lights'],
    opts: { tall: [0.04, 0.4, 0.17, 'Curtain height', 0.01], pal: 'Aurora' },
    make(S) {
      const { g, W, H, u, o, P, txt, glow, wide } = S, st = S.starfield(1000 * W / H); const sk = S.off(1, 64), sq = sk.g.createLinearGradient(0, 0, 0, 64), strip = sk.c; sq.addColorStop(0, rgba(P.i(0), 0.75)); sq.addColorStop(0.4, rgba(P.i(1), 0.4)); sq.addColorStop(0.75, rgba(P.i(3), 0.2)); sq.addColorStop(1, rgba(P.i(3), 0)); sk.g.fillStyle = sq; sk.g.fillRect(0, 0, 1, 64);
      const pole = (cx, cy, r, s, t, c) => { const lon = -t * 2.4 * s, p = AG.earth(S, cx, cy, r, lon, 58 * s, { land: '#5d8c86', sea: ['#123049', '#081a2c', '#020812'] }); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt'; for (const [lo, la, v] of c) { if (la * s < 0) continue; const h = (0.35 + v / 70) * o.tall * (0.7 + 0.6 * noise(lo * 0.09, la * 0.3, t * 0.5)), a = p(lo, la); if (a[2] < -0.05) continue; const b = p(lo, la, h), q = clamp(v / 60) * (0.55 + 0.45 * noise(lo * 0.2 + t * 0.6, la, 3)); if (q < 0.03) continue; const dx = b[0] - a[0], dy = b[1] - a[1]; g.globalAlpha = Math.min(1, q); g.setTransform(r * 0.034, 0, dx / 64, dy / 64, a[0] - r * 0.017, a[1]); g.drawImage(strip, 0, 0, 1, 64); } g.restore(); return p; };
      return { draw(t) {
        S.bg('#03050c'); g.drawImage(st, 0, 0); const f = AG.feed('aurora'), k = AG.feed('sunwind'), c = f.d.c, kp = k.d.kp[k.d.kp.length - 1]; const max = (s) => c.reduce((m, x) => (x[1] * s > 0 && x[2] > m[2] ? x : m), [0, 60 * s, 0]), low = (s) => c.reduce((m, x) => (x[1] * s > 0 && x[2] > 12 && Math.abs(x[1]) < m ? Math.abs(x[1]) : m), 90), r = H * (wide ? 0.4 : 0.34);
        const spots = wide ? [[W * 0.27, H * 0.56, r, 1], [W * 0.73, H * 0.56, r, -1]] : [[W * 0.5, H * 0.6, H * 0.46, Math.floor(t / 40) % 2 ? -1 : 1]]; for (const [x, y, q, s] of spots) { pole(x, y, q, s, t, c); const m = max(s); txt(s > 0 ? 'North' : 'South', x, H * (wide ? 0.07 : 0.06) + 8 * u, 30 * u, '#fff', { a: 'center', w: 600 }); txt(`up to ${m[2]}% chance, seen as far from the pole as ${low(s)}°${s > 0 ? 'N' : 'S'}`, x, H * (wide ? 0.07 : 0.06) + 36 * u, 18 * u, 'rgba(214,255,240,.8)', { a: 'center' }); }
        if (wide) { txt('Kp ' + kp.toFixed(1), W / 2, H * 0.5, 54 * u, '#fff', { a: 'center', w: 300 }); txt(kp >= 5 ? 'storm level' : kp >= 4 ? 'unsettled' : 'quiet', W / 2, H * 0.5 + 34 * u, 20 * u, 'rgba(214,255,240,.8)', { a: 'center' }); } AG.credit(S, [f, k]);
      } };
    },
  });

  /* ================= the Sun ================= */
  add({
    id: 'sun-today', name: 'The Sun, Minutes Ago', desc: "The Sun as it looks right now to a NASA observatory, in five colours of light your eyes can't see.", tags: ['nasa', 'sdo', 'sun', 'photos', 'space'],
    opts: { view: { sel: ['Fit the screen', 'One at a time'], label: 'Layout' }, zoom: [0.8, 1.6, 1, 'Size', 0.05] },
    make(S) {
      const { g, W, H, u, o, txt, wide } = S, col = ['#ffcf4a', '#ff5a2a', '#e8a060', '#c77dff', '#3fe0d0'], C = {};
      const disc = (d, i, x, y, r, t, a) => { const p = AG.pic(d.url); if (!p.ok) return; let k = C[d.url]; if (!k) { const s = 1024; k = C[d.url] = S.off(s, s); k.g.drawImage(p.img, 0, 0, s, s); k.g.globalCompositeOperation = 'destination-in'; const q = k.g.createRadialGradient(s / 2, s / 2, s * 0.39, s / 2, s / 2, s * 0.5); q.addColorStop(0, '#000'); q.addColorStop(0.55, 'rgba(0,0,0,.75)'); q.addColorStop(1, 'rgba(0,0,0,0)'); k.g.fillStyle = q; k.g.fillRect(0, 0, s, s); } S.glow(x, y, r * 2.1, col[i], 0.28 * a); g.save(); g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(Math.sin(t * 0.03 + i) * 0.03); const z = r / 0.39 * (1 + 0.012 * Math.sin(t * 0.3 + i * 2)); g.drawImage(k.c, -z / 2, -z / 2, z, z);
        for (let j = 0; j < 26; j++) { const an = hash(j + i * 31) * TAU, ph = (t * (0.05 + hash(j) * 0.05) + hash(j * 7)) % 1, q = r * (1 + ph * 0.55); g.fillStyle = rgba(col[i], 0.35 * (1 - ph) * smooth(0, 0.1, ph)); g.beginPath(); g.arc(Math.cos(an + ph * 0.2) * q, Math.sin(an + ph * 0.2) * q, r * 0.008 * (1 + ph), 0, TAU); g.fill(); } g.restore(); };
      return { draw(t) {
        S.bg('#020204'); const f = AG.feed('sunpics'), l = f.d, one = o.view !== 'Fit the screen' || !wide, main = Math.floor(t / 14) % l.length, x = smooth(12.2, 14, t % 14), y = H * 0.48; if (one) { const r = H * 0.33 * o.zoom; disc(l[main], main, W / 2, y, r, t, 1 - x); if (x > 0) disc(l[(main + 1) % l.length], (main + 1) % l.length, W / 2, y, r, t, x); txt(l[main].name, W / 2, H * 0.945, 24 * u, `rgba(255,255,255,${0.85 * (1 - x)})`, { a: 'center' }); }
        else l.forEach((d, i) => { const w = W / l.length, r = Math.min(w * 0.36, H * 0.33) * o.zoom; disc(d, i, w * (i + 0.5), y + Math.sin(i * 2.2 + t * 0.1) * H * 0.02, r, t, 1); txt(d.name, w * (i + 0.5), H * 0.9, 22 * u, 'rgba(255,255,255,.82)', { a: 'center' }); }); AG.credit(S, f);
      } };
    },
  });

  /* ================= whole Earth ================= */
  add({
    id: 'whole-earth', name: 'The Whole Earth', desc: 'Real pictures of our planet from a million miles away, turning through its latest day.', tags: ['nasa', 'epic', 'goes', 'earth', 'photos', 'satellite'],
    opts: { from: { sel: ['Deep space camera', 'Weather satellites'], label: 'Taken by' }, zoom: [0.7, 1.3, 1, 'Size', 0.05] },
    make(S) {
      const { g, W, H, u, o, txt, glow, wide } = S, st = S.starfield(1300 * W / H), cut = {}; const ball = (d, x, y, r, a, k) => { const p = AG.pic(d.url); if (!p.ok) return false; let c = cut[d.url]; if (!c) { const s = 1000; c = cut[d.url] = S.off(s, s); c.g.beginPath(); c.g.arc(s / 2, s / 2, s * 0.497, 0, TAU); c.g.clip(); const n = p.img.naturalWidth, z = n * k; c.g.drawImage(p.img, (n - z) / 2, (p.img.naturalHeight - z) / 2, z, z, 0, 0, s, s); const q = c.g.createRadialGradient(s / 2, s / 2, s * 0.42, s / 2, s / 2, s * 0.5); q.addColorStop(0, 'rgba(120,190,255,0)'); q.addColorStop(1, 'rgba(120,190,255,.35)'); c.g.fillStyle = q; c.g.fillRect(0, 0, s, s); } g.globalAlpha = a; g.drawImage(c.c, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; return true; };
      return { draw(t) {
        S.bg('#03050c'); g.drawImage(st, (Math.sin(t * 0.01) - 1) * 10 * u, 0, W + 20 * u, H); const goes = o.from !== 'Deep space camera', f = AG.feed(goes ? 'disks' : 'epic'), l = f.d, k = goes ? 0.965 : 0.78, n = l.length; if (!n) return; const y = H * 0.49, R0 = H * 0.36 * o.zoom;
        if (!wide || goes) { const spots = goes && wide ? [[W * 0.3, 0], [W * 0.7, 1]] : [[W / 2, -1]]; for (const [x, w] of spots) { glow(x, y, R0 * 1.5, '#4f9ff0', 0.5); const i = w < 0 ? Math.floor(t / 9) % n : w, q = smooth(5.5, 9, t % 9); ball(l[i], x, y, R0, 1, k); if (w < 0) ball(l[(i + 1) % n], x, y, R0, q, k); txt(goes ? l[i].name : AG.placeName(l[i].lon, l[i].lat).replace(/^(near|over) /, 'Facing ') + ', ' + new Date(l[i].t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }), x, H * 0.945, 22 * u, 'rgba(255,255,255,.8)', { a: 'center' }); } }
        else { const pos = t * 0.055, gap = H * 0.62; for (let j = -3; j <= 3; j++) { const i = Math.floor(pos) + j, off = i - pos, d = l[AG.mod(i, n)], z = Math.exp(-off * off * 0.22), r = R0 * (0.38 + 0.62 * z), x = W / 2 + Math.sign(off) * Math.pow(Math.abs(off), 0.86) * gap * 1.12; if (Math.abs(x - W / 2) > W * 0.62) continue; glow(x, y, r * 1.45, '#4f9ff0', 0.5 * z); ball(d, x, y, r, 0.35 + 0.65 * z, k); if (z > 0.3) { txt(AG.placeName(d.lon, d.lat).replace(/^(near|over) /, ''), x, y + r + 40 * u, 22 * u, `rgba(255,255,255,${z * 0.9})`, { a: 'center' }); txt(new Date(d.t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }), x, y + r + 64 * u, 16 * u, `rgba(255,255,255,${z * 0.6})`, { a: 'center' }); } } }
        AG.credit(S, f);
      } };
    },
  });
})();
