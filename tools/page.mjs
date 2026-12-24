// Screenshots pages of the app in headless Edge/Chrome and prints console errors.
// node tools/page.mjs --out build/shots [--w 1280 --h 860] [--dark] "name=index.html#all" "name2=play.html?saver=pipes|2.5|js to run first"
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const args = {}, specs = []; const v = process.argv.slice(2); for (let i = 0; i < v.length; i++) { if (v[i].startsWith('--')) { args[v[i].slice(2)] = v[i + 1] && !v[i + 1].startsWith('--') && !['dark'].includes(v[i].slice(2)) ? v[++i] : true; } else specs.push(v[i]); }
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = resolve(args.out || join(root, 'build', 'shots')), W = +(args.w || 1280), H = +(args.h || 860);
const exe = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
const prof = mkdtempSync(join(tmpdir(), 'agp-')), port = 9850 + Math.floor(Math.random() * 100), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const br = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--ignore-gpu-blocklist', '--allow-file-access-from-files', '--hide-scrollbars', '--disable-features=msEdgeSidebarV2', 'about:blank'], { stdio: 'ignore' });
const dog = setTimeout(() => { console.error('gave up'); br.kill(); process.exit(2); }, 55000); let code = 0; mkdirSync(out, { recursive: true });
const api = async (p, m = 'GET') => (await fetch(`http://127.0.0.1:${port}${p}`, { method: m })).json(); for (let i = 0; ; i++) { try { await api('/json/version'); break; } catch (e) { if (i > 60) throw e; await sleep(150); } }
for (const sp of specs) {
  const eq = sp.indexOf('='), name = sp.slice(0, eq), [path, wait = '2', ...js] = sp.slice(eq + 1).split('|'), t = await api('/json/new?about:blank', 'PUT'), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let n = 0; const w = {}, log = []; ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { w[m.id](m); delete w[m.id]; } else if (m.method === 'Runtime.exceptionThrown') log.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') log.push(m.params.args.map((a) => a.value || a.description).join(' ')); };
  const send = (method, params = {}) => new Promise((r) => { w[++n] = r; ws.send(JSON.stringify({ id: n, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' }); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: args.dark ? 'dark' : 'light' }] });
  const [file, rest] = [path.replace(/[?#].*$/, ''), path.match(/[?#].*$/)?.[0] || '']; await send('Page.navigate', { url: pathToFileURL(join(root, 'web', file)).href + rest }); await sleep(1500);
  if (js.length) { const r = await send('Runtime.evaluate', { expression: js.join('|'), awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) log.push(r.result.exceptionDetails.exception?.description); else if (r.result?.result?.value !== undefined) console.log(name, '=>', JSON.stringify(r.result.result.value)); }
  await sleep(+wait * 1000); const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); writeFileSync(join(out, name + '.jpg'), Buffer.from(s.result.data, 'base64')); console.log(name, log.length ? 'ERRORS\n  ' + [...new Set(log)].join('\n  ') : 'ok'); if (log.length) code = 1; await send('Page.close'); ws.close();
}
clearTimeout(dog); br.kill(); await sleep(400); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* still locked */ } process.exit(code);
