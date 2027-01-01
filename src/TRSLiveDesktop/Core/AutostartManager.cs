using System.IO;
using Microsoft.Win32;

namespace TRSLiveDesktop.Core;

public static class AutostartManager
{
    private const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string ValueName = "TRSLiveDesktop";
    private static readonly string[] LegacyValueNames = { "TRSWallpaper", "TRSWallpaperEngine" };

    private static string Command => $"\"{Environment.ProcessPath}\" --silent";

    public static bool IsEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(RunKey, writable: false);
            return key?.GetValue(ValueName) is string;
        }
        catch { return false; }
    }

    public static void Set(bool enabled)
    {
        try
        {
            using var key = Registry.CurrentUser.CreateSubKey(RunKey);
            if (enabled) key.SetValue(ValueName, Command);
            else key.DeleteValue(ValueName, throwOnMissingValue: false);
        }
        catch (Exception ex) { AppLog.Write("Autostart", ex); }
    }

    public static void Repair()
    {
        try
        {
            using var key = Registry.CurrentUser.CreateSubKey(RunKey);
            bool legacy = false;
            foreach (var name in LegacyValueNames)
            {
                legacy |= key.GetValue(name) is string;
                key.DeleteValue(name, throwOnMissingValue: false);
            }

            var current = key.GetValue(ValueName) as string;
            bool broken = current is not null && !File.Exists(current.Split('"', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault());
            if (broken || (legacy && current is null)) key.SetValue(ValueName, Command);
        }
        catch (Exception ex) { AppLog.Write("Autostart", ex); }
    }
}
