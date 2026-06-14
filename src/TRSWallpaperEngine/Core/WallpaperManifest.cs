using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TRSWallpaperEngine.Core;

/// <summary>
/// One wallpaper bundle. A bundle is a folder containing a project.json and an
/// index.html entry point (every type ultimately renders through WebView2).
/// </summary>
public sealed class WallpaperManifest
{
    [JsonPropertyName("title")] public string Title { get; set; } = "Untitled";
    [JsonPropertyName("type")] public string Type { get; set; } = "scene";
    [JsonPropertyName("file")] public string File { get; set; } = "index.html";
    [JsonPropertyName("preview")] public string Preview { get; set; } = "preview.png";
    [JsonPropertyName("description")] public string Description { get; set; } = "";
    [JsonPropertyName("author")] public string Author { get; set; } = "TheRedStonee";
    [JsonPropertyName("tags")] public string[] Tags { get; set; } = Array.Empty<string>();

    /// <summary>True if this wallpaper wants live system stats pushed to it.</summary>
    [JsonPropertyName("liveStats")] public bool LiveStats { get; set; }

    // ---- Resolved at load time (not serialized) ----
    [JsonIgnore] public string Id { get; set; } = "";
    [JsonIgnore] public string FolderPath { get; set; } = "";

    [JsonIgnore] public string EntryFullPath => Path.Combine(FolderPath, File);
    [JsonIgnore] public string PreviewFullPath => Path.Combine(FolderPath, Preview);
    [JsonIgnore] public bool HasPreview => System.IO.File.Exists(PreviewFullPath);
    [JsonIgnore] public bool IsMonitor => Type.Equals("monitor", StringComparison.OrdinalIgnoreCase) || LiveStats;

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        ReadCommentHandling = JsonCommentHandling.Skip,
        AllowTrailingCommas = true
    };

    public static WallpaperManifest? Load(string folder)
    {
        var jsonPath = Path.Combine(folder, "project.json");
        if (!System.IO.File.Exists(jsonPath)) return null;
        try
        {
            var m = JsonSerializer.Deserialize<WallpaperManifest>(System.IO.File.ReadAllText(jsonPath), JsonOpts);
            if (m is null) return null;
            m.Id = new DirectoryInfo(folder).Name;
            m.FolderPath = folder;
            if (!System.IO.File.Exists(m.EntryFullPath)) return null;
            return m;
        }
        catch
        {
            return null;
        }
    }
}
