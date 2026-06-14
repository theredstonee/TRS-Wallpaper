using System.IO;

namespace TRSWallpaperEngine.Core;

/// <summary>Central place for the app's data locations.</summary>
public static class AppPaths
{
    public const string ProductName = "TRS Wallpaper";

    public static string DataDir { get; } = EnsureDir(Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), ProductName));

    public static string SettingsFile { get; } = Path.Combine(DataDir, "settings.json");

    public static string WebView2UserData { get; } = EnsureDir(Path.Combine(DataDir, "WebView2"));

    private static string EnsureDir(string path)
    {
        Directory.CreateDirectory(path);
        return path;
    }
}
