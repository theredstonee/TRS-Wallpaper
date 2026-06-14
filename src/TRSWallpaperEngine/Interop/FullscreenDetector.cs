using static TRSWallpaperEngine.Interop.NativeMethods;

namespace TRSWallpaperEngine.Interop;

/// <summary>Detects whether a foreground app is covering a monitor (game / video fullscreen).</summary>
public static class FullscreenDetector
{
    public static bool IsForegroundFullscreen()
    {
        var fg = GetForegroundWindow();
        if (fg == IntPtr.Zero) return false;

        // Ignore the desktop / shell itself.
        var cls = WorkerWManager.GetClass(fg);
        if (cls is "Progman" or "WorkerW" or "WindowsForms10.Window.8.app.0.") return false;

        if (IsIconic(fg) || !IsWindowVisible(fg)) return false;
        if (!GetWindowRect(fg, out var r)) return false;

        var screen = System.Windows.Forms.Screen.FromHandle(fg).Bounds;
        // Treat as fullscreen when the window covers (or exceeds) the whole monitor.
        return r.Left <= screen.Left && r.Top <= screen.Top
            && r.Right >= screen.Right && r.Bottom >= screen.Bottom;
    }
}
