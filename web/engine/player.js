/* Player: slots (zones), playlists, transitions, adaptive quality, burn-in care, exit handling */
(function () {
  'use strict';
  const AG = window.AG;
  const QUALITY = { low: 0.5, medium: 0.7, high: 1, ultra: 1.25 };
  const learned = {}; // saver id -> scale that this machine can sustain

  /* ---- finish: a soft bloom around whatever is bright, a little vignette and fine grain against banding ----
     Works on any saver: the picture is shrunk to an eighth, squared twice so only highlights stay, blurred by shrinking it further,
     and laid back over the canvas with screen blending. Bright scenes get less of it. */
  const FINISH = { off: 0, soft: 0.5, strong: 0.85 };
  let grainUrl = null; const grain = () => { if (grainUrl) return grainUrl; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128), r = AG.rng(3); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return (grainUrl = c.toDataURL()); };
  class Finish {
    constructor(inst, k) {
      this.i = inst; this.k = k; this.f = 1; this.n = 0; const w = inst.cv.width, h = inst.cv.height, mk = (s) => { const c = document.createElement('canvas'); c.width = Math.max(4, Math.ceil(w / s)); c.height = Math.max(4, Math.ceil(h / s)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'medium'; return { c, g, w: c.width, h: c.height }; };
      const s = AG.clamp(h / 180, 3, 10); this.a = mk(s); this.b = mk(s * 2.2); this.d = mk(s * 4.8); this.e = mk(s * 10); this.out = mk(s); this.m = document.createElement('canvas'); this.m.width = 16; this.m.height = 9; this.mg = this.m.getContext('2d', { willReadFrequently: true });
      this.out.c.className = 'ag-canvas ag-bloom'; inst.el.appendChild(this.out.c); this.v = document.createElement('div'); this.v.className = 'ag-film'; this.v.style.setProperty('--grain', `url(${grain()})`); this.v.style.opacity = k > 0.6 ? 1 : 0.7; inst.el.appendChild(this.v);
    }
    draw() {
      const { a, b, d, e, out } = this, cv = this.i.cv, put = (t, src, op = 'copy', al = 1) => { t.g.globalCompositeOperation = op; t.g.globalAlpha = al; t.g.drawImage(src, 0, 0, t.w, t.h); };
      if (this.n++ % 90 === 0) { this.mg.drawImage(cv, 0, 0, 16, 9); const p = this.mg.getImageData(0, 0, 16, 9).data; let s = 0; for (let i = 0; i < p.length; i += 4) s += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; this.want = AG.smooth(0.52, 0.16, s / 36720); if (this.n === 1) this.f = this.want; } this.f += (this.want - this.f) * 0.04;
      if (this.f < 0.02) { if (this.on !== false) { this.on = false; out.c.style.display = 'none'; } return; } if (this.on !== true) { this.on = true; out.c.style.display = ''; }
      a.g.globalCompositeOperation = 'copy'; a.g.fillStyle = '#000'; a.g.fillRect(0, 0, a.w, a.h); put(a, cv, 'source-over'); put(a, a.c, 'multiply'); put(b, a.c); put(d, b.c); put(e, d.c); put(out, b.c, 'copy', 0.6); put(out, d.c, 'lighter', 0.75); put(out, e.c, 'lighter', 0.8); out.c.style.opacity = (this.f * this.k).toFixed(3);
    }
  }
  AG.finishOf = (def, env) => { const L = (AG.settings || AG.defaultSettings()).look, k = env.finish === undefined ? FINISH[L.finish] || 0 : env.finish; return k * (def.finish === undefined ? (def.cat === 'info' || def.cat === 'clock' ? 0.5 : 1) : def.finish); };

  /* one running saver on one canvas */
  AG.Instance = class {
    constructor(id, box, opts = {}) {
      this.id = id; this.def = AG.savers[id]; this.box = box; this.seed = opts.seed || (Math.random() * 1e9) | 0; this.o = Object.assign(AG.defaults(id), opts.o); this.scale = opts.scale || 1; this.env = opts.env || {};
      this.t = 0; this.el = document.createElement('div'); this.el.className = 'ag-canvas'; this.cv = document.createElement('canvas'); this.cv.className = 'ag-canvas'; this.el.appendChild(this.cv); this.dead = false; this.build();
    }
    build() {
      const r = this.box.getBoundingClientRect(), dpr = this.env.dpr || window.devicePixelRatio || 1, k = dpr * this.scale * (this.def.renderScale || 1);
      this.cv.width = Math.max(2, Math.round(r.width * k)); this.cv.height = Math.max(2, Math.round(r.height * k));
      this.S = AG.stage(this.def, this.cv, this.o, this.seed, this.env);
      /* transparent 2D layer above a WebGL saver, for crisp text */
      this.S.layer = () => { const c = document.createElement('canvas'); c.className = 'ag-canvas'; c.width = this.cv.width; c.height = this.cv.height; this.el.appendChild(c); const g = c.getContext('2d'), T = {}; AG.tools2d(T, g, c.width, c.height); T.g = g; T.clear = () => g.clearRect(0, 0, c.width, c.height); return T; };
      try { this.run = this.def.make(this.S) || {}; const k = AG.finishOf(this.def, this.env); if (k > 0) this.fin = new Finish(this, k); } catch (e) { console.error(`[${this.id}] ${e.stack || e}`); this.dead = true; }
    }
    /* false while the graphics driver is still building this saver in the background */
    ready() { return this.dead || !!this.env.capture || !this.run.ready || this.run.ready(); }
    frame(dt) { if (this.dead || !this.ready()) return; dt = Math.min(dt, 0.1) * (this.o.speed || 1); this.t += dt; try { this.run.draw(this.t, dt); if (this.fin) this.fin.draw(); } catch (e) { console.error(`[${this.id}] ${e.stack || e}`); this.dead = true; } }
    /* copies the finished picture, glow and text layers included, into another canvas; call it right after frame() */
    paint(g, x, y, w, h) {
      g.save(); g.imageSmoothingQuality = 'high'; for (const q of this.el.querySelectorAll('canvas')) { if (q.style.display === 'none') continue; const bl = q.classList.contains('ag-bloom'); g.globalCompositeOperation = bl ? 'screen' : 'source-over'; g.globalAlpha = bl ? +q.style.opacity || 0 : 1; g.drawImage(q, x, y, w, h); }
      if (this.fin) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x + w / 2, y + h / 2); g.scale(w * 0.75, h * 0.85); const v = g.createRadialGradient(0, 0, 0, 0, 0, 1); v.addColorStop(0.55, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.24)'); g.fillStyle = v; g.fillRect(-1, -1, 2, 2); } g.restore();
    }
    end() { try { if (this.run && this.run.end) this.run.end(); } catch (e) { /* already gone */ } this.el.remove(); this.dead = true; }
  };

  const TRANS = ['fade', 'wipe', 'iris', 'blinds', 'slide', 'diagonal', 'curtain', 'cut'];
  AG.transitions = TRANS;

  class Slot {
    constructor(player, box, index) { this.p = player; this.box = box; this.index = index; this.cur = null; this.old = null; this.hist = []; this.left = 0; }
    pool() { return this.p.pool(this.index); }
    pick() {
      const pl = this.p.s.playlist, pool = this.pool(); if (!pool.length) return 'starfield';
      if (pl.mode === 'order') return AG.following(pool, this.where());
      return AG.choose(this.p.s, pool, { not: new Set(this.p.slots.map((q) => q.cur && q.cur.id).filter(Boolean)) }); /* neighbours should not show the same thing */
    }
    where() { return this.p.cfg.display || ''; }
    options(id) { const s = this.p.s, saved = s.opts[id]; if (saved) return saved; return s.playlist.surprise && !this.p.fixed && !AG.isNight(s) /* the calm-night choice was measured with the standard look */ ? AG.surprise(id, AG.rng((Math.random() * 1e9) | 0)) : {}; }
    show(id, o, seed) {
      const kind = this.p.s.playlist.transition === 'random' ? TRANS[(Math.random() * (TRANS.length - 1)) | 0] : this.p.s.playlist.transition, first = !this.cur;
      if (this.wait) { this.cur.end(); this.cur = this.old; this.old = null; this.wait = null; } /* never got as far as being shown */
      if (this.old) { this.old.end(); this.old = null; }
      this.old = this.cur;
      const inst = new AG.Instance(id, this.box, { o: o || this.options(id), scale: this.p.scaleFor(id), seed, env: this.p.env });
      this.cur = inst; this.box.appendChild(inst.el); this.left = this.p.s.playlist.minutes * 60; this.slow = 0; this.warm = 0; this.hist.push([id, inst.o, inst.seed]); if (this.hist.length > 50) this.hist.shift();
      const dur = kind === 'cut' ? 1 : first ? 900 : 1600;
      const K = { fade: [{ opacity: 0 }, { opacity: 1 }], wipe: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], iris: [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], slide: [{ transform: 'translateX(100%)' }, { transform: 'none' }], diagonal: [{ clipPath: 'polygon(0 0,0 0,-40% 100%,0 100%)' }, { clipPath: 'polygon(0 0,140% 0,100% 100%,0 100%)' }], curtain: [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0% 0 0%)' }], blinds: [{ maskImage: 'linear-gradient(90deg,#000 0%,transparent 0%)', maskSize: '6.25% 100%', opacity: 0.2 }, { maskImage: 'linear-gradient(90deg,#000 100%,transparent 100%)', maskSize: '6.25% 100%', opacity: 1 }], cut: [{ opacity: 1 }, { opacity: 1 }] }[first ? 'fade' : kind] || [{ opacity: 0 }, { opacity: 1 }];
      const old = this.old, done = () => { if (old && this.old === old) { old.end(); this.old = null; } };
      const begin = () => { this.wait = null; inst.el.style.visibility = ''; if (this.p.env.capture) done(); else { const a = inst.el.animate(K, { duration: dur, easing: 'cubic-bezier(.4,0,.2,1)' }); a.onfinish = done; } this.p.onShow(this, inst); };
      if (inst.ready()) begin(); else { inst.el.style.visibility = 'hidden'; this.wait = begin; } /* the old one plays on meanwhile */
    }
    next() { const id = this.pick(); this.show(id); if (!this.p.cfg.preview && !this.p.fixed && this.pool().length > 1) AG.plays.note({ id, o: this.cur.o, seed: this.cur.seed, t: Date.now(), d: this.where() }); }
    prev() { if (this.hist.length < 2) return; this.hist.pop(); const [id, o, seed] = this.hist.pop(); this.show(id, o, seed); }
    frame(dt, raw) {
      if (!this.cur) return;
      if (this.cur.dead && !this.p.env.capture) { this.fails = (this.fails || 0) + 1; if (this.fails < 12) this.next(); return; }
      if (this.old && !this.old.dead) this.old.frame(dt);
      if (this.wait) { if (!this.cur.ready()) return; this.wait(); }
      this.cur.frame(dt);
      this.left -= raw;
      if (this.left <= 0 && this.p.s.playlist.mode !== 'single' && !this.p.fixed) { const q = this.pool(); if (q.length === 1 && q[0] === this.cur.id) this.left = this.p.s.playlist.minutes * 60; else this.next(); }
    }
    /* step resolution down if this machine cannot keep up, remember the answer */
    adapt(raw, target) {
      if (this.p.s.look.quality !== 'auto' || !this.cur || this.old || this.p.env.capture) return;
      this.warm += raw; if (this.warm < 2.5 || this.warm > 14) return;
      if (raw > Math.max(0.026, target * 1.6)) this.slow++; else this.slow = Math.max(0, this.slow - 0.5);
      if (this.slow > 45 && this.cur.scale > 0.45) { const c = this.cur, k = c.scale * 0.72; learned[c.id] = k; const n = new AG.Instance(c.id, this.box, { o: c.o, seed: c.seed, scale: k, env: this.p.env }); this.box.appendChild(n.el); c.end(); this.cur = n; this.warm = 0; this.slow = 0; }
    }
  }

  AG.Player = class {
    constructor(root, s, cfg = {}) {
      this.root = root; this.s = s; this.cfg = cfg; this.env = cfg.env || {}; this.fixed = cfg.fixed || null; this.slots = []; this.paused = false; this.acc = 0; this.born = performance.now();
      AG.settings = s; root.classList.add('ag-root');
      this.inner = document.createElement('div'); this.inner.className = 'ag-inner'; root.appendChild(this.inner);
      this.dim = document.createElement('div'); this.dim.className = 'ag-dim';
      this.layout(); this.look(); root.appendChild(this.dim);
      this.label = document.createElement('div'); this.label.className = 'ag-label'; root.appendChild(this.label);
      if (s.overlay.on && AG.Overlay && !cfg.preview) this.overlay = new AG.Overlay(root, s);
      let last = performance.now();
      const loop = (now) => { this.raf = requestAnimationFrame(loop); const raw = Math.min(0.25, (now - last) / 1000); last = now; this.tick(now, raw); };
      if (!this.env.manual) this.raf = requestAnimationFrame(loop);
      this.onresize = () => { clearTimeout(this.rt); this.rt = setTimeout(() => this.relayout(), 250); }; window.addEventListener('resize', this.onresize);
      this.slow = setInterval(() => this.look(), 20000);
    }
    /* which zones exist on this display */
    layout() {
      const r = this.root.getBoundingClientRect(), asp = r.width / Math.max(1, r.height); let z = this.s.zones;
      if (this.fixed || asp < 2.1 || this.cfg.preview) z = 'one';
      if (z === 'shuffle') z = ['one', 'one', 'two', 'three', 'center'][(Math.random() * 5) | 0];
      const cols = { one: [1], two: [1, 1], three: [1, 1, 1], center: [1, 2.2, 1] }[z] || [1];
      this.inner.style.gridTemplateColumns = cols.map((c) => c + 'fr').join(' ');
      this.inner.innerHTML = ''; this.slots.forEach((q) => { if (q.cur) q.cur.end(); if (q.old) q.old.end(); }); this.slots = cols.map((_, i) => { const b = document.createElement('div'); b.className = 'ag-slot'; this.inner.appendChild(b); return new Slot(this, b, i); });
      this.zone = z;
    }
    relayout() { const cur = this.slots.map((q) => q.cur && [q.cur.id, q.cur.o, q.cur.seed]); this.layout(); this.slots.forEach((q, i) => (cur[i] ? q.show(...cur[i]) : this.fixed ? q.show(this.fixed.id, this.fixed.o) : q.next())); }
    pool(slot = 0) {
      const p = this.s.playlist, per = this.cfg.display && this.s.displays.per[this.cfg.display];
      if (per && per.role === 'saver' && AG.savers[per.saver]) return [per.saver];
      if (p.mode === 'single' && AG.savers[p.single]) return [p.single];
      if (this.zone === 'center' && slot !== 1) { const side = AG.list.filter((d) => d.cat === 'info' || d.cat === 'clock').map((d) => d.id).filter((i) => AG.allowed(this.s, i)); if (side.length) return side; }
      return AG.poolOf(this.s);
    }
    start() { this.slots.forEach((q) => { if (this.fixed) q.show(this.fixed.id, this.fixed.o, this.fixed.seed); else q.next(); }); }
    scaleFor(id) { if (this.env.scale) return this.env.scale; const q = this.s.look.quality; return q === 'auto' ? learned[id] || 1 : QUALITY[q] || 1; }
    /* be a good neighbour: when a game or other work needs the machine, draw less */
    fps() {
      let f = this.s.look.fps || 60; const sv = this.s.server, d = AG.data, L = d.live ? d : {};
      if (d.battery) f = Math.min(f, sv.batteryFps);
      if (sv.gentle) { const busy = (L.steam && L.steam.running) || (L.sys && L.sys.cpu > sv.busyCpu); this.gentle = !!busy; if (busy) f = Math.min(f, sv.gentleFps); }
      return f;
    }
    tick(now, raw) {
      AG.tickAudio(now); if (this.paused) return;
      this.acc += raw; const step = 1 / this.fps(); if (this.acc < step * 0.92 && !this.env.manual) return;
      const dt = this.acc; this.acc = 0; for (const q of this.slots) { q.adapt(raw, step); q.frame(dt, dt); }
      if (this.onframe) this.onframe(dt);
    }
    look() {
      const L = this.s.look; let b = L.brightness / 100;
      if (L.dim.on && AG.between(L.dim.from, L.dim.to)) b *= L.dim.level / 100;
      this.dim.style.opacity = this.env.capture ? 0 : 1 - AG.clamp(b, 0.05, 1);
      if (L.pixelShift && !this.env.capture && !this.cfg.preview) { const k = (this.sh = (this.sh || 0) + 1) * 0.7; this.inner.style.transform = `translate(${(Math.sin(k) * 4).toFixed(1)}px,${(Math.cos(k * 1.3) * 4).toFixed(1)}px) scale(1.006)`; }
    }
    onShow(slot, inst) { if (this.cfg.onShow) this.cfg.onShow(slot, inst); if (this.s.look.showName && !this.env.capture && !this.cfg.preview) this.say(this.slots.map((q) => q.cur && q.cur.def.name).filter(Boolean).join('   ·   ')); }
    say(t, ms = 4000) { this.label.textContent = t; this.label.classList.add('on'); clearTimeout(this.lt); this.lt = setTimeout(() => this.label.classList.remove('on'), ms); }
    next() { this.slots.forEach((q) => q.next()); }
    prev() { this.slots.forEach((q) => q.prev()); }
    pause(on = !this.paused) { this.paused = on; this.say(on ? 'Paused' : 'Playing', 1500); }
    /* the one that favourite, never show and rate mean: the middle on a centre-and-wings layout, else the first */
    main() { const q = this.slots[this.zone === 'center' ? 1 : 0]; return q && q.cur; }
    /* everything on screen drawn into one canvas, at full sharpness */
    snapshot() {
      const b = this.root.getBoundingClientRect(), k = devicePixelRatio, out = AG.canvas(b.width * k, b.height * k), g = out.getContext('2d'); for (const q of this.slots) if (q.cur) { const r = q.box.getBoundingClientRect(); q.cur.frame(0); q.cur.paint(g, (r.left - b.left) * k, (r.top - b.top) * k, r.width * k, r.height * k); }
      return out;
    }
    /* Save a picture. A running screen saver has its window photographed, overlay and all; the sorter and a browser draw it themselves. Resolves to what to tell the user. */
    async picture() {
      const c = this.main(), name = c ? c.def.name : 'Afterglow', native = AG.host.native, told = (r) => (r && r.ok ? `Saved in ${r.where}` : (r && r.msg) || 'The picture could not be saved');
      if (native && !this.cfg.preview) { const l = this.label; l.style.transition = 'none'; l.classList.remove('on'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const r = await AG.host.ask('picture', { name }, 20000); l.style.transition = ''; return told(r); }
      const out = this.snapshot(); if (native) return told(await AG.host.ask('picture', { name, png: out.toDataURL('image/png') }, 30000));
      return new Promise((res) => out.toBlob((f) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = `${name}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); res('Saved to your downloads'); }));
    }
    toggleOverlay() { if (this.overlay) { this.overlay.end(); this.overlay = null; } else this.overlay = new AG.Overlay(this.root, this.s); }
    end() { cancelAnimationFrame(this.raf); clearInterval(this.slow); window.removeEventListener('resize', this.onresize); this.slots.forEach((q) => { if (q.cur) q.cur.end(); if (q.old) q.old.end(); }); if (this.overlay) this.overlay.end(); this.root.innerHTML = ''; }

    act(what) { if (what === 'next' || what === 'prev') { this.paused = false; this[what](); } else if (what === 'pause' || what === 'play') this.pause(what === 'pause'); else if (what === 'overlay') this.toggleOverlay(); }

    /* keyboard + mouse: hotkeys act, anything else leaves the screensaver */
    bindExit(exit) {
      const s = this.s; let mx = null, my = null, done = false; const t0 = performance.now(), leave = (why) => { if (done || performance.now() - t0 < s.exit.grace * 1000) return; done = true; exit(why); };
      const key = (e) => {
        const k = e.key.toLowerCase(), all = (what) => () => { this.act(what); AG.host.post('hot', { what }); };
        const hot = { arrowright: all('next'), n: all('next'), arrowleft: all('prev'), p: all('prev'), ' ': all(this.paused ? 'play' : 'pause'), d: all('overlay'), h: () => this.say('→ next    ← back    Space pause    F favourite    X never show    S save a picture    I what is this    D overlay    any other key wakes', 9000), s: () => { this.picture().then((m) => this.say(m, 3000)); },
          i: () => this.say(this.slots.map((q) => q.cur && `${q.cur.def.name}: ${q.cur.def.desc}`).join('   ·   '), 9000),
          x: () => { const c = this.main(); if (!c) return; if (!s.hidden.includes(c.id)) s.hidden.push(c.id); AG.saveSettings(s); this.slots.filter((q) => q.cur && q.cur.id === c.id).forEach((q) => q.next()); setTimeout(() => this.say(`${c.def.name} will not be shown again`, 3000), 60); },
          f: () => { const c = this.main(); if (!c) return; const i = s.favorites.indexOf(c.id); if (i < 0) s.favorites.push(c.id); else s.favorites.splice(i, 1); AG.saveSettings(s); this.say(i < 0 ? `★ ${c.def.name} is a favourite` : `${c.def.name} is no longer a favourite`, 2200); } };
        if (s.exit.hotkeys && Object.hasOwn(hot, k) && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); AG.host.post('handled'); hot[k](); return; }
        if (['shift', 'control', 'alt', 'meta', 'volumeup', 'volumedown', 'audiovolumeup', 'audiovolumedown', 'audiovolumemute', 'mediaplaypause', 'mediatracknext', 'mediatrackprevious'].includes(k)) { AG.host.post('handled'); return; }
        leave('key');
      };
      const move = (e) => { if (mx === null) { mx = e.screenX; my = e.screenY; return; } if (Math.hypot(e.screenX - mx, e.screenY - my) > s.exit.mouse) leave('mouse'); };
      window.addEventListener('keydown', key); window.addEventListener('mousemove', move); window.addEventListener('pointerdown', () => leave('click')); window.addEventListener('wheel', () => leave('wheel'));
    }
  };
})();
