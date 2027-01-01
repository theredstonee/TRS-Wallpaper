using System.Text;
using static TRSLiveDesktop.Interop.NativeMethods;

namespace TRSLiveDesktop.Interop;

public static class WorkerWManager
{
    private const uint WM_SPAWN_WORKERW = 0x052C;
    private static readonly IntPtr HWND_BOTTOM = new(1);

    public static IntPtr GetOrCreateWorkerW()
    {
        var progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) return IntPtr.Zero;

        SendMessageTimeout(progman, WM_SPAWN_WORKERW, new IntPtr(0), IntPtr.Zero, SMTO_NORMAL, 1000, out _);
        SendMessageTimeout(progman, WM_SPAWN_WORKERW, new IntPtr(0xD), new IntPtr(0x1), SMTO_NORMAL, 1000, out _);

        IntPtr workerW = IntPtr.Zero;

        EnumWindows((hWnd, _) =>
        {
            var defView = FindWindowEx(hWnd, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (defView != IntPtr.Zero)
            {
                workerW = FindWindowEx(IntPtr.Zero, hWnd, "WorkerW", null);
            }
            return true;
        }, IntPtr.Zero);

        if (workerW == IntPtr.Zero)
        {
            var defViewUnderProgman = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (defViewUnderProgman != IntPtr.Zero)
                return progman;
        }

        return workerW;
    }

    public static bool AttachHost(IntPtr host, IntPtr workerW, System.Drawing.Rectangle screenBounds)
    {
        if (host == IntPtr.Zero || workerW == IntPtr.Zero) return false;

        var ex = (long)GetWindowLongPtr(host, GWL_EXSTYLE);
        ex |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        SetWindowLongPtr(host, GWL_EXSTYLE, new IntPtr(ex));

        if (SetParent(host, workerW) == IntPtr.Zero) return false;

        if (!GetWindowRect(workerW, out var wr)) return false;
        int x = screenBounds.Left - wr.Left;
        int y = screenBounds.Top - wr.Top;

        var defView = FindWindowEx(workerW, IntPtr.Zero, "SHELLDLL_DefView", null);
        // Windows 11 24H2: HWND_BOTTOM unter Progman läge hinter dem Systembild
        IntPtr insertAfter = defView != IntPtr.Zero ? defView : HWND_BOTTOM;

        SetWindowPos(host, insertAfter, x, y, screenBounds.Width, screenBounds.Height,
            SWP_NOACTIVATE | SWP_SHOWWINDOW);
        return true;
    }

    private static bool IsDirectlyBelow(IntPtr host, IntPtr icons)
    {
        var above = GetWindow(host, GW_HWNDPREV);
        while (above != IntPtr.Zero && above != icons)
        {
            GetWindowThreadProcessId(above, out uint owner);
            if (owner != Environment.ProcessId) return false;
            above = GetWindow(above, GW_HWNDPREV);
        }
        return above == icons;
    }

    public static void PlaceBelowIcons(IntPtr host, IntPtr parent)
    {
        if (host == IntPtr.Zero || parent == IntPtr.Zero) return;
        var defView = FindWindowEx(parent, IntPtr.Zero, "SHELLDLL_DefView", null);
        if (defView != IntPtr.Zero && IsDirectlyBelow(host, defView)) return;
        IntPtr after = defView != IntPtr.Zero ? defView : HWND_BOTTOM;
        SetWindowPos(host, after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }

    public static System.Drawing.Rectangle GetBounds(IntPtr hwnd)
    {
        if (hwnd != IntPtr.Zero && GetWindowRect(hwnd, out var r))
            return new System.Drawing.Rectangle(r.Left, r.Top, r.Width, r.Height);
        return System.Drawing.Rectangle.Empty;
    }

    public static void DetachHost(IntPtr host)
    {
        if (host != IntPtr.Zero)
            SetParent(host, IntPtr.Zero);
    }

    public static bool IsAlive(IntPtr layer) => layer != IntPtr.Zero && IsWindow(layer);

    public static string GetClass(IntPtr hWnd)
    {
        var sb = new StringBuilder(256);
        GetClassName(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }
}
