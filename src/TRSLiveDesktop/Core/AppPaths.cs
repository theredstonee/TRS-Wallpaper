using System.IO;

namespace TRSLiveDesktop.Core;

public static class AppPaths
{
    public const string ProductName = "TRS Live Desktop";
    private const string LegacyProductName = "TRS Wallpaper";

    public static string DataDir { get; }
    public static string LibraryDir { get; }
    public static string SettingsFile { get; }
    public static string SeedStateFile { get; }
    public static string CustomizationsFile { get; }
    public static string LogFile { get; }
    public static string WebView2UserData { get; }

    static AppPaths()
    {
        var roaming = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        DataDir = TestMode.Profile ?? Path.Combine(roaming, ProductName);
        LibraryDir = Path.Combine(DataDir, "wallpapers");
        SettingsFile = Path.Combine(DataDir, "settings.json");
        SeedStateFile = Path.Combine(DataDir, "bundled.json");
        CustomizationsFile = Path.Combine(DataDir, "customizations.json");
        LogFile = Path.Combine(DataDir, "log.txt");
        WebView2UserData = Path.Combine(DataDir, "WebView2");

        Directory.CreateDirectory(DataDir);
        if (TestMode.Profile is null) MigrateLegacyData(Path.Combine(roaming, LegacyProductName));
        Directory.CreateDirectory(LibraryDir);
        Directory.CreateDirectory(WebView2UserData);
    }

    public static string WebFolder => Path.Combine(AppContext.BaseDirectory, "Web");

    private static void MigrateLegacyData(string legacyDir)
    {
        var legacySettings = Path.Combine(legacyDir, "settings.json");
        if (File.Exists(SettingsFile) || !File.Exists(legacySettings)) return;

        try
        {
            var legacyLibrary = Path.Combine(legacyDir, "wallpapers");
            if (Directory.Exists(legacyLibrary))
                FileTools.CopyDirectory(legacyLibrary, LibraryDir);
            File.Copy(legacySettings, SettingsFile);
        }
        catch (Exception ex)
        {
            AppLog.Write("Migration", ex, LogFile);
        }
    }
}
