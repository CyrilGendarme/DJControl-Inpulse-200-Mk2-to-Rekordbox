<#
  RekordJog Minilab: rekordbox window helper (Windows).

  Long-running: reads one JSON command per line on stdin, answers one JSON line on stdout.
    {"id":1,"op":"running"}                          -> true | false
    {"id":2,"op":"window"}                           -> {hwnd,title,x,y,w,h} | null
    {"id":3,"op":"focus"}                            -> true | false
    {"id":4,"op":"maximize"}                         -> true | false   (restore, move to the main screen, maximize)
    {"id":5,"op":"median","x":195,"y":49,"w":5,"h":5} -> [r,g,b]       (median colour of a screen region)
    {"id":6,"op":"click","x":200,"y":54}             -> true
    {"id":7,"op":"screen"}                           -> {w,h}          (main screen, physical pixels)

  Screen coordinates are physical pixels (the process is DPI aware), like pyautogui's.
#>
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;

public static class RJ {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr p);
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool repaint);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint f, UIntPtr e);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }

  public static void Init() { SetProcessDPIAware(); }

  public static bool Running() {
    foreach (var p in Process.GetProcesses()) {
      var n = p.ProcessName.ToLowerInvariant();
      if (n.Contains("rekordbox") && !n.Contains("code")) return true;
    }
    return false;
  }

  // Main rekordbox window: title "rekordbox" or "rekordbox - ...", visible, bigger than 400x300.
  public static IntPtr Find(out string title, out RECT rect) {
    IntPtr found = IntPtr.Zero; string t0 = null; RECT r0 = new RECT();
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      var t = sb.ToString(); var tl = t.ToLowerInvariant();
      if (tl.Contains("vscode") || !(tl == "rekordbox" || tl.StartsWith("rekordbox - "))) return true;
      RECT r; GetWindowRect(h, out r);
      if (r.R - r.L <= 400 || r.B - r.T <= 300) return true;
      found = h; t0 = t; r0 = r; return false;
    }, IntPtr.Zero);
    title = t0; rect = r0; return found;
  }

  public static bool Focus(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9); else ShowWindow(h, 5);
    uint fg = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
    uint me = GetCurrentThreadId();
    bool attached = fg != me && AttachThreadInput(me, fg, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if (attached) AttachThreadInput(me, fg, false);
    if (GetForegroundWindow() != h) {
      // foreground lock: a key event makes this process the last input source
      keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero);
      SetForegroundWindow(h);
    }
    return GetForegroundWindow() == h;
  }

  public static bool Maximize(IntPtr h) {
    ShowWindow(h, 9); System.Threading.Thread.Sleep(500);
    RECT r; GetWindowRect(h, out r);
    MoveWindow(h, 0, 0, r.R - r.L, r.B - r.T, true); System.Threading.Thread.Sleep(500);
    ShowWindow(h, 3);
    return Focus(h);
  }

  // numpy.median over the region, per channel, truncated to int
  public static int[] Median(int x, int y, int w, int h) {
    using (var bmp = new Bitmap(w, h)) {
      using (var g = Graphics.FromImage(bmp)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
      var ch = new List<int>[3] { new List<int>(), new List<int>(), new List<int>() };
      for (int i = 0; i < w; i++) for (int j = 0; j < h; j++) {
        var c = bmp.GetPixel(i, j); ch[0].Add(c.R); ch[1].Add(c.G); ch[2].Add(c.B);
      }
      var res = new int[3];
      for (int k = 0; k < 3; k++) {
        ch[k].Sort(); int n = ch[k].Count;
        res[k] = n % 2 == 1 ? ch[k][n / 2] : (ch[k][n / 2 - 1] + ch[k][n / 2]) / 2;
      }
      return res;
    }
  }

  public static void Click(int x, int y) {
    SetCursorPos(x, y); System.Threading.Thread.Sleep(30);
    mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
  }

  public static int[] Screen() { return new int[] { GetSystemMetrics(0), GetSystemMetrics(1) }; }
}
"@ -ReferencedAssemblies System.Drawing

[RJ]::Init()
[Console]::Out.WriteLine('{"ready":true}')
[Console]::Out.Flush()

while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line.Trim()) { continue }
  $id = $null
  try {
    $cmd = $line | ConvertFrom-Json
    $id = $cmd.id
    $title = $null; $rect = New-Object RJ+RECT
    $result = switch ($cmd.op) {
      "running" { [RJ]::Running() }
      "window" {
        $h = [RJ]::Find([ref]$title, [ref]$rect)
        if ($h -eq [IntPtr]::Zero) { $null } else { @{ hwnd = [int64]$h; title = $title; x = $rect.L; y = $rect.T; w = $rect.R - $rect.L; h = $rect.B - $rect.T } }
      }
      "focus" { $h = [RJ]::Find([ref]$title, [ref]$rect); if ($h -eq [IntPtr]::Zero) { $false } else { [RJ]::Focus($h) } }
      "maximize" { $h = [RJ]::Find([ref]$title, [ref]$rect); if ($h -eq [IntPtr]::Zero) { $false } else { [RJ]::Maximize($h) } }
      "median" { , [RJ]::Median([int]$cmd.x, [int]$cmd.y, [int]$cmd.w, [int]$cmd.h) }
      "click" { [RJ]::Click([int]$cmd.x, [int]$cmd.y); $true }
      "screen" { $s = [RJ]::Screen(); @{ w = $s[0]; h = $s[1] } }
      default { throw "unknown op $($cmd.op)" }
    }
    $out = @{ id = $id; ok = $true; result = $result } | ConvertTo-Json -Compress -Depth 4
  } catch {
    $out = @{ id = $id; ok = $false; error = "$($_.Exception.Message)" } | ConvertTo-Json -Compress
  }
  [Console]::Out.WriteLine($out)
  [Console]::Out.Flush()
}
