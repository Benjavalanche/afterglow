// Renders savers in headless Edge/Chrome, reports errors + frame cost, writes contact sheets.
// node tools/shoot.mjs [--ids a,b] [--cat art] [--file nature] [--w 1920 --h 1080] [--t 14] [--out dir] [--cols 2] [--thumbs] [--jobs 4]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const args = {}; process.argv.slice(2).forEach((a, i, v) => { if (a.startsWith('--')) args[a.slice(2)] = v[i + 1] && !v[i + 1].startsWith('--') ? v[i + 1] : true; });
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), W = +(args.w || 1920), H = +(args.h || 1080), T = +(args.t || 14), out = resolve(args.out || join(root, 'build', 'shots')), cols = +(args.cols || 2), jobs = +(args.jobs || 4);
const exe = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const prof = mkdtempSync(join(tmpdir(), 'ag-')), port = 9300 + Math.floor(Math.random() * 500);
const br = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--ignore-gpu-blocklist', '--allow-file-access-from-files', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const api = async (p, m = 'GET') => (await fetch(`http://127.0.0.1:${port}${p}`, { method: m })).json();
for (let i = 0; ; i++) { try { await api('/json/version'); break; } catch (e) { if (i > 60) throw e; await sleep(150); } }
const url = pathToFileURL(join(root, 'web', 'play.html')).href + '?test=1';
async function page() {
  const t = await api('/json/new?' + encodeURIComponent(url), 'PUT'), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let n = 0; const wait = {}, log = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait[m.id](m); delete wait[m.id]; } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') log.push(m.params.args.map((a) => a.value || a.description).join(' ')); else if (m.method === 'Runtime.exceptionThrown') log.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise((r) => { wait[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
  const ev = async (x, ms = 20000) => { const r = await Promise.race([send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }), sleep(ms).then(() => null)]); if (!r) { log.push('timed out after ' + ms / 1000 + 's'); return undefined; } if (r.result?.exceptionDetails) log.push(r.result.exceptionDetails.exception?.description || 'eval error'); return r.result?.result?.value; };
  for (let i = 0; i < 80; i++) { if (await ev('!!(window.AG&&document.readyState==="complete")')) break; await sleep(100); }
  return { ev, log };
}
const SHOT = `window.shot=async(id,W,H,T,o,tw,th)=>{const d=AG.savers[id],b=document.createElement('div');b.style.cssText='position:fixed;left:0;top:0;width:'+W+'px;height:'+H+'px';document.body.appendChild(b);AG.settings=AG.settings||AG.defaultSettings();
 const i=new AG.Instance(id,b,{o,seed:4242,env:{capture:true,manual:true,dpr:1}});b.appendChild(i.el);const n=Math.round(T*30);let ms=0,k=0;const s0=performance.now();i.frame(1/60);{const q=document.createElement('canvas');q.width=q.height=1;const z=q.getContext('2d');z.drawImage(i.cv,0,0,1,1);z.getImageData(0,0,1,1);}const init=performance.now()-s0,t0=performance.now();
 for(let f=0;f<n&&!i.dead;f++){const a=performance.now();AG.tickAudio(f*33.3);i.frame(1/30);ms+=performance.now()-a;k++;if(performance.now()-t0>5000)break;if(f%40==39)await new Promise(r=>setTimeout(r,0));}
 if(!i.dead)i.frame(1/30);const c=document.createElement('canvas');c.width=tw;c.height=th;const g=c.getContext('2d');g.imageSmoothingQuality='high';for(const q of i.el.querySelectorAll('canvas')){if(q.style.display==='none')continue;const bl=q.classList.contains('ag-bloom');g.globalCompositeOperation=bl?'screen':'source-over';g.globalAlpha=bl?+q.style.opacity||0:1;g.drawImage(q,0,0,tw,th);}g.globalAlpha=1;g.globalCompositeOperation='source-over';if(i.fin){g.save();g.translate(tw/2,th/2);g.scale(tw*.75,th*.85);const v=g.createRadialGradient(0,0,0,0,0,1);v.addColorStop(.55,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.24)');g.fillStyle=v;g.fillRect(-1,-1,2,2);g.restore();}const px=g.getImageData(0,0,tw,th).data;let s=0,s2=0,m=0;for(let q=0;q<px.length;q+=64){const v=px[q]+px[q+1]+px[q+2];s+=v;s2+=v*v;m++}const dev=Math.sqrt(s2/m-(s/m)**2);
 const wall=(performance.now()-t0)/k,dead=i.dead;i.end();b.remove();return {id,init,ms:ms/k,wall,dev,dead,img:c.toDataURL('image/webp',.86)}}`;
