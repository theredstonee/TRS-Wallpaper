using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TRSLiveDesktop.Core;

public sealed class AppSettings
{
    public const int CurrentVersion = 2;

    [JsonPropertyName("version")] public int Version { get; set; }
    [JsonPropertyName("activeWallpaperId")] public string? ActiveWallpaperId { get; set; }
    [JsonPropertyName("stopped")] public bool Stopped { get; set; }
    [JsonPropertyName("muted")] public bool Muted { get; set; } = true;
    [JsonPropertyName("pauseOnFullscreen")] public bool PauseOnFullscreen { get; set; } = true;
    [JsonPropertyName("applyToAllMonitors")] public bool ApplyToAllMonitors { get; set; } = true;
    [JsonPropertyName("monitors")] public Dictionary<string, string> Monitors { get; set; } = new();
    [JsonPropertyName("transition")] public string Transition { get; set; } = "match";
    [JsonPropertyName("audioOutput")] public string AudioOutput { get; set; } = "";
    [JsonPropertyName("fps")] public int Fps { get; set; } = 60;
}

public sealed class SettingsStore
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true
    };

    public AppSettings Current { get; private set; } = new();

    public SettingsStore() => Load();

    public void Load()
    {
        try
        {
            if (File.Exists(AppPaths.SettingsFile))
                Current = JsonSerializer.Deserialize<AppSettings>(File.ReadAllText(AppPaths.SettingsFile), JsonOpts) ?? new();
            Upgrade();
        }
        catch (Exception ex)
        {
            AppLog.Write("Einstellungen", ex);
            Current = new AppSettings();
        }
    }

    private void Upgrade()
    {
        if (Current.Version >= AppSettings.CurrentVersion) return;
        if (Current.Transition == "shatter") Current.Transition = "match";
        Current.Version = AppSettings.CurrentVersion;
        if (File.Exists(AppPaths.SettingsFile)) Save();
    }

    public void Save()
    {
        try { FileTools.WriteAtomic(AppPaths.SettingsFile, JsonSerializer.Serialize(Current, JsonOpts)); }
        catch (Exception ex) { AppLog.Write("Einstellungen", ex); }
    }
}
