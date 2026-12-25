// Measures the character of every saver: does it flash, how much does it move, how bright is it. Writes web/engine/traits.js.
// node tools/traits.mjs [--ids a,b] [--jobs 4] [--print]      a full run takes a few minutes; with --ids only those entries change
// Flashing follows WCAG 2.3.1: opposing changes of 10% relative luminance with the darker side below 80%, over a quarter of a tenth-of-a-turn field of view.
// It is stricter than the guideline: three flashes in a second already count, and so does one sudden flash of a quarter of the screen.
// Two kinds are told apart. A flash is an area that brightens or darkens together. Flicker is the same speed and contrast from busy movement, such as a pattern sliding past.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const args = {}, v = process.argv.slice(2); for (let i = 0; i < v.length; i++) if (v[i].startsWith('--')) args[v[i].slice(2)] = v[i + 1] && !v[i + 1].startsWith('--') ? v[++i] : true;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), file = join(root, 'web', 'engine', 'traits.js'), jobs = +(args.jobs || 4), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const MEASURE = `window.measure=async(id)=>{
 const W=640,H=360,gw=80,gh=45,N=gw*gh,FPS=30,WARM=60,LEN=300,def=AG.savers[id],lin=new Float32Array(256);for(let i=0;i<256;i++){const c=i/255;lin[i]=c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)}
 const small=document.createElement('canvas');small.width=gw;small.height=gh;const g=small.getContext('2d',{willReadFrequently:true}),out=[];
 /* halving three times gives a true average of every 8 x 8 pixels; one big step would pick single pixels and mistake fine texture for flicker */
 const steps=[[640,360],[320,180],[160,90]].map(([a,b])=>{const c=document.createElement('canvas');c.width=a;c.height=b;const k=c.getContext('2d');k.imageSmoothingQuality='low';return{c,k,a,b}});g.imageSmoothingQuality='low';
 const shrink=(i)=>{i.paint(steps[0].k,0,0,W,H);for(let q=1;q<3;q++)steps[q].k.drawImage(steps[q-1].c,0,0,steps[q].a,steps[q].b);g.drawImage(steps[2].c,0,0,gw,gh)};
 for(let run=0;run<3;run++){
  const o=run?AG.surprise(id,AG.rng(run*977+id.length*31)):{},b=document.createElement('div');b.style.cssText='position:absolute;left:0;top:0;width:'+W+'px;height:'+H+'px';document.body.append(b);
  const i=new AG.Instance(id,b,{o,seed:4242+run,env:{manual:true,dpr:1}});b.append(i.el);for(let k=0;k<1600&&!i.dead&&i.run.ready&&!i.run.ready();k++)await new Promise(r=>setTimeout(r,25));if(i.run.ready&&!i.run.ready())throw new Error('never got ready');
  let D0=null,move=0,light=0,n=0,f3=0,bolt=0,sync=0;const win=Array.from({length:70},()=>({d:0,h:[]})),ev4=[];const lo=new Float32Array(N).fill(9),hi=new Float32Array(N).fill(-9),dir=new Int8Array(N),hist=Array.from({length:N},()=>[]),L=new Float32Array(N);
  for(let f=0;f<WARM+LEN&&!i.dead;f++){
   AG.tickAudio(f*1000/FPS);i.frame(1/FPS);if(f<WARM){if(f%30==29)await new Promise(r=>setTimeout(r,0));continue}
   shrink(i);const p=g.getImageData(0,0,gw,gh).data,D=new Float32Array(N),E=new Int8Array(N);let s=0,m=0;
   for(let c=0;c<N;c++){const r=p[c*4],gr=p[c*4+1],bl=p[c*4+2];D[c]=(r*.3+gr*.59+bl*.11)/255;L[c]=.2126*lin[r]+.7152*lin[gr]+.0722*lin[bl];s+=D[c];if(D0)m+=Math.abs(D[c]-D0[c]);
    const x=L[c];if(dir[c]<=0){if(x<lo[c])lo[c]=x;if(x-lo[c]>=.1&&lo[c]<.8){hist[c].push(f);dir[c]=1;hi[c]=x;E[c]=1}}if(dir[c]>=0){if(x>hi[c])hi[c]=x;if(hi[c]-x>=.1&&x<.8){hist[c].push(f);dir[c]=-1;lo[c]=x;E[c]=-1}}
    while(hist[c].length&&hist[c][0]<=f-FPS)hist[c].shift();
   }
   light+=s/N;if(D0)move+=m/N*FPS;n++;
   ev4.push(E);if(ev4.length>4)ev4.shift();let wi=0;
   for(let y=0;y<=gh-15;y+=5)for(let x=0;x<=gw-26;x+=6){let k=0,net=0;for(let yy=y;yy<y+15;yy++)for(let xx=x;xx<x+26;xx++){const c=yy*gw+xx;if(hist[c].length>=6)k++;for(const e of ev4)net+=e[c]}f3=Math.max(f3,k/390);
    /* together: within an eighth of a second, a quarter of the area went the same way and was not cancelled out by parts going the other way */
    const w=win[wi++],sg=net>=97?1:net<=-97?-1:0;if(sg&&sg!==w.d){w.d=sg;w.h.push(f)}while(w.h.length&&w.h[0]<=f-FPS)w.h.shift();sync=Math.max(sync,w.h.length)}
   ring.push(Float32Array.from(L));if(ring.length>12)ring.shift();
   if(ring.length===12){let k=0;const a=ring[0],z=ring[11];for(let c=0;c<N;c++){let t=0;for(let q=1;q<11;q++)t=Math.max(t,ring[q][c]);if(t-a[c]>=.2&&t-z[c]>=.15&&Math.min(a[c],z[c])<.8)k++}bolt=Math.max(bolt,k/N)}
   D0=D;if(f%60==59)await new Promise(r=>setTimeout(r,0));
  }
  ring.length=0;const dead=i.dead;i.end();b.remove();out.push({f3,bolt,sync,move:move/Math.max(1,n-1),light:light/Math.max(1,n),dead});
 }
 return {id,runs:out}};const ring=[];0`;
async function browser(k) {
  const prof = mkdtempSync(join(tmpdir(), 'agt-')), port = 20000 + (process.pid % 2000) * 10 + k, br = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--ignore-gpu-blocklist', '--allow-file-access-from-files', '--window-size=700,420', 'about:blank'], { stdio: 'ignore' });
  let t; for (let i = 0; ; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(pathToFileURL(join(root, 'web', 'play.html')).href + '?test=1')}`, { method: 'PUT' })).json(); break; } catch (e) { if (i > 80) throw e; await sleep(150); } }
  const ws = new WebSocket(t.webSocketDebuggerUrl), w = {}, log = []; let n = 0; await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { w[m.id](m); delete w[m.id]; } else if (m.method === 'Runtime.exceptionThrown') log.push(m.params.exceptionDetails.exception?.description); };
  const send = (method, params = {}) => new Promise((r) => { w[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await sleep(1200); const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result?.result?.value; };
  for (let i = 0; !(await ev('!!(window.AG&&AG.list&&AG.list.length&&AG.Instance&&document.readyState==="complete")')); i++) { if (i > 100) throw new Error('the page never finished loading'); await sleep(150); }
  await ev(MEASURE); return { ev, log, async stop() { ws.close(); br.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* still locked */ } } };
}
const B = await Promise.all(Array.from({ length: jobs }, (_, k) => browser(k))); let ids = JSON.parse(await B[0].ev('JSON.stringify(AG.list.map(d=>d.id))')); const every = ids, said = new Set(JSON.parse(await B[0].ev('JSON.stringify(AG.list.filter(d=>d.flash).map(d=>d.id))'))); if (args.ids) ids = args.ids.split(',').filter((x) => every.includes(x));
const res = {}, q = ids.slice(), tried = {}, t0 = Date.now();
await Promise.all(B.map(async (b) => { while (q.length) { const id = q.shift(); try { res[id] = (await b.ev(`measure('${id}')`)).runs; } catch (e) { tried[id] = (tried[id] || 0) + 1; if (tried[id] < 2) q.push(id); else console.log('!', id, e.message.slice(0, 200)); } } })); await Promise.all(B.map((b) => b.stop()));
/* movement and light on a 0..100 scale: 100 is a picture that changes completely every second, or an all-white one */
const old = existsSync(file) ? Object.fromEntries([...readFileSync(file, 'utf8').matchAll(/^\s+'([\w-]+)': \[(\d+), (\d+), (\d+)\]/gm)].map((m) => [m[1], m.slice(2).map(Number)])) : {}, now = {};
for (const id of every) if (res[id]) { const r = res[id], f3 = Math.max(...r.map((x) => x.f3)), bolt = Math.max(...r.map((x) => x.bolt)); now[id] = [said.has(id) || bolt >= 0.25 || r.some((x) => x.f3 >= 0.25 && x.sync >= 6) ? 2 : f3 >= 0.25 ? 1 : 0, Math.min(100, Math.round(100 * Math.sqrt(Math.max(...r.map((x) => x.move)) / 1.5))), Math.round(100 * r[0].light)]; if (args.print) console.log(id.padEnd(24), now[id].join(' ').padEnd(12), r.map((x) => `${x.f3.toFixed(2)}/${x.bolt.toFixed(2)}/${x.sync}/${x.move.toFixed(2)}/${x.light.toFixed(2)}${x.dead ? ' DEAD' : ''}`).join('  ')); } else if (old[id]) now[id] = old[id];
writeFileSync(file, `/* Made by tools/traits.mjs, which measures every saver. [0 steady, 1 flickers from busy movement, 2 flashes; movement 0..100; light 0..100] */\nwindow.AG.traits = {\n${every.filter((id) => now[id]).map((id) => `  '${id}': [${now[id].join(', ')}],`).join('\n')}\n};\n`);
console.log(`${Object.keys(res).length} measured in ${Math.round((Date.now() - t0) / 1000)} s; ${Object.values(now).filter((x) => x[0] === 2).length} flash, ${Object.values(now).filter((x) => x[0] === 1).length} flicker`); process.exit(0);