let code = 0;
const limit = +(args.limit || 90) * 1000, dog = setTimeout(() => { console.error('gave up after ' + limit / 1000 + 's'); br.kill(); process.exit(2); }, limit);
try {
  const pages = await Promise.all(Array.from({ length: jobs }, page)); for (const p of pages) await p.ev(SHOT);
  for (const l of new Set(pages[0].log)) { console.log('LOAD ERROR', l); code = 1; }
  let list = JSON.parse(await pages[0].ev('JSON.stringify(AG.list.map(d=>[d.id,d.cat]))'));
  console.log('registered savers:', list.length);
  if (args.ids) { const s = args.ids.split(','); list = list.filter((x) => s.some((k) => k === x[0])); } if (args.cat) list = list.filter((x) => args.cat.split(',').includes(x[1]));
  if (args.from) list = list.slice(+args.from, +(args.to || 1e9));
  const tw = +(args.tw || (args.thumbs ? 480 : 900)), th = Math.round((tw * H) / W), res = [], q = list.map((x, i) => [i, x[0]]);
  mkdirSync(out, { recursive: true });
  const opt = args.o ? args.o : '{}';
  await Promise.all(pages.map(async (p) => { while (q.length) { const [i, id] = q.shift(); p.log.length = 0; const r = await p.ev(`shot('${id}',${W},${H},${T},${opt},${tw},${th})`); res[i] = Object.assign(r || { id, dead: true }, { log: [...new Set(p.log)] }); } }));
  for (const r of res) { const flags = [r.dead && 'DEAD', r.dev < 6 && 'BLANK?', r.wall > 40 && 'SLOW', r.init > 2500 && 'SLOW START ' + Math.round(r.init) + 'ms'].filter(Boolean).join(' '); if (args.v || flags || r.log.length) console.log(`${r.id.padEnd(26)} js ${(+r.ms).toFixed(1)}ms wall ${(+r.wall).toFixed(1)}ms start ${(+r.init).toFixed(0)}ms dev ${(+r.dev).toFixed(0)} ${flags}`); r.log.slice(0, 3).forEach((l) => console.log('   ! ' + l.slice(0, 600))); if (r.log.length || r.dead) code = 1; }
  if (args.thumbs) { for (const r of res) if (r.img) writeFileSync(join(out, r.id + '.webp'), Buffer.from(r.img.split(',')[1], 'base64')); console.log('wrote', res.length, 'thumbnails'); }
  else {
    const per = cols * +(args.rows || 7);
    for (let s = 0; s * per < res.length; s++) {
      const part = res.slice(s * per, (s + 1) * per).filter((r) => r.img); await pages[0].ev(`window._p=${JSON.stringify(part.map((r) => [r.id, r.img]))};0`);
      const b = await pages[0].ev(`(async()=>{const c=document.createElement('canvas'),n=_p.length;c.width=${cols * tw + (cols - 1) * 6};c.height=Math.ceil(n/${cols})*${th + 24};const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.font='16px Segoe UI';for(let i=0;i<n;i++){const bin=atob(_p[i][1].split(',')[1]),u8=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)u8[k]=bin.charCodeAt(k);const im=await createImageBitmap(new Blob([u8],{type:'image/webp'}));const x=(i%${cols})*${tw + 6},y=Math.floor(i/${cols})*${th + 24};g.drawImage(im,x,y+22);g.fillStyle='#000';g.fillText(_p[i][0],x+4,y+17)}return c.toDataURL('image/jpeg',.88)})()`);
      const f = join(out, `${args.name || 'sheet'}-${s + 1}.jpg`); writeFileSync(f, Buffer.from(b.split(',')[1], 'base64')); console.log('sheet', f);
    }
  }
} catch (e) { console.error(e); code = 1; }
clearTimeout(dog); br.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* profile still locked */ }
process.exit(code);
