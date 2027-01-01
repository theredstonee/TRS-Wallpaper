using static TRSLiveDesktop.Interop.NativeMethods;

namespace TRSLiveDesktop.Interop;

public static class FullscreenDetector
{
    public static System.Drawing.Rectangle? FindFullscreenMonitor()
    {
        var fg = GetForegroundWindow();
        if (fg == IntPtr.Zero || WorkerWManager.GetClass(fg) is "Progman" or "WorkerW") return null;
        if (IsIconic(fg) || !IsWindowVisible(fg) || !GetWindowRect(fg, out var r)) return null;

        var screen = System.Windows.Forms.Screen.FromHandle(fg).Bounds;
        bool covers = r.Left <= screen.Left && r.Top <= screen.Top
            && r.Right >= screen.Right && r.Bottom >= screen.Bottom;
        return covers ? screen : null;
    }
}
