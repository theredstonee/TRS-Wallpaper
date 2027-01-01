using System.Runtime.InteropServices;
using System.Text.Json.Nodes;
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

    public JsonObject AreaWithin(IReadOnlyCollection<MonitorInfo> group, long epoch)
    {
        var all = group.Select(m => m.Bounds).Aggregate(System.Drawing.Rectangle.Union);
        var anchor = (group.FirstOrDefault(m => m.Primary) ?? group.First()).Bounds;
        return new JsonObject
        {
            ["w"] = all.Width, ["h"] = all.Height, ["x"] = Bounds.X - all.X, ["y"] = Bounds.Y - all.Y, ["mw"] = Bounds.Width, ["mh"] = Bounds.Height,
            ["ax"] = anchor.X - all.X, ["ay"] = anchor.Y - all.Y, ["aw"] = anchor.Width, ["ah"] = anchor.Height, ["epoch"] = epoch
        };
    }

    public JsonObject SafeArea()
    {
        var work = Screen.AllScreens.FirstOrDefault(s => s.Bounds == Bounds)?.WorkingArea ?? Bounds;
        double Part(int pixels, int whole) => Math.Round(Math.Clamp(pixels / (double)whole, 0, .3), 4);
        return new JsonObject
        {
            ["top"] = Part(work.Top - Bounds.Top, Bounds.Height), ["bottom"] = Part(Bounds.Bottom - work.Bottom, Bounds.Height),
            ["left"] = Part(work.Left - Bounds.Left, Bounds.Width), ["right"] = Part(Bounds.Right - work.Right, Bounds.Width)
        };
    }

    private static string StableKey(string deviceName)
    {
        var info = new DISPLAY_DEVICE { cb = Marshal.SizeOf<DISPLAY_DEVICE>() };
        return EnumDisplayDevices(deviceName, 0, ref info, EDD_GET_DEVICE_INTERFACE_NAME) && info.DeviceID.Length > 0
            ? info.DeviceID
            : deviceName;
    }
}
