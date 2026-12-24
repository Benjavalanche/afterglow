// Collects local facts for the dashboards. Every source is optional; nothing is stored and nothing is uploaded.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using System.Xml;
using Microsoft.Win32;

namespace Afterglow
{
    using Map = Dictionary<string, object>;

    class Collector
    {
        readonly Action<string> push; readonly Map last = new Map(); readonly List<Thread> threads = new List<Thread>(); readonly ManualResetEvent stop = new ManualResetEvent(false); volatile int version; string photos;
        internal Collector(Action<string> p) { push = p; ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12 | (SecurityProtocolType)12288; ServicePointManager.DefaultConnectionLimit = 8; }

        internal void Start(bool all)
        {
            Every("sys", 1000, s => Json.Bool(s, "sources.sys", true), Sys);
            Every("battery", 15000, s => true, s => SystemInformation.PowerStatus.PowerLineStatus == PowerLineStatus.Offline);
            Every("steam", 5000, s => Json.Bool(s, "sources.steam.on", true), Steam);
            Every("claude", 5000, s => Json.Bool(s, "sources.claude.on"), Claude);
            Every("ollama", 6000, s => Json.Bool(s, "sources.ollama.on"), Ollama);
            Every("weather", 900000, s => Json.Bool(s, "sources.weather.on"), Weather);
            Every("news", 900000, s => Json.Bool(s, "sources.news.on"), News);
            Thread t = new Thread(delegate() { try { Photos(); } catch (Exception e) { Log.Write("photos: " + e.Message); } }) { IsBackground = true, Priority = ThreadPriority.BelowNormal }; t.Start();
        }
        internal void Stop() { stop.Set(); }
        internal void Changed() { version++; }
        void Every(string name, int ms, Func<object, bool> on, Func<object, object> f)
        {
            Thread t = new Thread(delegate()
            {
                int seen = -1, wait = 0; long due = 0;
                while (!stop.WaitOne(wait))
                {
                    wait = Math.Min(ms, 1000); if (seen == version && Environment.TickCount - due < 0) continue;
                    seen = version; object s = Settings.Data, v = null; int retry = ms;
                    if (on(s)) { try { v = f(s); } catch (Exception e) { Log.Write(name + ": " + e.Message); v = name == "news" ? null : new Map { { "ok", false }, { "err", Friendly(e) } }; retry = Math.Max(ms, Math.Min(ms * 4, 60000)); if (name == "weather" || name == "news") { v = null; retry = 60000; } } }
                    due = Environment.TickCount + retry; lock (last) last[name] = v; push(Json.Write(new Map { { "type", "data" }, { "data", new Map { { name, v } } } }));
                }
            }) { IsBackground = true, Name = name, Priority = ThreadPriority.BelowNormal };
            threads.Add(t); t.Start();
        }
        internal string Snapshot() { lock (last) { if (photos != null) push(photos); return Json.Write(new Map { { "type", "data" }, { "data", new Map(last) } }); } }

