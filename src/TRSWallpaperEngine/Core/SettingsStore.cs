using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TRSWallpaperEngine.Core;

public sealed class AppSettings
{
    [JsonPropertyName("activeWallpaperId")] public string? ActiveWallpaperId { get; set; }
    [JsonPropertyName("muted")] public bool Muted { get; set; } = true;
    [JsonPropertyName("volume")] public int Volume { get; set; } = 50;
    [JsonPropertyName("pauseOnFullscreen")] public bool PauseOnFullscreen { get; set; } = true;
    [JsonPropertyName("applyToAllMonitors")] public bool ApplyToAllMonitors { get; set; } = true;
    [JsonPropertyName("autostart")] public bool Autostart { get; set; } = true;
    [JsonPropertyName("fpsCap")] public int FpsCap { get; set; } = 60;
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
        }
        catch
        {
            Current = new AppSettings();
        }
    }

    public void Save()
    {
        try
        {
            File.WriteAllText(AppPaths.SettingsFile, JsonSerializer.Serialize(Current, JsonOpts));
        }
        catch { /* best-effort persistence */ }
    }
}
