using System.Text;
using static TRSWallpaperEngine.Interop.NativeMethods;

namespace TRSWallpaperEngine.Interop;

/// <summary>
/// Implements the classic "render behind the desktop icons" trick:
/// tell Progman to spawn a WorkerW window behind the SHELLDLL_DefView layer,
/// then re-parent our wallpaper host windows into it.
/// </summary>
public static class WorkerWManager
{
    private const uint WM_SPAWN_WORKERW = 0x052C;

    /// <summary>
    /// Returns the WorkerW window that sits behind the desktop icons, spawning it if needed.
    /// Returns IntPtr.Zero if it cannot be located.
    /// </summary>
    public static IntPtr GetOrCreateWorkerW()
    {
        var progman = FindWindow("Progman", null);
        if (progman == IntPtr.Zero) return IntPtr.Zero;

        // Ask Progman to spin up the WorkerW layer (two common wParam variants for robustness).
        SendMessageTimeout(progman, WM_SPAWN_WORKERW, new IntPtr(0), IntPtr.Zero, SMTO_NORMAL, 1000, out _);
        SendMessageTimeout(progman, WM_SPAWN_WORKERW, new IntPtr(0xD), new IntPtr(0x1), SMTO_NORMAL, 1000, out _);

        IntPtr workerW = IntPtr.Zero;

        EnumWindows((hWnd, _) =>
        {
            // The desktop icons live in a SHELLDLL_DefView hosted by one WorkerW (or by Progman).
            var defView = FindWindowEx(hWnd, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (defView != IntPtr.Zero)
            {
                // The wallpaper layer is the WorkerW that is the *next* sibling after this host.
                workerW = FindWindowEx(IntPtr.Zero, hWnd, "WorkerW", null);
            }
            return true;
        }, IntPtr.Zero);

        // Some Windows builds keep DefView under Progman itself; fall back to attaching to Progman.
        if (workerW == IntPtr.Zero)
        {
            var defViewUnderProgman = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
            if (defViewUnderProgman != IntPtr.Zero)
                return progman;
        }

        return workerW;
    }

    /// <summary>Re-parents a host window into the WorkerW layer and positions it over a screen rect.</summary>
    public static bool AttachHost(IntPtr host, IntPtr workerW, System.Drawing.Rectangle screenBounds)
    {
        if (host == IntPtr.Zero || workerW == IntPtr.Zero) return false;

        // Make the host a tool window that never steals focus.
        var ex = (long)GetWindowLongPtr(host, GWL_EXSTYLE);
        ex |= WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        SetWindowLongPtr(host, GWL_EXSTYLE, new IntPtr(ex));

        if (SetParent(host, workerW) == IntPtr.Zero) return false;

        // Child coordinates are relative to the parent's top-left.
        if (!GetWindowRect(workerW, out var wr)) return false;
        int x = screenBounds.Left - wr.Left;
        int y = screenBounds.Top - wr.Top;

        // Z-order is the whole game here:
        //  - When we attach to Progman, SHELLDLL_DefView (the icons) is a sibling. We must sit
        //    DIRECTLY BEHIND it: above the system wallpaper paint, below the icons. HWND_BOTTOM
        //    would drop us behind the wallpaper itself (invisible) — the Windows 11 24H2 trap.
        //  - When we attach to a dedicated wallpaper WorkerW (no DefView child), bottom is fine.
        var defView = FindWindowEx(workerW, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr insertAfter = defView != IntPtr.Zero ? defView : new IntPtr(1) /* HWND_BOTTOM */;

        SetWindowPos(host, insertAfter, x, y, screenBounds.Width, screenBounds.Height,
            SWP_NOACTIVATE | SWP_SHOWWINDOW);
        return true;
    }

    /// <summary>
    /// Re-asserts that the host sits directly behind the desktop icons (SHELLDLL_DefView),
    /// without moving/resizing it. Cheap enough to call on a timer so icons never get covered.
    /// </summary>
    public static void PlaceBelowIcons(IntPtr host, IntPtr parent)
    {
        if (host == IntPtr.Zero || parent == IntPtr.Zero) return;
        var defView = FindWindowEx(parent, IntPtr.Zero, "SHELLDLL_DefView", null);
        IntPtr after = defView != IntPtr.Zero ? defView : new IntPtr(1) /* HWND_BOTTOM */;
        SetWindowPos(host, after, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    }

    /// <summary>Screen-space bounds of a window (used to decide which monitors the layer covers).</summary>
    public static System.Drawing.Rectangle GetBounds(IntPtr hwnd)
    {
        if (hwnd != IntPtr.Zero && GetWindowRect(hwnd, out var r))
            return new System.Drawing.Rectangle(r.Left, r.Top, r.Width, r.Height);
        return System.Drawing.Rectangle.Empty;
    }

    /// <summary>Detaches a host window from the WorkerW layer (used on shutdown).</summary>
    public static void DetachHost(IntPtr host)
    {
        if (host != IntPtr.Zero)
            SetParent(host, IntPtr.Zero);
    }

    /// <summary>Best-effort class-name lookup, handy for diagnostics.</summary>
    public static string GetClass(IntPtr hWnd)
    {
        var sb = new StringBuilder(256);
        GetClassName(hWnd, sb, sb.Capacity);
        return sb.ToString();
    }
}
