// Runs Afterglow.scr on a separate, invisible desktop so tests never cover the real screens.
// It is also close to how Windows runs a password-protected screensaver.
//   HostTest.exe <exe> <seconds> <args...>      args "preview" = act as the little monitor in the Windows dialog
using System; using System.Diagnostics; using System.Linq; using System.Runtime.InteropServices; using System.Text; using System.Threading; using System.Windows.Forms;
static class HostTest {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct SI { public int cb; public string r, desk, title; public int x, y, w, h, cx, cy, fill, flags; public short show, r2; public IntPtr r3, i, o, e; }
  [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr p, t; public int pid, tid; }
  [DllImport("user32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateDesktop(string n, IntPtr d, IntPtr m, int f, uint a, IntPtr s);
  [DllImport("user32", SetLastError = true)] static extern bool SetThreadDesktop(IntPtr d);
  [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool CreateProcess(string a, StringBuilder c, IntPtr p, IntPtr t, bool i, uint f, IntPtr e, string d, ref SI s, out PI o);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr after, string c, string t);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  static Process Launch(string exe, string args, string desk) { SI s = new SI(); s.cb = Marshal.SizeOf(typeof(SI)); s.desk = "WinSta0\\" + desk; PI p; if (!CreateProcess(null, new StringBuilder("\"" + exe + "\" " + args), IntPtr.Zero, IntPtr.Zero, false, 0, IntPtr.Zero, null, ref s, out p)) throw new Exception("CreateProcess " + Marshal.GetLastWin32Error()); return Process.GetProcessById(p.pid); }
  static int Main(string[] a) {
    string desk = "AfterglowTest" + Process.GetCurrentProcess().Id; IntPtr d = CreateDesktop(desk, IntPtr.Zero, IntPtr.Zero, 0, 0x10000000, IntPtr.Zero); if (d == IntPtr.Zero) { Console.WriteLine("no desktop " + Marshal.GetLastWin32Error()); return 3; }
    int sec = int.Parse(a[1]); string args = string.Join(" ", a.Skip(2)); Stopwatch w = Stopwatch.StartNew(); Process p = null; Form f = null;
    if (args == "preview") { ManualResetEvent ready = new ManualResetEvent(false); IntPtr h = IntPtr.Zero; Thread t = new Thread(delegate() { if (!SetThreadDesktop(d)) Console.WriteLine("SetThreadDesktop " + Marshal.GetLastWin32Error()); f = new Form { FormBorderStyle = FormBorderStyle.None, ClientSize = new System.Drawing.Size(304, 224) }; f.Shown += delegate { h = f.Handle; ready.Set(); }; Application.Run(f); }); t.SetApartmentState(ApartmentState.MTA); t.IsBackground = true; t.Start(); ready.WaitOne(5000); p = Launch(a[0], "/p " + h.ToInt64(), desk); new Thread(delegate() { Thread.Sleep((sec - 5) * 1000); try { f.Invoke((Action)delegate { IntPtr c = FindWindowEx(h, IntPtr.Zero, null, "Afterglow"); Console.WriteLine("inside its parent: " + (c != IntPtr.Zero && IsWindowVisible(c))); }); } catch (Exception e) { Console.WriteLine(e.Message); } Console.WriteLine("closing the parent window"); try { f.Invoke((Action)f.Close); } catch { } }) { IsBackground = true }.Start(); }
    else p = Launch(a[0], args, desk);
    Console.WriteLine("pid " + p.Id); if (p.WaitForExit(sec * 1000)) Console.WriteLine("left by itself after " + w.ElapsedMilliseconds + " ms"); else { Console.WriteLine("still running after " + sec + " s, stopping it"); p.Kill(); } return 0;
  }
}