        static string Friendly(Exception e) { WebException w = e as WebException; if (w != null) { HttpWebResponse r = w.Response as HttpWebResponse; if (r != null) return r.StatusCode == HttpStatusCode.Unauthorized || r.StatusCode == HttpStatusCode.Forbidden ? "That address needs a sign-in" : "The server answered " + (int)r.StatusCode; return w.Status == WebExceptionStatus.Timeout ? "No answer in time" : "Could not connect"; } return e.Message; }
        static string Get(string url, int ms = 8000, int cap = 8000000, string[] hosts = null)
        {
            Uri u; if (!Uri.TryCreate(url, UriKind.Absolute, out u) || (u.Scheme != "http" && u.Scheme != "https")) throw new Exception("That address does not look right");
            HttpWebRequest q = (HttpWebRequest)WebRequest.Create(u); q.Timeout = q.ReadWriteTimeout = ms; q.UserAgent = "Afterglow-screensaver/1.0"; q.AutomaticDecompression = DecompressionMethods.GZip; q.MaximumAutomaticRedirections = 5;
            using (WebResponse r = q.GetResponse()) { if (hosts != null && (r.ResponseUri.Scheme != "https" || !hosts.Contains(r.ResponseUri.Host))) throw new Exception("That source moved somewhere else"); using (Stream s = r.GetResponseStream()) using (MemoryStream m = new MemoryStream()) { byte[] b = new byte[16384]; int n; while ((n = s.Read(b, 0, b.Length)) > 0) { m.Write(b, 0, n); if (m.Length > cap) throw new Exception("Answer too large"); } return Encoding.UTF8.GetString(m.ToArray()).TrimStart('\uFEFF'); } }
        }
        /* ---------- public live data (web/engine/feeds.js) ----------
           Pages may only ask for these services, only over https, and only while the user has live data switched on.
           The request carries the address and the app name, nothing about the user. tools/check.mjs keeps this list equal to the one in feeds.js. */
        static readonly string[] WorldHosts = { "api.wheretheiss.at", "corquaid.github.io", "celestrak.org", "eyes.nasa.gov", "services.swpc.noaa.gov", "ssd-api.jpl.nasa.gov", "exoplanetarchive.ipac.caltech.edu", "ll.thespacedevs.com", "epic.gsfc.nasa.gov", "images-api.nasa.gov", "openaccess-api.clevelandart.org", "api.inaturalist.org", "earthquake.usgs.gov", "eonet.gsfc.nasa.gov", "volcanoes.usgs.gov", "api.open-meteo.com", "air-quality-api.open-meteo.com", "www.ndbc.noaa.gov", "api.tidesandcurrents.noaa.gov", "waterservices.usgs.gov", "opensky-network.org", "rata.digitraffic.fi", "meri.digitraffic.fi", "api.citybik.es", "api.carbonintensity.org.uk", "en.wikipedia.org" };
        internal static object World(string url)
        {
            try
            {
                if (!Json.Bool(Settings.Data, "sources.world.on")) throw new Exception("Live data is switched off");
                Uri u; if (!Uri.TryCreate(url, UriKind.Absolute, out u) || u.Scheme != "https" || !u.IsDefaultPort || u.UserInfo.Length > 0 || !WorldHosts.Contains(u.Host)) throw new Exception("Not one of the known sources");
                return new Map { { "ok", true }, { "text", Get(url, 30000, 24000000, WorldHosts) } };
            }
            catch (Exception e) { return new Map { { "ok", false }, { "err", Friendly(e) } }; }
        }
        static bool Private(object s) { return Json.Bool(s, "sources.privacy"); }
        static double Unix { get { return (DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalSeconds; } }

        /* ---------- this computer ---------- */
        [StructLayout(LayoutKind.Sequential)] struct MEM { internal uint len, load; internal ulong total, avail, tp, ap, tv, av, ax; }
        [DllImport("kernel32")] static extern bool GlobalMemoryStatusEx(ref MEM m);
        [DllImport("kernel32")] static extern ulong GetTickCount64();
        [DllImport("ntdll")] static extern int NtQuerySystemInformation(int c, [Out] long[] b, int n, out int r);
        [StructLayout(LayoutKind.Sequential)] struct UTIL { internal uint gpu, mem; }
        [StructLayout(LayoutKind.Sequential)] struct NMEM { internal ulong total, free, used; }
        [DllImport("nvml", EntryPoint = "nvmlInit_v2")] static extern int NvInit();
        [DllImport("nvml", EntryPoint = "nvmlDeviceGetHandleByIndex_v2")] static extern int NvDev(uint i, out IntPtr d);
        [DllImport("nvml", EntryPoint = "nvmlDeviceGetUtilizationRates")] static extern int NvUtil(IntPtr d, out UTIL u);
        [DllImport("nvml", EntryPoint = "nvmlDeviceGetTemperature")] static extern int NvTemp(IntPtr d, int s, out uint t);
        [DllImport("nvml", EntryPoint = "nvmlDeviceGetMemoryInfo")] static extern int NvMem(IntPtr d, out NMEM m);
        [DllImport("nvml", EntryPoint = "nvmlDeviceGetPowerUsage")] static extern int NvPower(IntPtr d, out uint mw);
        [DllImport("nvml", EntryPoint = "nvmlDeviceGetName", CharSet = CharSet.Ansi)] static extern int NvName(IntPtr d, StringBuilder n, uint l);
        long[] cpu0; long rx0, tx0; double net0; int nv; IntPtr nvd; string nvn; object[] disks; int diskAge;

        object Sys(object s)
        {
            int n = Environment.ProcessorCount, got; long[] b = new long[n * 6]; double[] cores = new double[n]; double sum = 0;
            if (NtQuerySystemInformation(8, b, b.Length * 8, out got) == 0) { if (cpu0 != null) for (int i = 0; i < n; i++) { double idle = b[i * 6] - cpu0[i * 6], all = b[i * 6 + 1] - cpu0[i * 6 + 1] + b[i * 6 + 2] - cpu0[i * 6 + 2]; cores[i] = Math.Round(all > 0 ? 100 * Math.Max(0, Math.Min(1, 1 - idle / all)) : 0, 1); sum += cores[i]; } cpu0 = b; }
            MEM m = new MEM(); m.len = (uint)Marshal.SizeOf(typeof(MEM)); GlobalMemoryStatusEx(ref m); const double G = 1073741824.0;
            long rx = 0, tx = 0; foreach (NetworkInterface i in NetworkInterface.GetAllNetworkInterfaces()) if (i.OperationalStatus == OperationalStatus.Up && i.NetworkInterfaceType != NetworkInterfaceType.Loopback && i.NetworkInterfaceType != NetworkInterfaceType.Tunnel && i.GetIPProperties().GatewayAddresses.Count > 0) { IPInterfaceStatistics t = i.GetIPStatistics(); rx += t.BytesReceived; tx += t.BytesSent; }
            double now = Unix, dt = Math.Max(0.2, now - net0); Map net = new Map { { "down", net0 > 0 && rx >= rx0 ? Math.Round((rx - rx0) / dt) : 0 }, { "up", net0 > 0 && tx >= tx0 ? Math.Round((tx - tx0) / dt) : 0 } }; rx0 = rx; tx0 = tx; net0 = now;
            if (disks == null || diskAge++ > 30) { diskAge = 0; List<object> l = new List<object>(); foreach (DriveInfo d in DriveInfo.GetDrives()) try { if (d.DriveType == DriveType.Fixed && d.IsReady) l.Add(new Map { { "name", d.Name.TrimEnd('\\') }, { "free", Math.Round(d.TotalFreeSpace / G) }, { "total", Math.Round(d.TotalSize / G) } }); } catch { } disks = l.ToArray(); }
            return new Map { { "host", Private(s) ? "This computer" : Environment.MachineName }, { "cpu", Math.Round(sum / n, 1) }, { "cores", cores }, { "memUsed", Math.Round((m.total - m.avail) / G, 1) }, { "memTotal", Math.Round(m.total / G, 1) }, { "gpu", Gpu() }, { "net", net }, { "disks", disks }, { "uptime", GetTickCount64() / 1000 } };
        }
        object Gpu()
        {
            if (nv < 0) return null;
            try
            {
                if (nv == 0) { if (NvInit() != 0 || NvDev(0, out nvd) != 0) { nv = -1; return null; } StringBuilder b = new StringBuilder(96); NvName(nvd, b, 96); nvn = b.ToString().Replace("NVIDIA ", ""); nv = 1; }
                UTIL u; NMEM m; uint t, p; NvUtil(nvd, out u); NvTemp(nvd, 0, out t); NvMem(nvd, out m); NvPower(nvd, out p);
                return new Map { { "name", nvn }, { "util", u.gpu }, { "temp", t }, { "memUsed", Math.Round(m.used / 1073741824.0, 1) }, { "memTotal", Math.Round(m.total / 1073741824.0, 1) }, { "power", p / 1000 } };
            }
            catch (Exception) { nv = -1; return null; } /* no NVIDIA driver: the GPU card hides itself */
        }

        /* ---------- Steam: registry and manifest files only ---------- */
        static readonly Regex kv = new Regex("\"([^\"]+)\"\\s+\"([^\"]*)\"", RegexOptions.Compiled);
        static object Steam(object s)
        {
            string root = Convert.ToString(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "SteamPath", "")); if (string.IsNullOrEmpty(root) || !Directory.Exists(root)) throw new Exception("Steam is not installed for this account");
            string run = Convert.ToString(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Valve\Steam", "RunningAppID", 0)); bool pv = Private(s); HashSet<string> libs = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { Path.GetFullPath(root) }; string lf = Path.Combine(root, "steamapps", "libraryfolders.vdf");
            if (File.Exists(lf)) foreach (Match m in kv.Matches(File.ReadAllText(lf))) if (m.Groups[1].Value == "path") libs.Add(Path.GetFullPath(m.Groups[2].Value.Replace("\\\\", "\\")));
            List<object> dl = new List<object>(); List<KeyValuePair<double, string>> rec = new List<KeyValuePair<double, string>>(); int n = 0; object running = null;
            foreach (string lib in libs)
            {
                string d = Path.Combine(lib, "steamapps"); if (!Directory.Exists(d)) continue;
                foreach (string f in Directory.GetFiles(d, "appmanifest_*.acf"))
                {
                    Dictionary<string, string> v = new Dictionary<string, string>(); try { foreach (Match m in kv.Matches(File.ReadAllText(f))) if (!v.ContainsKey(m.Groups[1].Value)) v[m.Groups[1].Value] = m.Groups[2].Value; } catch (IOException) { continue; }
                    Func<string, double> num = k => { string t; double r; return v.TryGetValue(k, out t) && double.TryParse(t, NumberStyles.Any, CultureInfo.InvariantCulture, out r) ? r : 0; }; string name; if (!v.TryGetValue("name", out name)) continue; string shown = pv ? "A game" : name;
                    int st = (int)num("StateFlags"); if ((st & 4) != 0 && name != "Steamworks Common Redistributables") n++; double todo = num("BytesToDownload"), done = num("BytesDownloaded"); if (todo > 0 && done < todo && (st & ~4) != 0) dl.Add(new Map { { "name", shown }, { "pct", Math.Round(100 * done / todo, 1) }, { "done", done }, { "total", todo } });
                    string id; if (run != "0" && v.TryGetValue("appid", out id) && id == run) running = new Map { { "name", shown } }; if (num("LastPlayed") > 0) rec.Add(new KeyValuePair<double, string>(num("LastPlayed"), shown));
                }
            }
            if (running == null && run.Length > 0 && run != "0") running = new Map { { "name", "A game" } };
            return new Map { { "ok", true }, { "running", running }, { "downloads", dl }, { "installed", n }, { "recent", rec.OrderByDescending(x => x.Key).Take(5).Select(x => (object)new Map { { "name", x.Value }, { "last", x.Key } }).ToArray() } };
        }

        /* ---------- Claude Code: numbers and timestamps from local logs; message text is skipped, never kept ---------- */
        class Tail { internal long pos; internal string model = ""; internal string rest = ""; }
        static readonly Dictionary<string, Tail> tails = new Dictionary<string, Tail>(); static readonly HashSet<string> seen = new HashSet<string>(); static double[] hours = new double[24]; static double outT, inT; static int msgs; static DateTime day; static string status = ""; static double statusAt; static readonly object cl = new object();
        static readonly Regex rTs = new Regex("\"timestamp\":\"([^\"]+)\"", RegexOptions.Compiled), rId = new Regex("\"id\":\"(msg_[^\"]+)\"", RegexOptions.Compiled), rOut = new Regex("\"output_tokens\":(\\d+)", RegexOptions.Compiled), rIn = new Regex("\"(?:input_tokens|cache_creation_input_tokens|cache_read_input_tokens)\":(\\d+)", RegexOptions.Compiled), rMod = new Regex("\"model\":\"([^\"]+)\"", RegexOptions.Compiled);
        static object Claude(object s)
        {
            lock (cl)
            {
                string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude", "projects"); if (!Directory.Exists(root)) throw new Exception("No Claude Code logs found for this account");
                if (day != DateTime.Today) { day = DateTime.Today; hours = new double[24]; outT = inT = msgs = 0; seen.Clear(); tails.Clear(); }
                bool names = Json.Bool(s, "sources.claude.showProjects") && !Private(s); List<Map> ss = new List<Map>(); int active = 0;
                foreach (FileInfo f in new DirectoryInfo(root).GetFiles("*.jsonl", SearchOption.AllDirectories).Where(x => x.LastWriteTime >= day).OrderByDescending(x => x.LastWriteTime))
                {
                    Tail t; if (!tails.TryGetValue(f.FullName, out t)) tails[f.FullName] = t = new Tail(); if (f.Length > t.pos) Read(f.FullName, t);
                    double ago = (DateTime.Now - f.LastWriteTime).TotalSeconds; if (ago < 180) active++; if (ss.Count < 24 && ago < 14400) ss.Add(new Map { { "name", names ? f.Directory.Name.Split('-').Last(p => p.Length > 0) : "Session " + (ss.Count + 1) }, { "ago", Math.Round(ago) }, { "model", t.model } });
                }
                if (Unix - statusAt > 600) { statusAt = Unix; try { status = Json.Str(Json.Parse(Get("https://status.claude.com/api/v2/status.json", 5000)), "status.description"); } catch { status = ""; } }
                return new Map { { "ok", true }, { "active", active }, { "sessions", ss }, { "out", outT }, { "input", inT }, { "msgs", msgs }, { "hourly", hours }, { "status", status } };
            }
        }
        static void Read(string file, Tail t)
        {
            try
            {
                using (FileStream fs = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) using (StreamReader r = new StreamReader(fs, Encoding.UTF8, false, 65536))
                {
                    fs.Seek(t.pos, SeekOrigin.Begin); string line; long end = fs.Length;
                    while ((line = r.ReadLine()) != null)
                    {
                        if (r.EndOfStream && !line.EndsWith("}")) { t.pos = Math.Max(0, end - Encoding.UTF8.GetByteCount(line)); return; }
                        int k = line.IndexOf("\"usage\":{", StringComparison.Ordinal); if (k < 0 || line.IndexOf("\"type\":\"assistant\"", StringComparison.Ordinal) < 0) continue;
                        Match id = rId.Match(line), mo = rMod.Match(line), ts = rTs.Match(line.Substring(Math.Max(0, line.LastIndexOf("\"timestamp\"", StringComparison.Ordinal)))); DateTime when; if (!ts.Success || !DateTime.TryParse(ts.Groups[1].Value, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out when)) continue; when = when.ToLocalTime(); if (mo.Success) t.model = mo.Groups[1].Value; if (when.Date != day) continue;
                        if (id.Success && !seen.Add(id.Groups[1].Value)) continue; string u = line.Substring(k, Math.Min(900, line.Length - k)); double o = 0; Match om = rOut.Match(u); if (om.Success) o = double.Parse(om.Groups[1].Value); int c = 0; foreach (Match im in rIn.Matches(u)) if (c++ < 3) inT += double.Parse(im.Groups[1].Value); outT += o; hours[when.Hour] += o; msgs++;
                    }
                    t.pos = end;
                }
            }
            catch (IOException) { }
        }

        /* ---------- Ollama, weather, news ---------- */
        static object Ollama(object s)
        {
            string u = Json.Str(s, "sources.ollama.url", "http://localhost:11434").TrimEnd('/'); object ps = Json.Parse(Get(u + "/api/ps", 4000)), tg = Json.Parse(Get(u + "/api/tags", 4000));
            return new Map { { "ok", true }, { "loaded", Json.Arr(ps, "models").Select(m => (object)new Map { { "name", Json.Str(m, "name") }, { "vram", Math.Round(Json.Num(m, "size_vram") / 1073741824.0, 1) } }).ToArray() }, { "installed", Json.Arr(tg, "models").Length } };
        }
        static string Sky(int c) { return c == 0 ? "Clear" : c == 1 ? "Mostly clear" : c == 2 ? "Partly cloudy" : c == 3 ? "Overcast" : c < 50 ? "Fog" : c < 58 ? "Drizzle" : c < 68 ? "Rain" : c < 78 ? "Snow" : c < 83 ? "Showers" : c < 87 ? "Snow showers" : "Thunderstorm"; }
        static object Weather(object s)
        {
            bool f = Json.Str(s, "sources.weather.unit", "F") == "F"; string lat = Json.Num(s, "sources.weather.lat", 51.4769).ToString("0.###", CultureInfo.InvariantCulture), lon = Json.Num(s, "sources.weather.lon", 0).ToString("0.###", CultureInfo.InvariantCulture);
            object w = Json.Parse(Get("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=6" + (f ? "&temperature_unit=fahrenheit&wind_speed_unit=mph" : ""))); int c = (int)Json.Num(w, "current.weather_code");
            object[] dc = Json.Arr(w, "daily.weather_code"), mx = Json.Arr(w, "daily.temperature_2m_max"), mn = Json.Arr(w, "daily.temperature_2m_min"), dt = Json.Arr(w, "daily.time");
            return new Map { { "ok", true }, { "place", Private(s) ? "Outside" : Json.Str(s, "sources.weather.place") }, { "temp", Json.Num(w, "current.temperature_2m") }, { "unit", f ? "F" : "C" }, { "code", c }, { "desc", Sky(c) }, { "hi", mx.Length > 0 ? mx[0] : 0 }, { "lo", mn.Length > 0 ? mn[0] : 0 }, { "wind", Json.Num(w, "current.wind_speed_10m") }, { "hum", Json.Num(w, "current.relative_humidity_2m") }, { "hourly", Json.Arr(w, "hourly.temperature_2m").Take(24).ToArray() }, { "daily", dt.Select((d, i) => (object)new Map { { "date", d }, { "code", dc[i] }, { "hi", mx[i] }, { "lo", mn[i] } }).ToArray() } };
        }
        internal static object Geo(string q)
        {
            try { object r = Json.At(Json.Parse(Get("https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + Uri.EscapeDataString(q))), "results.0"); return r == null ? null : new Map { { "lat", Json.Num(r, "latitude") }, { "lon", Json.Num(r, "longitude") }, { "name", Json.Str(r, "name") } }; } catch (Exception e) { Log.Write("geo: " + e.Message); return null; }
        }
        static object News(object s)
        {
            List<List<Map>> per = new List<List<Map>>(); Exception bad = null;
            foreach (object u in Json.Arr(s, "sources.news.feeds").Take(20)) try { per.Add(Feed(Get(Convert.ToString(u), 9000), new Uri(Convert.ToString(u)).Host)); } catch (Exception e) { bad = e; Log.Write("feed: " + e.Message); }
            if (per.Count == 0) throw bad ?? new Exception("No feeds"); List<object> l = new List<object>(); for (int i = 0; i < 12; i++) foreach (List<Map> f in per) if (i < f.Count) l.Add(f[i]); return l.Count > 0 ? l.ToArray() : null;
        }
        static List<Map> Feed(string xml, string host)
        {
            XmlDocument d = new XmlDocument { XmlResolver = null }; using (XmlReader r = XmlReader.Create(new StringReader(xml), new XmlReaderSettings { DtdProcessing = DtdProcessing.Ignore, XmlResolver = null })) d.Load(r);
            XmlNode tn = d.SelectSingleNode("/*[local-name()='rss']/*[local-name()='channel']/*[local-name()='title'] | /*[local-name()='feed']/*[local-name()='title'] | /*[local-name()='RDF']/*[local-name()='channel']/*[local-name()='title']"); string src = tn == null ? host : Clean(tn.InnerText); if (src.Length > 40) src = src.Substring(0, 38).TrimEnd() + "…"; List<Map> l = new List<Map>();
            foreach (XmlNode n in d.SelectNodes("//*[local-name()='item'] | //*[local-name()='entry']")) { XmlNode t = n.SelectSingleNode("*[local-name()='title']"), p = n.SelectSingleNode("*[local-name()='pubDate' or local-name()='published' or local-name()='updated' or local-name()='date']"); if (t == null) continue; DateTimeOffset w; double ts = Unix; if (p != null && DateTimeOffset.TryParse(p.InnerText.Replace("EST", "-0500").Replace("EDT", "-0400").Replace("PST", "-0800").Replace("PDT", "-0700"), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out w)) ts = (w.UtcDateTime - new DateTime(1970, 1, 1)).TotalSeconds; string title = Clean(t.InnerText); if (title.Length > 0) l.Add(new Map { { "title", title }, { "source", src }, { "ts", Math.Round(ts) } }); if (l.Count >= 12) break; }
            return l;
        }
        static string Clean(string t) { t = WebUtility.HtmlDecode(Regex.Replace(t, "<[^>]+>", "")); return Regex.Replace(t, "\\s+", " ").Trim(); }

        void Photos()
        {
            string d = Json.Str(Settings.Data, "sources.photos.folder"); if (d.Length == 0 || !Directory.Exists(d)) return; d = d.TrimEnd('\\'); List<string> l = new List<string>(); Queue<string> q = new Queue<string>(new[] { d }); string[] ok = { ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif" };
            while (q.Count > 0 && l.Count < 20000) { string c = q.Dequeue(); try { foreach (string f in Directory.GetFiles(c)) if (ok.Contains(Path.GetExtension(f).ToLowerInvariant())) l.Add(f); foreach (string e in Directory.GetDirectories(c)) q.Enqueue(e); } catch (UnauthorizedAccessException) { } catch (IOException) { } }
            Random r = new Random(); object[] u = l.OrderBy(x => r.Next()).Take(1500).Select(f => (object)("https://photos.example/" + string.Join("/", f.Substring(d.Length + 1).Split('\\').Select(Uri.EscapeDataString)))).ToArray(); if (u.Length > 0) { photos = Json.Write(new Map { { "type", "photos" }, { "data", u } }); push(photos); }
        }

        internal static object Test(string src, object s)
        {
            try
            {
                object r;
                switch (src)
                {
                    case "steam": r = Steam(s); return Ok(Json.Str(r, "installed") + " games found");
                    case "claude": r = Claude(s); return Ok(string.Format("{0} replies today, {1} session(s) active now", Json.Str(r, "msgs"), Json.Str(r, "active")));
                    case "ollama": r = Ollama(s); return Ok(Json.Str(r, "installed") + " models installed");
                    case "weather": r = Weather(s); return Ok(string.Format("{0}°{1}, {2}", Json.Str(r, "temp"), Json.Str(r, "unit"), Json.Str(r, "desc").ToLowerInvariant()));
                    case "news": r = News(s); return Ok(((object[])r).Length + " headlines");
                }
                return new Map { { "ok", false }, { "msg", "Unknown source" } };
            }
            catch (Exception e) { return new Map { { "ok", false }, { "msg", Friendly(e) } }; }
        }
        static object Ok(string m) { return new Map { { "ok", true }, { "msg", m } }; }
    }
}
