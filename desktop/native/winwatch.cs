// winwatch.exe: the Windows counterpart of winwatch.swift. The Electron
// main process spawns it with the snow window's handle.
//
// It does two jobs:
//  1. Keeps the snow window just above the desktop (wallpaper and icons) and
//     below every app window. The window is owned by the desktop window, so
//     "Show desktop" (Win+D) keeps it visible, and the loop puts it back on
//     top of the desktop whenever something slips in between.
//  2. Prints one JSON line per change:
//       {"layer":"ok"} or {"layer":"no-desktop"}          when that changes
//       {"w":[[id,x,y,width,height], ...]}                front-to-back
//     Rectangles are physical screen pixels of visible app windows. Only
//     window bounds, ids, styles and stacking order are read, never titles
//     or pixels.
//
// Exits when its parent process exits.
// Usage: winwatch.exe <parentPid> <snowHwnd> [intervalMs]
//
// Compiled with the C# 5 compiler that ships with Windows (.NET Framework 4),
// so keep to C# 5 syntax: no string interpolation, no "=>" members.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class WinWatch
{
    [StructLayout(LayoutKind.Sequential)]
    struct RECT { public int Left, Top, Right, Bottom; }

    delegate bool EnumWindowsProc(IntPtr hwnd, IntPtr lParam);

    [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd, out RECT r);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr hwnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hwnd, uint cmd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder s, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr64(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")] static extern IntPtr GetWindowLong32(IntPtr hwnd, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr SetWindowLongPtr64(IntPtr hwnd, int index, IntPtr value);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongW")] static extern IntPtr SetWindowLong32(IntPtr hwnd, int index, IntPtr value);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out RECT r, int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int v, int size);

    const int GWL_EXSTYLE = -20;
    const int GWLP_HWNDPARENT = -8;
    const long WS_EX_TOOLWINDOW = 0x80;
    const long WS_EX_TRANSPARENT = 0x20;
    const long WS_EX_NOACTIVATE = 0x08000000;
    const uint GW_HWNDPREV = 3;
    const uint GW_OWNER = 4;
    const uint SWP_NOSIZE = 0x1, SWP_NOMOVE = 0x2, SWP_NOACTIVATE = 0x10, SWP_NOOWNERZORDER = 0x200;
    const int DWMWA_EXTENDED_FRAME_BOUNDS = 9;
    const int DWMWA_CLOAKED = 14;

    static IntPtr GetLong(IntPtr h, int i) { return IntPtr.Size == 8 ? GetWindowLongPtr64(h, i) : GetWindowLong32(h, i); }
    static IntPtr SetLong(IntPtr h, int i, IntPtr v) { return IntPtr.Size == 8 ? SetWindowLongPtr64(h, i, v) : SetWindowLong32(h, i, v); }

    static string ClassOf(IntPtr h)
    {
        StringBuilder s = new StringBuilder(64);
        GetClassName(h, s, s.Capacity);
        return s.ToString();
    }

    /// The top-level window that hosts the desktop icons (Progman, or a
    /// WorkerW when the shell has split the wallpaper off).
    static IntPtr DesktopHost()
    {
        IntPtr progman = FindWindow("Progman", null);
        if (progman != IntPtr.Zero && FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
            return progman;
        IntPtr found = IntPtr.Zero;
        EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (ClassOf(h) == "WorkerW" && FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
            {
                found = h;
                return false;
            }
            return true;
        }, IntPtr.Zero);
        return found != IntPtr.Zero ? found : progman;
    }

    static readonly HashSet<string> ShellClasses = new HashSet<string> {
        "Progman", "WorkerW", "Shell_TrayWnd", "Shell_SecondaryTrayWnd", "NotifyIconOverflowWindow",
        "Windows.UI.Core.CoreWindow", "XamlExplorerHostIslandWindow", "TopLevelWindowForOverflowXamlIsland",
    };

    static void Main(string[] args)
    {
        try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } // per-monitor v2
        catch (EntryPointNotFoundException) { SetProcessDPIAware(); }

        int parentPid = args.Length > 0 ? int.Parse(args[0]) : -1;
        IntPtr snow = args.Length > 1 ? new IntPtr(long.Parse(args[1])) : IntPtr.Zero;
        int interval = args.Length > 2 ? Math.Max(16, int.Parse(args[2])) : 50;

        Process parent = null;
        try { parent = Process.GetProcessById(parentPid); } catch (ArgumentException) { }

        // Built as a window-less app, so there is no console to configure:
        // write straight to the stdout pipe the parent gave us (ASCII only).
        StreamWriter output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
        output.AutoFlush = true;
        string lastError = "";
        string lastLine = "";
        string lastLayer = "";
        IntPtr owner = IntPtr.Zero;
        int tick = 0;

        while (true)
        {
            if (parent == null || parent.HasExited) return;
            try
            {
                // ---- keep the snow window just above the desktop
                if (snow != IntPtr.Zero && IsWindow(snow))
                {
                    if (tick % 20 == 0 || owner == IntPtr.Zero || !IsWindow(owner))
                    {
                        IntPtr host = DesktopHost();
                        if (host != IntPtr.Zero && host != owner)
                        {
                            SetLong(snow, GWLP_HWNDPARENT, host);
                            owner = host;
                        }
                    }
                    string layer = owner == IntPtr.Zero ? "no-desktop"
                        : GetWindow(snow, GW_OWNER) == owner ? "ok" : "not-owned";
                    if (owner != IntPtr.Zero)
                    {
                        IntPtr above = GetWindow(owner, GW_HWNDPREV);
                        // insert below whatever sits right above the desktop
                        if (above != snow && above != IntPtr.Zero)
                        {
                            SetWindowPos(snow, above, 0, 0, 0, 0,
                                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
                        }
                    }
                    if (layer != lastLayer)
                    {
                        output.WriteLine("{\"layer\":\"" + layer + "\"}");
                        lastLayer = layer;
                    }
                }

                // ---- visible app windows, front to back
                List<string> rows = new List<string>();
                IntPtr stopAt = owner;
                EnumWindows(delegate (IntPtr h, IntPtr l)
                {
                    if (h == snow || h == stopAt) return h != stopAt; // nothing below the desktop matters
                    if (!IsWindowVisible(h) || IsIconic(h)) return true;
                    uint pid;
                    GetWindowThreadProcessId(h, out pid);
                    if ((int)pid == parentPid) return true;
                    long ex = GetLong(h, GWL_EXSTYLE).ToInt64();
                    if ((ex & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT)) != 0) return true;
                    if ((ex & WS_EX_NOACTIVATE) != 0) return true;
                    int cloaked;
                    if (DwmGetWindowAttribute(h, DWMWA_CLOAKED, out cloaked, 4) == 0 && cloaked != 0) return true;
                    if (GetWindowTextLength(h) == 0) return true;
                    if (ShellClasses.Contains(ClassOf(h))) return true;
                    RECT r;
                    if (DwmGetWindowAttribute(h, DWMWA_EXTENDED_FRAME_BOUNDS, out r, Marshal.SizeOf(typeof(RECT))) != 0)
                        GetWindowRect(h, out r);
                    int w = r.Right - r.Left, ht = r.Bottom - r.Top;
                    if (w < 80 || ht < 40) return true;
                    long id = h.ToInt64() & 0x7fffffff;
                    rows.Add("[" + id + "," + r.Left + "," + r.Top + "," + w + "," + ht + "]");
                    return true;
                }, IntPtr.Zero);

                string line = "{\"w\":[" + string.Join(",", rows.ToArray()) + "]}";
                if (line != lastLine)
                {
                    output.WriteLine(line);
                    lastLine = line;
                }
            }
            catch (IOException)
            {
                return; // the parent closed our pipe
            }
            catch (Exception e)
            {
                // report each new problem once and keep going
                if (e.Message != lastError) { Console.Error.WriteLine("winwatch: " + e.Message); lastError = e.Message; }
            }
            tick++;
            Thread.Sleep(interval);
        }
    }
}
