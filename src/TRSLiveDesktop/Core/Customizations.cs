using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.Json.Serialization;

namespace TRSLiveDesktop.Core;

public sealed class Customization
{
    [JsonPropertyName("title")] public string? Title { get; set; }
    [JsonPropertyName("arrive")] public string? Arrive { get; set; }
    [JsonPropertyName("leave")] public string? Leave { get; set; }
    [JsonPropertyName("values")] public JsonObject Values { get; set; } = new();
}

public sealed class CustomizationStore
{
    private readonly Dictionary<string, Customization> _items;

    public CustomizationStore()
    {
        _items = new(StringComparer.OrdinalIgnoreCase);
        try
        {
            if (!File.Exists(AppPaths.CustomizationsFile)) return;
            var saved = JsonSerializer.Deserialize<Dictionary<string, Customization>>(File.ReadAllText(AppPaths.CustomizationsFile));
            if (saved is not null) _items = new(saved, StringComparer.OrdinalIgnoreCase);
        }
        catch (Exception ex) { AppLog.Write("Anpassungen", ex); }
    }

    public void ApplyTo(WallpaperManifest manifest)
    {
        if (!_items.TryGetValue(manifest.Id, out var item)) return;
        if (!string.IsNullOrWhiteSpace(item.Title)) manifest.Title = item.Title;
        manifest.ArriveWith = item.Arrive;
        manifest.LeaveWith = item.Leave;
        manifest.Values = (JsonObject)item.Values.DeepClone();
    }

    public void SetTitle(string id, string title) => Change(id, item => item.Title = title);

    public void SetValue(string id, string key, JsonNode? value) => Change(id, item => item.Values[key] = value?.DeepClone());

    public void SetTransition(string id, bool leaving, string? style) => Change(id, item =>
    {
        if (leaving) item.Leave = style;
        else item.Arrive = style;
    });

    public void ResetValues(string id) => Change(id, item => item.Values = new());

    public void Copy(string from, string to)
    {
        if (!_items.TryGetValue(from, out var item)) return;
        _items[to] = new Customization { Arrive = item.Arrive, Leave = item.Leave, Values = (JsonObject)item.Values.DeepClone() };
        Save();
    }

    public void Remove(string id)
    {
        if (_items.Remove(id)) Save();
    }

    private void Change(string id, Action<Customization> change)
    {
        if (!_items.TryGetValue(id, out var item)) _items[id] = item = new Customization();
        change(item);
        Save();
    }

    private void Save()
    {
        try { FileTools.WriteAtomic(AppPaths.CustomizationsFile, JsonSerializer.Serialize(_items)); }
        catch (Exception ex) { AppLog.Write("Anpassungen", ex); }
    }
}
