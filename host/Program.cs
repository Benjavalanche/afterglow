// Afterglow: a tiny Windows host. It opens one borderless window per display, shows the web engine in it
// with WebView2, feeds it local data, and leaves the moment you touch something.
//   Afterglow.scr /s            run        Afterglow.scr /s /saver pipes   run one screensaver
//   Afterglow.scr /p <hwnd>     little preview in the Windows dialog
//   Afterglow.scr /c  or none   settings
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;

[assembly: AssemblyTitle("Afterglow")]
[assembly: AssemblyProduct("Afterglow")]
[assembly: AssemblyDescription("Afterglow screensavers")]
[assembly: AssemblyVersion("1.2.0.0")]
[assembly: AssemblyFileVersion("1.2.0.0")]

namespace Afterglow
{
    static class Program
    {
        internal static string Dir = AppDomain.CurrentDomain.BaseDirectory;
        internal static string DataDir = Environment.GetEnvironmentVariable("AFTERGLOW_DATA") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Afterglow");
        /* pictures saved with S, and screensavers the user wrote: ordinary folders that updating or uninstalling never touches */
        internal static string Pictures { get { string t = Environment.GetEnvironmentVariable("AFTERGLOW_DATA"); return t != null ? Path.Combine(t, "pictures") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), "Afterglow"); } }
        internal static string Own { get { string t = Environment.GetEnvironmentVariable("AFTERGLOW_DATA"); return t != null ? Path.Combine(t, "savers") : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "Afterglow", "Savers"); } }
        internal static string CacheDir = Environment.GetEnvironmentVariable("AFTERGLOW_DATA") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Afterglow");

        [STAThread]
        static int Main(string[] args)
        {
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object s, ResolveEventArgs e)
            {
                string f = new AssemblyName(e.Name).Name + ".dll";
                foreach (string d in new[] { Dir, Path.Combine(Dir, "lib") }) if (File.Exists(Path.Combine(d, f))) return Assembly.LoadFrom(Path.Combine(d, f));
                return null;
            };
            if (File.Exists(Path.Combine(Dir, "lib", "WebView2Loader.dll"))) Native.SetDllDirectory(Path.Combine(Dir, "lib"));
            AppDomain.CurrentDomain.UnhandledException += delegate(object s, UnhandledExceptionEventArgs e) { Log.Write("crash: " + e.ExceptionObject); };
            Application.ThreadException += delegate(object s, ThreadExceptionEventArgs e) { Log.Write("error: " + e.Exception); };
            Application.EnableVisualStyles();
            return Run(args);
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        static int Run(string[] args)
        {
            string mode = "c", saver = null, only = null; IntPtr hwnd = IntPtr.Zero;
            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i].ToLowerInvariant().Replace('-', '/');
                if (a == "/s") mode = "s";
                else if (a.StartsWith("/c")) mode = "c";
                else if (a.StartsWith("/p") || a.StartsWith("/l")) { mode = "p"; string n = a.Length > 3 ? a.Substring(3) : (i + 1 < args.Length ? args[++i] : "0"); long v; long.TryParse(n, out v); hwnd = new IntPtr(v); }
                else if (a == "/saver" && i + 1 < args.Length) saver = args[++i];
                else if (a == "/display" && i + 1 < args.Length) only = args[++i];
            }
            if (mode == "p" && !Native.IsWindow(hwnd)) return 0;
            Settings.Load();
            try { Application.Run(new Host(mode, hwnd, saver, only)); }
            catch (Exception e) { Log.Write("fatal: " + e); return 1; }
            return 0;
        }
    }

    static class Log
    {
        static readonly object gate = new object();
        internal static void Write(string m)
        {
            try { lock (gate) { Directory.CreateDirectory(Program.CacheDir); string f = Path.Combine(Program.CacheDir, "log.txt"); if (File.Exists(f) && new FileInfo(f).Length > 400000) File.Delete(f); File.AppendAllText(f, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + m.Replace("\r\n", " ").Replace("\n", " ") + Environment.NewLine); } } catch { }
        }
    }

    static class Json
    {
        internal static object Parse(string s) { return Make().DeserializeObject(s); }
        internal static string Write(object o) { return Make().Serialize(o); }
        static JavaScriptSerializer Make() { return new JavaScriptSerializer { MaxJsonLength = 64 * 1024 * 1024, RecursionLimit = 64 }; }
        /* Json.At(obj, "sources.weather.place") */
        internal static object At(object o, string path)
        {
            foreach (string k in path.Split('.'))
            {
                Dictionary<string, object> d = o as Dictionary<string, object>; object v;
                if (d != null) { if (!d.TryGetValue(k, out v)) return null; o = v; continue; }
                object[] a = o as object[]; int i; if (a != null && int.TryParse(k, out i) && i < a.Length) { o = a[i]; continue; }
                return null;
            }
            return o;
        }
        internal static string Str(object o, string path, string def = "") { object v = At(o, path); return v == null ? def : Convert.ToString(v, System.Globalization.CultureInfo.InvariantCulture); }
        internal static double Num(object o, string path, double def = 0) { object v = At(o, path); if (v == null || v is bool) return def; try { return Convert.ToDouble(v, System.Globalization.CultureInfo.InvariantCulture); } catch { return def; } }
        internal static bool Bool(object o, string path, bool def = false) { object v = At(o, path); return v is bool ? (bool)v : def; }
        internal static object[] Arr(object o, string path) { return At(o, path) as object[] ?? new object[0]; }
    }

    static class Settings
    {
        internal static object Data = new Dictionary<string, object>();
        static string File1 { get { return Path.Combine(Program.DataDir, "settings.json"); } }
        static DateTime stamp;
        static DateTime Written { get { try { return File.GetLastWriteTimeUtc(File1); } catch { return stamp; } } }
        /* true when another Afterglow (the running screen saver, say) has saved since this one last read or wrote the file */
        internal static bool ChangedOutside() { return File.Exists(File1) && Written != stamp; }
        internal static bool Load() { stamp = Written; try { if (File.Exists(File1)) { Data = Json.Parse(File.ReadAllText(File1)) ?? Data; return true; } } catch (Exception e) { Log.Write("settings unreadable, keeping the ones in use: " + e.Message); } return false; }
        internal static void Save(object s) { Data = s; Store(File1, s); stamp = Written; }
        internal static void Store(string file, object s)
        {
            try { Directory.CreateDirectory(Program.DataDir); string t = file + ".tmp"; File.WriteAllText(t, Json.Write(s)); if (File.Exists(file)) File.Replace(t, file, null); else File.Move(t, file); } catch (Exception e) { Log.Write("could not save " + Path.GetFileName(file) + ": " + e.Message); }
        }
    }

    /* What has played, newest last. It stays on this computer; the shuffle uses it to avoid repeats and the window lists it. */
    static class Plays
    {
        const int Max = 400; static string File1 { get { return Path.Combine(Program.DataDir, "plays.json"); } }
        internal static List<object> List() { try { if (File.Exists(File1)) return new List<object>(Json.Parse(File.ReadAllText(File1)) as object[] ?? new object[0]); } catch (Exception e) { Log.Write("list of plays unreadable, starting a new one: " + e.Message); } return new List<object>(); }
        internal static void Add(object p) { List<object> l = List(); l.Add(p); if (l.Count > Max) l.RemoveRange(0, l.Count - Max); Settings.Store(File1, l); }
        internal static void Clear() { try { File.Delete(File1); } catch (Exception e) { Log.Write("could not clear the list of plays: " + e.Message); } }
    }

    /* Owns the windows, the message bridge and the wake-up logic. */
    class Host : ApplicationContext
    {
        const string Site = "https://afterglow.example/";
        internal readonly string Mode; readonly IntPtr parent; readonly string saver, only;
        readonly List<View> views = new List<View>(); readonly Dictionary<int, string> shown = new Dictionary<int, string>();
        CoreWebView2Environment env; Collector data; AudioTap audio; System.Windows.Forms.Timer watch; Point cursor; long born, handledAt = -9999, keyAt = -1; int ticks; bool closing;
        static long Now { get { return Stopwatch.GetTimestamp() * 1000 / Stopwatch.Frequency; } }

        internal Host(string mode, IntPtr parent, string saver, string only)
        {
            Mode = mode; this.parent = parent; this.saver = saver; this.only = only; born = Now; cursor = Cursor.Position;
            if (mode == "s") Fullscreen(); else if (mode == "p") Add(new View(this, View.Kind.Preview, parent, Rectangle.Empty), "play.html?preview=1"); else Add(new View(this, View.Kind.Settings, IntPtr.Zero, Rectangle.Empty), "index.html");
            watch = new System.Windows.Forms.Timer { Interval = 40 }; watch.Tick += delegate { Watch(); }; watch.Start();
            Start();
        }
        void Add(View v, string url) { v.Url = url; views.Add(v); v.FormClosed += delegate { views.Remove(v); if (views.Count == 0 || Mode != "s") Quit("window closed"); }; v.Show(); }

        void Fullscreen()
        {
            string how = Json.Str(Settings.Data, "displays.mode", "independent"), q = saver == null ? "" : "&saver=" + Uri.EscapeDataString(saver);
            Screen[] all = Screen.AllScreens; if (only != null) all = all.Where(s => s.DeviceName.EndsWith(only, StringComparison.OrdinalIgnoreCase)).DefaultIfEmpty(Screen.PrimaryScreen).ToArray();
            Cursor.Hide();
            if (Json.Bool(Settings.Data, "server.keepAwake")) Native.SetThreadExecutionState(0x80000001);
            if (how == "span" && all.Length > 1) { Add(new View(this, View.Kind.Full, IntPtr.Zero, SystemInformation.VirtualScreen), "play.html?display=all" + q); return; }
            foreach (Screen s in all.OrderByDescending(x => x.Primary))
            {
                bool dark = how == "primary" && !s.Primary || saver == null && how == "independent" && Json.Str(Settings.Data, "displays.per." + s.DeviceName.Replace(".", "") + ".role") == "black" || Role(s) == "black" && how == "independent" && saver == null;
                Add(new View(this, View.Kind.Full, IntPtr.Zero, s.Bounds), dark ? null : "play.html?display=" + Uri.EscapeDataString(s.DeviceName) + q + (how == "mirror" && saver == null ? "&mirror=" + (s.Primary ? "lead" : "follow") : ""));
            }
        }
        static string Role(Screen s) { Dictionary<string, object> per = Json.At(Settings.Data, "displays.per") as Dictionary<string, object>; object v; return per != null && per.TryGetValue(s.DeviceName, out v) ? Json.Str(v, "role") : ""; }

        async void Start()
        {
            try
            {
                /* One browser profile per mode. Two processes can only share a profile when their options, display scaling and
                   Windows desktop all match, and the settings window, the little preview and the locked screen saver differ. */
                CoreWebView2EnvironmentOptions o = new CoreWebView2EnvironmentOptions("--ignore-gpu-blocklist --disable-background-timer-throttling --disable-renderer-backgrounding --disable-features=msSmartScreenProtection,CalculateNativeWinOcclusion");
                View[] live = views.Where(v => v.Url != null).ToArray(); string profile = Mode == "c" ? "WebView2" : "WebView2-" + Mode; Exception failed = null;
                foreach (string name in new[] { profile, profile + "-spare" })
                {
                    try { env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.CacheDir, name), o); if (live.Length > 0) await live[0].Attach(env, Site); failed = null; break; }
                    catch (WebView2RuntimeNotFoundException) { throw; }
                    catch (Exception e) { failed = e; Log.Write("profile " + name + " is not usable: " + e.Message); }
                }
                if (failed != null) throw failed;
                foreach (View v in live.Skip(1)) await v.Attach(env, Site);
                if (Mode == "s" && live.Length > 1) live[0].Front(); /* keys belong to the main display, whichever window opened last */
                data = new Collector(Push); data.Start(Mode == "s" || Mode == "p");
                if (Mode != "c" && Json.Bool(Settings.Data, "sources.audio", true)) { audio = new AudioTap(delegate(string j) { Push(j); }); audio.Start(); }
            }
            catch (Exception e) { Log.Write("webview: " + e); foreach (View v in views.ToArray()) v.Fallback(e is WebView2RuntimeNotFoundException ? "Afterglow needs the Microsoft Edge WebView2 Runtime. It is a free download from Microsoft." : "Afterglow could not start its display engine."); }
        }

        /* any thread */
        void Push(string json) { if (closing) return; View v = views.FirstOrDefault(); if (v == null || !v.IsHandleCreated) return; try { v.BeginInvoke((Action)delegate { foreach (View w in views.ToArray()) w.Post(json); }); } catch (InvalidOperationException) { } }

        void Others(View from, string json) { foreach (View v in views) if (v != from) v.Post(json); }
        static string Note(string type, object d) { return Json.Write(new Dictionary<string, object> { { "type", type }, { "data", d } }); }

        /* Independent of the page: even if it hangs, moving the mouse or pressing a key always gets you out. */
        void Watch()
        {
            if (Mode == "p") { if (!Native.IsWindow(parent)) Quit("preview gone"); return; }
            if (Mode == "c" && ++ticks % 25 == 0 && Settings.ChangedOutside() && Settings.Load()) { Push(Note("settings", Settings.Data)); if (data != null) data.Changed(); }
            if (Mode != "s" || closing) return;
            long age = Now - born; Point p = Cursor.Position; double grace = Json.Num(Settings.Data, "exit.grace", 1.2) * 1000;
            bool key = false, click = false; for (int k = 1; k < 255; k++) { if ((Native.GetAsyncKeyState(k) & 0x8000) == 0) continue; if (k <= 6) click = true; else if (k < 0xA6 || k > 0xB7) if (k != 0x10 && k != 0x11 && k != 0x12 && (k < 0xA0 || k > 0xA5) && k != 0x5B && k != 0x5C) key = true; }
            if (age < grace) { cursor = p; return; }
            double dx = p.X - cursor.X, dy = p.Y - cursor.Y; if (Math.Sqrt(dx * dx + dy * dy) > Json.Num(Settings.Data, "exit.mouse", 12)) { Quit("mouse"); return; }
            if (click) { Quit("click"); return; }
            if (key && keyAt < 0) keyAt = Now;
            if (keyAt >= 0) { if (handledAt >= keyAt - 60) { if (!key) keyAt = -1; } else if (Now - keyAt > 450) Quit("key"); }
        }

        internal void Quit(string why)
        {
            if (closing) return; closing = true; if (Mode != "c") Log.Write((Mode == "s" ? "ran " : "preview ran ") + (Now - born) / 1000 + " s, left by " + why); if (Mode == "s") Cursor.Show();
            if (watch != null) watch.Stop(); if (audio != null) audio.Stop(); if (data != null) data.Stop();
            foreach (View v in views.ToArray()) v.Shut(); ExitThread();
        }

        internal async void Message(View from, string raw)
        {
            try
            {
                object m = Json.Parse(raw); string cmd = Json.Str(m, "cmd"); int id = (int)Json.Num(m, "id");
                Action<object> reply = delegate(object o) { if (id > 0) from.Post(Json.Write(new Dictionary<string, object> { { "reply", id }, { "data", o } })); };
                switch (cmd)
                {
                    case "ready": if (data != null) from.Post(data.Snapshot()); if (from.Url != null && from.Url.Contains("mirror=follow")) foreach (string s in shown.Values) from.Post(s); break;
                    case "now": { string j = Json.Write(new Dictionary<string, object> { { "type", "show" }, { "data", Json.At(m, "show") } }); shown[(int)Json.Num(m, "show.slot")] = j; foreach (View v in views) if (v != from && v.Url != null && v.Url.Contains("mirror=follow")) v.Post(j); break; }
                    case "handled": handledAt = Now; break;
                    case "fetch": { string fu = Json.Str(m, "url"); reply(await Task.Run(() => Collector.World(fu))); break; }
                    case "exit": if (Mode == "s") Quit("page"); break;
                    case "settings.get": reply(Settings.Data); break;
                    case "settings.set": { object s = Json.At(m, "settings"); if (s is Dictionary<string, object>) { Settings.Save(s); Others(from, Note("settings", s)); if (data != null) data.Changed(); } break; }
                    case "plays": reply(Plays.List()); break;
                    case "played": { object p = Json.At(m, "play"); if (Mode == "s" && p is Dictionary<string, object>) { Plays.Add(p); Others(from, Note("played", p)); } break; }
                    case "hot": if (Mode == "s") Others(from, Note("hot", Json.Str(m, "what"))); break;
                    case "picture": reply(await from.Picture(Json.Str(m, "name", "Afterglow"), Json.At(m, "png") as string)); break;
                    case "mine": reply(from.Own()); break;
                }
                if (Mode != "c") return;
                switch (cmd)
                {
                    case "displays": reply(Screen.AllScreens.OrderBy(s => s.Bounds.X).Select((s, i) => new Dictionary<string, object> { { "name", s.DeviceName }, { "label", "Display " + new string(s.DeviceName.Where(char.IsDigit).ToArray()) }, { "x", s.Bounds.X }, { "y", s.Bounds.Y }, { "w", s.Bounds.Width }, { "h", s.Bounds.Height }, { "primary", s.Primary } }).ToArray()); break;
                    case "run": { string sv = Json.Str(m, "saver"); if (sv.Length > 0 && !sv.All(c => char.IsLetterOrDigit(c) || c == '-')) break; Process.Start(new ProcessStartInfo(Application.ExecutablePath, "/s" + (sv.Length > 0 ? " /saver " + sv : "")) { UseShellExecute = false }); break; }
                    case "pickFolder": using (FolderBrowserDialog d = new FolderBrowserDialog { Description = "Choose the folder with your photos", ShowNewFolderButton = false }) reply(d.ShowDialog(from) == DialogResult.OK ? d.SelectedPath : null); break;
                    case "test": { object s = Json.At(m, "settings"); string src = Json.Str(m, "source"); reply(await Task.Run(() => Collector.Test(src, s))); break; }
                    case "geo": { string gq = Json.Str(m, "q"); reply(await Task.Run(() => Collector.Geo(gq))); break; }
                    case "install.state": reply(Install.State()); break;
                    case "install.set": reply(Install.Set((int)Json.Num(m, "minutes", 10), Json.Bool(m, "secure"))); break;
                    case "install.clear": reply(Install.Clear()); break;
                    case "plays.clear": Plays.Clear(); break;
                    case "open": switch (Json.Str(m, "what")) {
                        case "desk": Process.Start("control.exe", "desk.cpl,,@screensaver"); break;
                        case "pictures": Directory.CreateDirectory(Program.Pictures); Process.Start("explorer.exe", "\"" + Program.Pictures + "\""); break;
                        case "own": { string d = Program.Own, first = Path.Combine(d, "my-first-saver.js"); if (!Directory.Exists(d)) { Directory.CreateDirectory(d); File.Copy(Path.Combine(Program.Dir, "web", "app", "my-first-saver.js"), first); } from.MapOwn(); if (Json.Bool(m, "show", true)) Process.Start("explorer.exe", "\"" + d + "\""); reply(d); break; }
                    } break;
                }
            }
            catch (Exception e) { Log.Write("message: " + e.Message); }
        }
    }

    /* One window with one web view in it. */
    class View : Form
    {
        internal enum Kind { Full, Preview, Settings }
        readonly Host host; readonly Kind kind; readonly IntPtr parent; readonly Rectangle place; CoreWebView2Controller ctl; Label note; System.Windows.Forms.Timer drift; string site; int fails;
        internal string Url;

        internal View(Host h, Kind k, IntPtr parent, Rectangle r)
        {
            host = h; kind = k; this.parent = parent; place = r; AutoScaleMode = AutoScaleMode.None; BackColor = Color.Black; Text = "Afterglow"; try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            if (k == Kind.Settings) { Rectangle w = Screen.PrimaryScreen.WorkingArea; float z = Native.Scale(); Size = new Size(Math.Min(w.Width, (int)(1320 * z)), Math.Min(w.Height, (int)(900 * z))); MinimumSize = new Size((int)(720 * z), (int)(520 * z)); StartPosition = FormStartPosition.CenterScreen; BackColor = Native.DarkMode() ? Color.FromArgb(21, 24, 27) : Color.FromArgb(230, 233, 235); }
            else { FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; if (k == Kind.Preview) TopLevel = false; /* otherwise .NET takes the preview out of the Windows dialog again */ StartPosition = FormStartPosition.Manual; if (k == Kind.Full) { Bounds = r; TopMost = true; } }
        }
        protected override CreateParams CreateParams { get { CreateParams c = base.CreateParams; if (kind == Kind.Preview) { c.Parent = parent; c.Style = 0x40000000 | 0x10000000 | 0x02000000; Native.RECT r; Native.GetClientRect(parent, out r); c.X = c.Y = 0; c.Width = r.Right; c.Height = r.Bottom; } else if (kind == Kind.Full) c.ExStyle |= 0x80; return c; } }
        protected override bool ShowWithoutActivation { get { return kind == Kind.Preview; } }
        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            if (kind == Kind.Full) { Bounds = place; Activate(); } else if (kind == Kind.Preview) { if (Native.GetAncestor(Handle, 1) != parent) Native.SetParent(Handle, parent); Native.RECT r; Native.GetClientRect(parent, out r); Bounds = new Rectangle(0, 0, r.Right, r.Bottom); } else Native.TitleBar(Handle, Native.DarkMode());
        }
        protected override void OnResize(EventArgs e) { base.OnResize(e); if (ctl != null) ctl.Bounds = ClientRectangle; if (note != null) Center(); }
        protected override void OnMove(EventArgs e) { base.OnMove(e); if (ctl != null) try { ctl.NotifyParentWindowPositionChanged(); } catch { } }

        internal async Task Attach(CoreWebView2Environment env, string site)
        {
            this.site = site; ctl = await env.CreateCoreWebView2ControllerAsync(Handle); if (IsDisposed) return;
            ctl.DefaultBackgroundColor = BackColor; ctl.Bounds = ClientRectangle; CoreWebView2 w = ctl.CoreWebView2; CoreWebView2Settings s = w.Settings;
            s.AreDevToolsEnabled = Environment.GetEnvironmentVariable("AFTERGLOW_DEV") == "1"; s.AreDefaultContextMenusEnabled = false; s.IsStatusBarEnabled = false; s.IsZoomControlEnabled = kind == Kind.Settings; s.AreBrowserAcceleratorKeysEnabled = false; s.IsBuiltInErrorPageEnabled = false; s.IsGeneralAutofillEnabled = false; s.IsPasswordAutosaveEnabled = false;
            w.SetVirtualHostNameToFolderMapping(new Uri(site).Host, Path.Combine(Program.Dir, "web"), CoreWebView2HostResourceAccessKind.Allow);
            string ph = Json.Str(Settings.Data, "sources.photos.folder"); if (ph.Length > 0 && Directory.Exists(ph)) w.SetVirtualHostNameToFolderMapping("photos.example", ph, CoreWebView2HostResourceAccessKind.Allow);
            MapOwn();
            w.WebMessageReceived += delegate(object o, CoreWebView2WebMessageReceivedEventArgs e) { if (e.Source.StartsWith(site)) { string t; try { t = e.TryGetWebMessageAsString(); } catch { return; } host.Message(this, t); } };
            w.NavigationStarting += delegate(object o, CoreWebView2NavigationStartingEventArgs e) { if (!e.Uri.StartsWith(site)) e.Cancel = true; };
            w.NewWindowRequested += delegate(object o, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            w.PermissionRequested += delegate(object o, CoreWebView2PermissionRequestedEventArgs e) { e.State = CoreWebView2PermissionState.Deny; };
            if (kind == Kind.Settings) w.ContainsFullScreenElementChanged += delegate { Whole(w.ContainsFullScreenElement); };
            w.ProcessFailed += delegate(object o, CoreWebView2ProcessFailedEventArgs e) { Log.Write("web process: " + e.ProcessFailedKind); if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited && fails++ < 5) try { w.Reload(); } catch { } };
            w.Navigate(site + Url); if (kind != Kind.Preview) ctl.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
        }
        internal void Front() { if (IsDisposed || ctl == null) return; Activate(); ctl.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); }

        /* the user's own screensavers: plain .js files in their Documents folder */
        internal void MapOwn() { try { if (ctl != null && Directory.Exists(Program.Own)) ctl.CoreWebView2.SetVirtualHostNameToFolderMapping("own.example", Program.Own, CoreWebView2HostResourceAccessKind.Allow); } catch (Exception e) { Log.Write("own savers: " + e.Message); } }
        internal object Own() { try { DirectoryInfo d = new DirectoryInfo(Program.Own); if (!d.Exists) return new object[0]; return d.GetFiles("*.js").OrderBy(f => f.Name, StringComparer.OrdinalIgnoreCase).Take(200).Select(f => (object)new Dictionary<string, object> { { "name", f.Name }, { "url", "https://own.example/" + Uri.EscapeDataString(f.Name) + "?t=" + f.LastWriteTimeUtc.Ticks } }).ToArray(); } catch (Exception e) { Log.Write("own savers: " + e.Message); return new object[0]; } }

        /* png: a picture the page already drew; without it, the window itself is photographed */
        internal async Task<object> Picture(string name, string png)
        {
            try
            {
                Directory.CreateDirectory(Program.Pictures); name = new string(name.Where(c => !Path.GetInvalidFileNameChars().Contains(c)).Take(60).ToArray()).Trim(' ', '.'); if (name.Length == 0) name = "Afterglow";
                string f = Path.Combine(Program.Pictures, name + " " + DateTime.Now.ToString("yyyy-MM-dd HH.mm.ss", System.Globalization.CultureInfo.InvariantCulture) + ".png"); byte[] b;
                if (png != null) b = Convert.FromBase64String(png.Substring(png.IndexOf(',') + 1)); else using (MemoryStream s = new MemoryStream()) { await ctl.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, s); b = s.ToArray(); }
                if (b.Length < 100 || b[0] != 0x89 || b[1] != 0x50 || b[2] != 0x4E || b[3] != 0x47) throw new Exception("not a picture"); File.WriteAllBytes(f, b);
                return new Dictionary<string, object> { { "ok", true }, { "where", "Pictures\\Afterglow" }, { "file", Path.GetFileName(f) }, { "bytes", b.Length } };
            }
            catch (Exception e) { Log.Write("picture: " + e.Message); return new Dictionary<string, object> { { "ok", false }, { "msg", "The picture could not be saved: " + e.Message } }; }
        }
        /* the settings window fills its display while the page is in full screen (sorting), then goes back to where it was */
        Rectangle before; FormWindowState beforeState; bool whole;
        void Whole(bool on)
        {
            if (on == whole || IsDisposed) return; whole = on;
            if (on) { beforeState = WindowState; before = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds; Rectangle r = Screen.FromControl(this).Bounds; WindowState = FormWindowState.Normal; FormBorderStyle = FormBorderStyle.None; Bounds = r; Activate(); }
            else { FormBorderStyle = FormBorderStyle.Sizable; Bounds = before; WindowState = beforeState; }
        }
        internal void Post(string json) { if (ctl != null && !IsDisposed) try { ctl.CoreWebView2.PostWebMessageAsJson(json); } catch { } }
        internal void Fallback(string msg)
        {
            if (Url == null || IsDisposed) return; note = new Label { Text = msg, ForeColor = Color.FromArgb(255, 180, 92), BackColor = Color.Transparent, AutoSize = true, Font = new Font("Segoe UI", kind == Kind.Preview ? 7 : 16) }; Controls.Add(note); Center();
            if (kind == Kind.Full) { int vx = 1, vy = 1; drift = new System.Windows.Forms.Timer { Interval = 40 }; drift.Tick += delegate { int x = note.Left + vx, y = note.Top + vy; if (x < 0 || x + note.Width > Width) vx = -vx; if (y < 0 || y + note.Height > Height) vy = -vy; note.Location = new Point(note.Left + vx, note.Top + vy); }; drift.Start(); }
        }
        void Center() { note.MaximumSize = new Size(Math.Max(60, ClientSize.Width - 40), 0); note.Location = new Point((ClientSize.Width - note.Width) / 2, (ClientSize.Height - note.Height) / 2); }
        internal void Shut() { if (drift != null) drift.Stop(); try { if (ctl != null) ctl.Close(); } catch { } ctl = null; try { Close(); } catch { } }
    }

    /* The Windows screen saver entries for the current user. Only changed when the user presses the button. */
    static class Install
    {
        const string K = @"Control Panel\Desktop";
        static string Self { get { string f = Path.Combine(Program.Dir, "Afterglow.scr"); return File.Exists(f) ? f : Application.ExecutablePath; } }
        static bool Same(string a) { try { return !string.IsNullOrEmpty(a) && string.Equals(Path.GetFullPath(Native.LongPath(a)), Path.GetFullPath(Self), StringComparison.OrdinalIgnoreCase); } catch { return false; } }
        internal static object State()
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(K))
            {
                string c = Convert.ToString(k.GetValue("SCRNSAVE.EXE", "")); int t; int.TryParse(Convert.ToString(k.GetValue("ScreenSaveTimeOut", "600")), out t);
                return new Dictionary<string, object> { { "active", Same(c) }, { "current", c.Length > 0 && !Same(c) ? Path.GetFileNameWithoutExtension(Native.LongPath(c)) : "" }, { "minutes", Math.Max(1, t / 60) }, { "secure", Convert.ToString(k.GetValue("ScreenSaverIsSecure", "0")) == "1" } };
            }
        }
        internal static object Set(int minutes, bool secure)
        {
            try
            {
                minutes = Math.Max(1, Math.Min(600, minutes));
                using (RegistryKey k = Registry.CurrentUser.OpenSubKey(K, true)) { k.SetValue("SCRNSAVE.EXE", Native.ShortPath(Self)); k.SetValue("ScreenSaveActive", "1"); k.SetValue("ScreenSaveTimeOut", (minutes * 60).ToString()); k.SetValue("ScreenSaverIsSecure", secure ? "1" : "0"); }
                Native.SystemParametersInfo(0x0F, (uint)(minutes * 60), IntPtr.Zero, 3); Native.SystemParametersInfo(0x77, secure ? 1u : 0u, IntPtr.Zero, 3); Native.SystemParametersInfo(0x11, 1, IntPtr.Zero, 3);
                return new Dictionary<string, object> { { "ok", true } };
            }
            catch (Exception e) { return new Dictionary<string, object> { { "ok", false }, { "msg", e.Message } }; }
        }
        internal static object Clear()
        {
            try { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(K, true)) if (Same(Convert.ToString(k.GetValue("SCRNSAVE.EXE", "")))) { k.DeleteValue("SCRNSAVE.EXE", false); Native.SystemParametersInfo(0x11, 0, IntPtr.Zero, 3); } return new Dictionary<string, object> { { "ok", true } }; }
            catch (Exception e) { return new Dictionary<string, object> { { "ok", false }, { "msg", e.Message } }; }
        }
    }

    static class Native
    {
        [StructLayout(LayoutKind.Sequential)] internal struct RECT { internal int Left, Top, Right, Bottom; }
        [DllImport("kernel32", CharSet = CharSet.Unicode)] internal static extern bool SetDllDirectory(string p);
        [DllImport("kernel32")] internal static extern uint SetThreadExecutionState(uint f);
        [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern uint GetShortPathName(string l, StringBuilder s, uint n);
        [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern uint GetLongPathName(string s, StringBuilder l, uint n);
        [DllImport("user32")] internal static extern bool IsWindow(IntPtr h);
        [DllImport("user32.dll")] internal static extern IntPtr SetParent(IntPtr child, IntPtr parent);
        [DllImport("user32.dll")] internal static extern IntPtr GetAncestor(IntPtr h, uint kind);
        [DllImport("user32")] internal static extern bool GetClientRect(IntPtr h, out RECT r);
        [DllImport("user32")] internal static extern short GetAsyncKeyState(int k);
        [DllImport("user32")] internal static extern bool SystemParametersInfo(uint a, uint p, IntPtr v, uint f);
        [DllImport("dwmapi")] static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int n);
        internal static string ShortPath(string p) { StringBuilder b = new StringBuilder(600); return GetShortPathName(p, b, 600) > 0 ? b.ToString() : p; }
        internal static string LongPath(string p) { StringBuilder b = new StringBuilder(600); return GetLongPathName(p, b, 600) > 0 ? b.ToString() : p; }
        internal static float Scale() { using (Graphics g = Graphics.FromHwnd(IntPtr.Zero)) return g.DpiX / 96f; }
        internal static bool DarkMode() { try { return Convert.ToInt32(Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1)) == 0; } catch { return false; } }
        internal static void TitleBar(IntPtr h, bool dark) { int v = dark ? 1 : 0; try { DwmSetWindowAttribute(h, 20, ref v, 4); } catch { } }
    }
}
