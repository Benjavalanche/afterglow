// Listens to what the speakers are playing (WASAPI loopback), turns it into 64 bands and a waveform, and forgets it.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace Afterglow
{
    class AudioTap
    {
        [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator { }
        [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IEnum { [PreserveSig] int EnumAudioEndpoints(int f, int m, out IntPtr d); [PreserveSig] int GetDefaultAudioEndpoint(int f, int r, out IDevice d); }
        [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDevice { [PreserveSig] int Activate(ref Guid i, int c, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
        [ComImport, Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IClient { [PreserveSig] int Initialize(int mode, uint flags, long dur, long per, IntPtr fmt, IntPtr s); [PreserveSig] int GetBufferSize(out uint n); [PreserveSig] int GetStreamLatency(out long l); [PreserveSig] int GetCurrentPadding(out uint n); [PreserveSig] int IsFormatSupported(int m, IntPtr f, out IntPtr c); [PreserveSig] int GetMixFormat(out IntPtr f); [PreserveSig] int GetDevicePeriod(out long d, out long m); [PreserveSig] int Start(); [PreserveSig] int Stop(); [PreserveSig] int Reset(); [PreserveSig] int SetEventHandle(IntPtr h); [PreserveSig] int GetService(ref Guid i, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
        [ComImport, Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface ICapture { [PreserveSig] int GetBuffer(out IntPtr d, out uint n, out uint f, IntPtr a, IntPtr b); [PreserveSig] int ReleaseBuffer(uint n); [PreserveSig] int GetNextPacketSize(out uint n); }

        const int N = 2048; readonly Action<string> push; volatile bool on = true; readonly float[] ring = new float[N]; int head; readonly double[] re = new double[N], im = new double[N], win = new double[N];
        internal AudioTap(Action<string> p) { push = p; for (int i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.Cos(2 * Math.PI * i / N); }
        internal void Start()
        {
            /* no speakers, a sound driver that refuses, headphones just unplugged: wait a little longer after each failure, and write a given reason down once */
            Thread t = new Thread(delegate()
            {
                int wait = 2; string said = null;
                while (on)
                {
                    try { Listen(); wait = 2; said = null; } catch (Exception e) { if (e.Message != said) Log.Write("sound is not available, trying again now and then: " + (said = e.Message)); wait = Math.Min(300, wait * 2); }
                    for (int i = 0; i < wait * 10 && on; i++) Thread.Sleep(100);
                }
            }) { IsBackground = true, Name = "audio" }; t.SetApartmentState(ApartmentState.MTA); t.Start();
        }
        internal void Stop() { on = false; }

        static void Check(string what, int hr) { if (hr != 0) throw new Exception(string.Format("{0} failed (0x{1:X8})", what, hr)); }
        void Listen()
        {
            IEnum en = (IEnum)new Enumerator(); IDevice dev; Check("default device", en.GetDefaultAudioEndpoint(0, 1, out dev)); Guid ic = typeof(IClient).GUID, ik = typeof(ICapture).GUID; object o; Check("activate", dev.Activate(ref ic, 23, IntPtr.Zero, out o)); IClient c = (IClient)o; IntPtr f; Check("mix format", c.GetMixFormat(out f));
            int ch = Marshal.ReadInt16(f, 2), rate = Marshal.ReadInt32(f, 4), bits = Marshal.ReadInt16(f, 14), tag = Marshal.ReadInt16(f, 0) & 0xFFFF; bool fl = tag == 3 || tag == 0xFFFE && Marshal.ReadInt32(f, 24) == 3 && bits == 32;
            try
            {
                Check("initialize", c.Initialize(0, 0x00020000, 2000000, 0, f, IntPtr.Zero)); Check("capture service", c.GetService(ref ik, out o)); ICapture k = (ICapture)o; Check("start", c.Start()); float[] buf = new float[0]; short[] sb = new short[0]; int quiet = 0; double peak = 0.02;
                while (on)
                {
                    Thread.Sleep(30); uint n; bool got = false; int hr;
                    while ((hr = k.GetNextPacketSize(out n)) == 0 && n > 0) { IntPtr d; uint fr, flg; if (k.GetBuffer(out d, out fr, out flg, IntPtr.Zero, IntPtr.Zero) != 0) break; int t = (int)fr * ch; bool sil = (flg & 2) != 0; if (fl) { if (buf.Length < t) buf = new float[t]; Marshal.Copy(d, buf, 0, t); } else if (bits == 16) { if (sb.Length < t) { sb = new short[t]; buf = new float[t]; } Marshal.Copy(d, sb, 0, t); for (int i = 0; i < t; i++) buf[i] = sb[i] / 32768f; } else sil = true; for (int i = 0; i < fr; i++) { float s = 0; if (!sil) for (int q = 0; q < ch; q++) s += buf[i * ch + q]; ring[head = (head + 1) % N] = s / ch; } k.ReleaseBuffer(fr); got = true; }
                    if (hr != 0) return; /* device changed: start again */
                    double e = 0; if (got) for (int i = 0; i < N; i += 4) e += ring[i] * ring[i]; if (e < 1e-6) { if (quiet++ > 20) continue; } else quiet = 0; push(Frame(rate, ref peak, got));
                }
            }
            finally { try { c.Stop(); } catch { } Marshal.FreeCoTaskMem(f); Marshal.ReleaseComObject(c); Marshal.ReleaseComObject(dev); Marshal.ReleaseComObject(en); }
        }
        string Frame(int rate, ref double peak, bool got)
        {
            for (int i = 0; i < N; i++) { re[i] = got ? ring[(head + 1 + i) % N] * win[i] : 0; im[i] = 0; } Fft();
            double[] b = new double[64]; double m = 0; for (int i = 0; i < 64; i++) { double a = 32 * Math.Pow(460, i / 64.0), z = 32 * Math.Pow(460, (i + 1) / 64.0); int lo = Math.Max(1, (int)(a * N / rate)), hi = Math.Min(N / 2 - 1, Math.Max(lo, (int)(z * N / rate))); double v = 0; for (int j = lo; j <= hi; j++) v = Math.Max(v, Math.Sqrt(re[j] * re[j] + im[j] * im[j])); b[i] = v / N * 4 * (1 + i * 0.045); m = Math.Max(m, b[i]); }
            peak = Math.Max(Math.Max(m, 0.004), peak * 0.996); StringBuilder s = new StringBuilder("{\"type\":\"audio\",\"data\":{\"b\":["); for (int i = 0; i < 64; i++) { if (i > 0) s.Append(','); s.Append((int)(255 * Math.Min(1, Math.Pow(b[i] / peak, 0.6)))); } s.Append("],\"w\":["); for (int i = 0; i < 256; i++) { if (i > 0) s.Append(','); s.Append((int)(127 * Math.Max(-1, Math.Min(1, (got ? ring[(head + 1 + N - 1024 + i * 4) % N] : 0) / Math.Max(0.1, peak * 3))))); } return s.Append("]}}").ToString();
        }
        void Fft()
        {
            for (int i = 1, j = 0; i < N; i++) { int bit = N >> 1; for (; (j & bit) != 0; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; } }
            for (int len = 2; len <= N; len <<= 1) { double a = -2 * Math.PI / len, wr = Math.Cos(a), wi = Math.Sin(a); for (int i = 0; i < N; i += len) { double cr = 1, ci = 0; for (int j = 0; j < len / 2; j++) { int p = i + j, q = p + len / 2; double xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; double t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
        }
    }
}
