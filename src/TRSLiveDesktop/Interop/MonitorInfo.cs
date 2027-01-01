using System.Runtime.InteropServices;
using System.Windows.Forms;
using static TRSLiveDesktop.Interop.NativeMethods;

namespace TRSLiveDesktop.Interop;

public sealed record MonitorInfo(string Key, int Number, System.Drawing.Rectangle Bounds, bool Primary)
{
    public static IReadOnlyList<MonitorInfo> All()
        => Screen.AllScreens
            .OrderByDescending(s => s.Primary).ThenBy(s => s.Bounds.X).ThenBy(s => s.Bounds.Y)
            .Select((s, i) => new MonitorInfo(StableKey(s.DeviceName), i + 1, s.Bounds, s.Primary))
            .ToList();

    private static string StableKey(string deviceName)
    {
        var info = new DISPLAY_DEVICE { cb = Marshal.SizeOf<DISPLAY_DEVICE>() };
        return EnumDisplayDevices(deviceName, 0, ref info, EDD_GET_DEVICE_INTERFACE_NAME) && info.DeviceID.Length > 0
            ? info.DeviceID
            : deviceName;
    }
}
