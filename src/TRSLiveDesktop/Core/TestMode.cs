using System.IO;

namespace TRSLiveDesktop.Core;

public static class TestMode
{
#if DEBUG
    public static string? Profile { get; } = Environment.GetEnvironmentVariable("TRS_TEST_PROFILE");
    public static string? Player { get; } = Environment.GetEnvironmentVariable("TRS_TEST_PLAYER");
    public static IntPtr Layer { get; } = long.TryParse(Environment.GetEnvironmentVariable("TRS_TEST_LAYER"), out var layer) ? new IntPtr(layer) : IntPtr.Zero;
    public static string BrowserArguments { get; } = Environment.GetEnvironmentVariable("TRS_TEST_BROWSER_ARGS") ?? "";
#else
    public static string? Profile => null;
    public static string? Player => null;
    public static IntPtr Layer => IntPtr.Zero;
    public static string BrowserArguments => "";
#endif
    public static bool Active => Profile is not null;
    public static string NameSuffix => Profile is null ? "" : "_" + Path.GetFileName(Profile);
}
