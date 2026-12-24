/* Live overlay: small glass cards on top of any saver */
(function () {
  'use strict';
  const AG = window.AG, F = AG.fmt;
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  AG.esc = esc;
  const bar = (p, c = '') => `<i class="ow-bar ${c}"><b style="width:${AG.clamp(p, 0, 100).toFixed(1)}%"></b></i>`;
  const row = (a, b, p, c) => `<div class="ow-row"><span>${a}</span><em>${b}</em></div>${p === undefined ? '' : bar(p, c)}`;
  const heat = (v) => (v > 85 ? 'hot' : v > 60 ? 'warm' : '');

  const off = (n) => `<h4>${n}</h4><div class="ow-sub">Turn on live world data in Settings</div>`;

  const W = (AG.widgets = {
    clock: { name: 'Clock', html() { const d = new Date(); return `<div class="ow-time">${F.time(d)}</div><div class="ow-sub">${d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</div>`; } },
    weather: { name: 'Weather', key: 'weather', html(d) { if (!d.temp && d.temp !== 0) return ''; return `<div class="ow-big">${Math.round(d.temp)}°<small>${esc(d.desc)}</small></div><div class="ow-sub">${esc(d.place)} · high ${Math.round(d.hi)}° low ${Math.round(d.lo)}° · wind ${Math.round(d.wind)}</div>`; } },
    sys: { name: 'System', key: 'sys', html(d) { const g = d.gpu; return `<h4>${esc(d.host)}<small>up ${F.up(d.uptime)}</small></h4>` + row('CPU', Math.round(d.cpu) + '%', d.cpu, heat(d.cpu)) + row('Memory', d.memUsed.toFixed(1) + ' / ' + Math.round(d.memTotal) + ' GB', (100 * d.memUsed) / d.memTotal, heat((100 * d.memUsed) / d.memTotal)) + (g ? row('GPU', Math.round(g.util) + '% · ' + Math.round(g.temp) + '°C', g.util, heat(g.util)) : '') + `<div class="ow-row"><span>Network</span><em>↓ ${F.bytes(d.net.down)}/s ↑ ${F.bytes(d.net.up)}/s</em></div>`; } },
    disks: { name: 'Disks', key: 'sys', html(d) { return '<h4>Storage</h4>' + d.disks.slice(0, 6).map((k) => row(esc(k.name), Math.round(k.free) + ' GB free', 100 - (100 * k.free) / k.total, heat(100 - (100 * k.free) / k.total))).join(''); } },
    steam: { name: 'Steam', key: 'steam', html(d) { const r = d.running, dl = d.downloads || []; return `<h4>Steam<small>${d.installed} installed</small></h4>` + (r ? `<div class="ow-item"><strong>${esc(r.name)}</strong><span>Playing now</span></div>` : '') + dl.slice(0, 3).map((x) => `<div class="ow-item"><strong>${esc(x.name)}</strong><span>Downloading · ${x.pct.toFixed(0)}%</span>${bar(x.pct)}</div>`).join('') + (!r && !dl.length && d.recent && d.recent[0] ? `<div class="ow-sub">Last played ${esc(d.recent[0].name)}, ${F.ago(Date.now() / 1000 - d.recent[0].last)}</div>` : ''); } },
    claude: { name: 'Claude Code', key: 'claude', html(d) { const m = Math.max(1, ...d.hourly); return `<h4>Claude Code<small>${d.active ? d.active + ' working' : 'idle'}</small></h4><div class="ow-row"><span>Tokens out today</span><em>${F.k(d.out)}</em></div><div class="ow-spark">${d.hourly.map((v) => `<b style="height:${Math.max(4, (100 * v) / m)}%"></b>`).join('')}</div>${d.status ? `<div class="ow-sub">${esc(d.status)}</div>` : ''}`; } },
    ollama: { name: 'Ollama', key: 'ollama', html(d) { if (!d.ok) return ''; return `<h4>Ollama<small>${d.installed} models</small></h4>` + (d.loaded.length ? d.loaded.map((m) => `<div class="ow-row"><span>${esc(m.name)}</span><em>${m.vram.toFixed(1)} GB</em></div>`).join('') : '<div class="ow-sub">No model loaded</div>'); } },
    news: { name: 'Headlines', key: 'news', html(d) { const i = Math.floor(Date.now() / 12000) % d.length; return `<h4>News<small>${esc(d[i].source)}</small></h4><div class="ow-item"><strong>${esc(d[i].title)}</strong></div>`; } },
    launch: { name: 'Next launch', html() { const f = AG.feed('launches'); if (!f.live) return off('Next launch'); const a = f.d.find((x) => x.t > Date.now()); if (!a) return ''; const T = (a.t - Date.now()) / 1000, z = (n) => String(Math.floor(n)).padStart(2, '0'); return `<h4>Next launch</h4><div class="ow-big">${T > 86400 ? Math.floor(T / 86400) + 'd ' : ''}${z((T / 3600) % 24)}:${z((T / 60) % 60)}:${z(T % 60)}</div><div class="ow-item"><strong>${esc(a.name)}</strong><span>${esc(a.what)}</span></div>`; } },
    iss: { name: 'Space station', html() { const f = AG.feed('iss'); if (!f.live) return off('Space station'); const p = AG.feed('people'); return `<h4>Space station</h4><div class="ow-item"><strong>${esc(AG.placeName(f.d.lon, f.d.lat))}</strong><span>${f.d.alt} km up${p.live ? `, ${p.d.length} people in space` : ''}</span></div>`; } },
    quakes: { name: 'Earthquakes', html() { const f = AG.feed('quakes'); if (!f.live) return off('Earthquakes'); const l = f.d.filter((q) => q.m >= 4).sort((a, b) => b.t - a.t).slice(0, 3); return `<h4>Earthquakes<small>${f.d.length} today</small></h4>` + l.map((q) => `<div class="ow-item"><strong>${q.m.toFixed(1)}</strong><span>${esc(q.where)}, ${AG.ago(q.t)}</span></div>`).join(''); } },
    space: { name: 'Space weather', html() { const f = AG.feed('sunwind'); if (!f.live) return off('Space weather'); const k = f.d.kp, l = k[k.length - 1]; return `<h4>Space weather<small>Kp ${l.toFixed(1)}</small></h4>` + row('Solar wind', Math.round(f.d.speed) + ' km/s', f.d.speed / 9, l >= 5 ? 'hot' : l >= 4 ? 'warm' : '') + `<div class="ow-sub">${l >= 5 ? 'Geomagnetic storm under way' : l >= 4 ? 'Unsettled, aurora possible far north' : 'Quiet'}</div>`; } },
  });

  AG.Overlay = class {
    constructor(root, s) {
      this.s = s; this.el = document.createElement('div'); this.el.className = 'ow ow-' + s.overlay.place + (s.overlay.ticker ? ' tick' : ''); this.el.style.setProperty('--oa', s.overlay.opacity / 100); this.el.style.setProperty('--os', s.overlay.scale / 100);
      this.cards = s.overlay.widgets.filter((k) => W[k]).map((k) => { const c = document.createElement('section'); c.className = 'ow-card ow-' + k; this.el.appendChild(c); return [k, c]; });
      root.appendChild(this.el);
      if (s.overlay.ticker) { this.tk = document.createElement('div'); this.tk.className = 'ow-ticker'; root.appendChild(this.tk); this.ticker(); }
      this.tick(); this.iv = setInterval(() => this.tick(), 1000);
    }
    tick() { if (this.tk && AG.data.news !== this.nw) { clearTimeout(this.ti); this.ticker(); } for (const [k, c] of this.cards) { const w = W[k], d = w.key ? AG.get(w.key) : {}; let h = ''; try { h = d ? w.html(d) : ''; } catch (e) { h = ''; } if (h && w.key && d.demo) h += '<div class="ow-demo">demo data</div>'; if (c._h !== h) { c.innerHTML = h; c._h = h; c.style.display = h ? '' : 'none'; } } this.fit(); }
    /* shrink every card a little when the stack is taller (or wider) than the display */
    fit() { const on = this.cards.map((x) => x[1]).filter((c) => c.style.display !== 'none'); if (!on.length) return; const r = this.el.getBoundingClientRect(), b = on.map((c) => c.getBoundingClientRect()), wide = /bottom|top/.test(this.s.overlay.place), need = wide ? Math.max(...b.map((x) => x.right)) - Math.min(...b.map((x) => x.left)) : Math.max(...b.map((x) => x.bottom)) - Math.min(...b.map((x) => x.top)), room = (wide ? r.width : r.height) * 0.95, f = this.f || 1; let n = f; if (need > room) n = f * room / need; else if (f < 1 && need * 1.1 < room) n = Math.min(1, f * 1.06); if (Math.abs(n - f) > 0.004) { this.f = n; this.el.style.setProperty('--fit', n.toFixed(3)); } }
    ticker() { this.nw = AG.data.news; const n = AG.get('news') || [], demo = AG.isDemo('news'); this.tk.innerHTML = `<div style="animation-duration:${Math.max(40, n.length * 11)}s">${n.slice(0, 30).map((x) => `<span><b>${esc(x.source)}</b>${esc(x.title)}</span>`).join('')}${demo ? '<span>demo data</span>' : ''}</div>`; this.ti = setTimeout(() => this.ticker(), 300000); }
    end() { clearInterval(this.iv); clearTimeout(this.ti); this.el.remove(); if (this.tk) this.tk.remove(); }
  };
})();
