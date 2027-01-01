using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;

namespace TRSLiveDesktop.Core;

public sealed class WallpaperProperty
{
    [JsonPropertyName("key")] public string Key { get; set; } = "";
    [JsonPropertyName("label")] public string Label { get; set; } = "";
    [JsonPropertyName("type")] public string Type { get; set; } = "text";
    [JsonPropertyName("value")] public JsonNode? Value { get; set; }
    [JsonPropertyName("min")] public double? Min { get; set; }
    [JsonPropertyName("max")] public double? Max { get; set; }
    [JsonPropertyName("step")] public double? Step { get; set; }
    [JsonPropertyName("unit")] public string? Unit { get; set; }
    [JsonPropertyName("options")] public JsonObject? Options { get; set; }
}

public sealed class WallpaperManifest
{
    [JsonPropertyName("title")] public string Title { get; set; } = "Ohne Namen";
    [JsonPropertyName("type")] public string Type { get; set; } = "scene";
    [JsonPropertyName("file")] public string File { get; set; } = "index.html";
    [JsonPropertyName("preview")] public string Preview { get; set; } = "preview.png";
    [JsonPropertyName("description")] public string Description { get; set; } = "";
    [JsonPropertyName("author")] public string Author { get; set; } = "";
    [JsonPropertyName("tags")] public string[] Tags { get; set; } = Array.Empty<string>();
    [JsonPropertyName("liveStats")] public bool LiveStats { get; set; }
    [JsonPropertyName("audio")] public bool Audio { get; set; }
    [JsonPropertyName("media")] public bool Media { get; set; }
    [JsonPropertyName("span")] public bool Span { get; set; }
    [JsonPropertyName("transition")] public string? Transition { get; set; }
    [JsonPropertyName("mouse")] public bool Mouse { get; set; }
    [JsonPropertyName("properties")] public List<WallpaperProperty> Properties { get; set; } = new();

    [JsonIgnore] public string Id { get; set; } = "";
    [JsonIgnore] public string FolderPath { get; set; } = "";
    [JsonIgnore] public JsonObject Values { get; set; } = new();
    [JsonIgnore] public string? ArriveWith { get; set; }
    [JsonIgnore] public string? LeaveWith { get; set; }

    [JsonIgnore] public string EntryFullPath => Path.Combine(FolderPath, File);
    [JsonIgnore] public string PreviewFullPath => Path.Combine(FolderPath, Preview);
    [JsonIgnore] public string SceneFullPath => Path.Combine(FolderPath, "scene.json");
    [JsonIgnore] public bool IsCreatorScene => System.IO.File.Exists(SceneFullPath);
    [JsonIgnore] public bool NeedsStats => LiveStats || Type.Equals("monitor", StringComparison.OrdinalIgnoreCase);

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
            if (!FileTools.IsInside(folder, m.EntryFullPath) || !System.IO.File.Exists(m.EntryFullPath)) return null;
            if (!FileTools.IsInside(folder, m.PreviewFullPath)) m.Preview = "preview.png";
            return m;
        }
        catch (Exception ex)
        {
            AppLog.Write("Wallpaper " + Path.GetFileName(folder), ex);
            return null;
        }
    }

    public JsonObject EffectiveValues()
    {
        var values = new JsonObject();
        foreach (var property in Properties)
            values[property.Key] = (Values[property.Key] ?? property.Value)?.DeepClone();
        return values;
    }

    public string RelativeUrl(int fps, JsonObject? safe = null, JsonObject? span = null)
    {
        var file = string.Join('/', File.Split('/', '\\').Select(Uri.EscapeDataString));
        var start = new JsonObject { ["fps"] = fps, ["props"] = EffectiveValues(), ["safe"] = safe?.DeepClone(), ["span"] = span?.DeepClone() };
        var changed = new DirectoryInfo(FolderPath).EnumerateFiles().Select(f => f.LastWriteTimeUtc.Ticks).DefaultIfEmpty().Max();
        return $"{file}?w={Uri.EscapeDataString(Id)}&v={changed:x}#trs={Uri.EscapeDataString(start.ToJsonString())}";
    }
}
