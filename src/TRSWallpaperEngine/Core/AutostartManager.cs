using Microsoft.Win32;

namespace TRSWallpaperEngine.Core;

/// <summary>Manages the HKCU Run entry so the engine starts with Windows (silently, into tray).</summary>
public static class AutostartManager
{
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string ValueName = "TRSWallpaper";
    private const string LegacyValueName = "TRSWallpaperEngine"; // pre-rename entry to clean up

    private static string ExePath =>
        Environment.ProcessPath ?? System.Reflection.Assembly.GetEntryAssembly()?.Location ?? "";

    public static bool IsEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKey, writable: false);
            return key?.GetValue(ValueName) is string;
        }
        catch { return false; }
    }

    public static void Apply(bool enabled)
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKey, writable: true)
                            ?? Registry.CurrentUser.CreateSubKey(RunKey);
            if (key is null) return;

            // Always remove the old (pre-rename) entry so it can't autostart a stale exe.
            key.DeleteValue(LegacyValueName, throwOnMissingValue: false);

            if (enabled)
                key.SetValue(ValueName, $"\"{ExePath}\" --silent");
            else if (key.GetValue(ValueName) is not null)
                key.DeleteValue(ValueName, throwOnMissingValue: false);
        }
        catch { /* non-fatal */ }
    }
}
