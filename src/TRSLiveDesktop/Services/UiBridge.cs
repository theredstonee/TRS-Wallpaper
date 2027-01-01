using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Web.WebView2.Core;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Interop;
using TRSLiveDesktop.Views;

namespace TRSLiveDesktop.Services;

public sealed class UiBridge : IDisposable
{
    private const string Origin = "https://" + WebViewHub.AppHost + "/";
    private const int MaxSceneCharacters = 2_000_000;

    private readonly CoreWebView2 _core;
    private readonly ManagerWindow _window;
    private readonly Dictionary<string, Func<JsonObject, Task<JsonNode?>>> _commands;
    private readonly HashSet<string> _unpublished = new();
    private bool _editing;
    private IReadOnlyList<string> _droppedFiles = Array.Empty<string>();

    private static App App => App.Current;
    private static WallpaperLibrary Library => App.Library;
    private static WallpaperController Controller => App.Controller;

    public UiBridge(CoreWebView2 core, ManagerWindow window)
    {
        _core = core;
        _window = window;
        _commands = new()
        {
            ["state"] = _ => Result(State()),
            ["apply"] = async a => { await Controller.ApplyAsync(Find(a).Id, MonitorKey(a)); return null; },
            ["clear"] = async a => { await Controller.ClearAsync(MonitorKey(a)); return null; },
            ["setting"] = a => Result(ChangeSetting(a)),
            ["value"] = ChangeValue,
            ["resetValues"] = ResetValues,
            ["pickValueImage"] = PickValueImage,
            ["transitionFor"] = a => Result(SetTransitionFor(a)),
            ["transitionShow"] = async a => { await Controller.ShowTransitionAsync(StyleOrNull(a)); return null; },
            ["song"] = async a => { await Controller.ControlSongAsync(Enum.TryParse<SongAction>(Text(a, "action"), out var action) ? action : throw new InvalidOperationException("Unbekannter Befehl.")); return null; },
            ["rename"] = a => Result(Rename(a)),
            ["duplicate"] = a => Result(Library.Duplicate(Find(a))),
            ["delete"] = Delete,
            ["restore"] = _ => Result(Library.RestoreBundled()),
            ["reveal"] = a => Result(Reveal(a)),
            ["export"] = Export,
            ["import"] = Import,
            ["importDropped"] = _ => ImportFiles(_droppedFiles),
            ["sceneLoad"] = a => { _editing = true; return Result(LoadScene(a)); },
            ["sceneSave"] = a => Result(SaveScene(a)),
            ["scenePreview"] = async a => { var id = Find(a).Id; await PublishAsync(id); await PreviewRenderer.RenderAsync(Find(a)); return null; },
            ["sceneAsset"] = a => PickAssets(a),
            ["sceneDropped"] = a => AddAssets(a, _droppedFiles),
            ["live"] = a => Result(SetLive(a)),
            ["audioOutputs"] = _ => Result(new JsonArray(AudioAnalyzer.ListOutputs().Select(o => (JsonNode)new JsonObject { ["id"] = o.Id, ["name"] = o.Name }).ToArray()))
        };
        _core.WebMessageReceived += OnMessage;
        Controller.Changed += PushState;
        Controller.LiveData += Post;
    }

    private static Task<JsonNode?> Result(JsonNode? value) => Task.FromResult(value);

    private async void OnMessage(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!e.Source.StartsWith(Origin, StringComparison.Ordinal)) return;
        int call = 0;
        try
        {
            if (JsonNode.Parse(e.WebMessageAsJson) is not JsonObject message) return;
            call = message["call"]?.GetValue<int>() ?? 0;
            if (e.AdditionalObjects is { Count: > 0 } files)
                _droppedFiles = files.OfType<CoreWebView2File>().Select(f => f.Path).Where(File.Exists).ToList();

            var name = message["name"]?.GetValue<string>() ?? "";
            if (!_commands.TryGetValue(name, out var command)) throw new InvalidOperationException("Unbekannter Befehl.");
            var value = await command(message["args"] as JsonObject ?? new JsonObject());
            Post(new JsonObject { ["type"] = "reply", ["call"] = call, ["value"] = value }.ToJsonString());
        }
        catch (OperationCanceledException)
        {
            Post(new JsonObject { ["type"] = "reply", ["call"] = call, ["cancelled"] = true }.ToJsonString());
        }
        catch (Exception ex)
        {
            AppLog.Write("Oberfläche", ex);
            Post(new JsonObject { ["type"] = "reply", ["call"] = call, ["error"] = ex.Message }.ToJsonString());
        }
    }

    private void Post(string json)
    {
        try { _core.PostWebMessageAsJson(json); }
        catch (Exception ex) { AppLog.Write("Oberfläche", ex); }
    }

    public void PushState() => Post(new JsonObject { ["type"] = "state", ["value"] = State() }.ToJsonString());

    public void PushWindowVisible(bool visible)
    {
        Post(new JsonObject { ["type"] = "window", ["visible"] = visible }.ToJsonString());
        if (visible) return;
        Controller.UiNeedsAudio = Controller.UiNeedsStats = Controller.UiNeedsMedia = false;
        Controller.UpdateTimers();
    }

    private static string Text(JsonObject args, string key)
        => args[key]?.GetValue<string>() ?? throw new ArgumentException($"{key} fehlt.");

    private static WallpaperManifest Find(JsonObject args)
        => Library.FindById(Text(args, "id")) ?? throw new InvalidOperationException("Dieses Wallpaper gibt es nicht mehr.");

    private static string? MonitorKey(JsonObject args)
    {
        var key = args["monitor"]?.GetValue<string>();
        if (key is null) return null;
        return MonitorInfo.All().Any(m => m.Key == key) ? key : throw new InvalidOperationException("Dieser Monitor ist nicht mehr angeschlossen.");
    }

    // Zustand
    private static JsonObject State()
    {
        var s = App.Settings.Current;
        return new JsonObject
        {
            ["version"] = typeof(UiBridge).Assembly.GetName().Version?.ToString(3),
            ["settings"] = new JsonObject
            {
                ["fps"] = s.Fps, ["transition"] = s.Transition, ["audioOutput"] = s.AudioOutput, ["muted"] = s.Muted, ["pause"] = s.PauseOnFullscreen, ["autostart"] = AutostartManager.IsEnabled()
            },
            ["monitors"] = new JsonArray(MonitorInfo.All().Select(m => (JsonNode)new JsonObject
            {
                ["key"] = m.Key, ["number"] = m.Number, ["primary"] = m.Primary,
                ["x"] = m.Bounds.X, ["y"] = m.Bounds.Y, ["w"] = m.Bounds.Width, ["h"] = m.Bounds.Height,
                ["safe"] = m.SafeArea(), ["span"] = Controller.SpanFor(m), ["wallpaper"] = Controller.AssignedId(m)
            }).ToArray()),
            ["wallpapers"] = new JsonArray(Library.LoadAll().Select(Describe).ToArray())
        };
    }

    private static JsonNode Describe(WallpaperManifest m)
    {
        var folder = $"https://{WebViewHub.LibraryHost}/{Uri.EscapeDataString(m.Id)}/";
        var stamp = File.Exists(m.PreviewFullPath) ? File.GetLastWriteTimeUtc(m.PreviewFullPath).Ticks : 0;
        return new JsonObject
        {
            ["id"] = m.Id, ["title"] = m.Title, ["type"] = m.Type, ["description"] = m.Description, ["author"] = m.Author,
            ["tags"] = new JsonArray(m.Tags.Select(t => (JsonNode)t).ToArray()),
            ["folder"] = folder, ["url"] = folder + m.RelativeUrl(30),
            ["preview"] = stamp == 0 ? null : $"{folder}{Uri.EscapeDataString(m.Preview)}?{stamp}",
            ["audio"] = m.Audio, ["mouse"] = m.Mouse, ["media"] = m.Media && Library.IsTrusted(m), ["stats"] = m.NeedsStats, ["scene"] = m.IsCreatorScene,
            ["properties"] = JsonSerializer.SerializeToNode(m.Properties), ["values"] = m.EffectiveValues(),
            ["arrive"] = m.ArriveWith ?? "", ["leave"] = m.LeaveWith ?? "",
            ["changed"] = m.Values.Count > 0
        };
    }

    // Einstellungen
    private static JsonNode? ChangeSetting(JsonObject args)
    {
        var value = args["value"]!;
        switch (Text(args, "key"))
        {
            case "fps": Controller.SetFps(Math.Clamp(value.GetValue<int>(), 0, 240)); break;
            case "muted": Controller.SetMuted(value.GetValue<bool>()); App.UpdateTrayMuted(); break;
            case "transition":
                var transition = value.GetValue<string>();
                if (!Transitions.IsSetting(transition)) throw new InvalidOperationException("Unbekannter Übergang.");
                Controller.SetTransition(transition);
                break;
            case "audioOutput":
                var output = value.GetValue<string>();
                if (output.Length > 0 && AudioAnalyzer.ListOutputs().All(o => o.Id != output)) throw new InvalidOperationException("Dieser Ausgang ist nicht mehr da.");
                Controller.SetAudioOutput(output);
                break;
            case "pause": App.Settings.Current.PauseOnFullscreen = value.GetValue<bool>(); App.Settings.Save(); break;
            case "autostart": AutostartManager.Set(value.GetValue<bool>()); break;
            default: throw new InvalidOperationException("Unbekannte Einstellung.");
        }
        return null;
    }

    private static JsonNode? SetLive(JsonObject args)
    {
        Controller.UiNeedsAudio = args["audio"]?.GetValue<bool>() == true;
        Controller.UiNeedsStats = args["stats"]?.GetValue<bool>() == true;
        Controller.UiNeedsMedia = args["media"]?.GetValue<bool>() == true;
        Controller.UpdateTimers();
        if (Controller.UiNeedsMedia) Controller.RepeatMedia();
        return null;
    }

    // Anpassen
    private static Task<JsonNode?> ChangeValue(JsonObject args)
    {
        var manifest = Find(args);
        var key = Text(args, "key");
        if (manifest.Properties.All(p => p.Key != key)) throw new InvalidOperationException("Diese Eigenschaft gibt es nicht.");
        Library.Customizations.SetValue(manifest.Id, key, args["value"]);
        Controller.PushValues(manifest.Id, new JsonObject { [key] = args["value"]?.DeepClone() });
        return Result(null);
    }

    private static string? StyleOrNull(JsonObject args)
    {
        var style = args["style"]?.GetValue<string>();
        return string.IsNullOrEmpty(style) ? null : Transitions.IsStyle(style) ? style : throw new InvalidOperationException("Unbekannter Übergang.");
    }

    private static JsonNode? SetTransitionFor(JsonObject args)
    {
        Library.Customizations.SetTransition(Find(args).Id, args["leaving"]?.GetValue<bool>() == true, StyleOrNull(args));
        return null;
    }

    private static Task<JsonNode?> ResetValues(JsonObject args)
    {
        var id = Find(args).Id;
        Library.Customizations.ResetValues(id);
        var values = Library.FindById(id)!.EffectiveValues();
        Controller.PushValues(id, values);
        return Result(values.DeepClone());
    }

    private async Task<JsonNode?> PickValueImage(JsonObject args)
    {
        var manifest = Find(args);
        var file = _window.PickFiles("Bild wählen", ImageFilter, multiple: false)[0];
        var source = await Task.Run(() => WallpaperImporter.AddAsset(manifest.FolderPath, file));
        args["value"] = source;
        await ChangeValue(args);
        return source;
    }

    // Verwalten
    private static JsonNode? Rename(JsonObject args)
    {
        var title = Text(args, "title").Trim();
        if (title.Length is 0 or > 80) throw new ArgumentException("Der Name muss 1 bis 80 Zeichen lang sein.");
        Library.Customizations.SetTitle(Find(args).Id, title);
        return title;
    }

    private async Task<JsonNode?> Delete(JsonObject args)
    {
        var manifest = Find(args);
        await Controller.ForgetAsync(manifest.Id);
        await Task.Run(() => Library.Delete(manifest));
        PushState();
        return null;
    }

    private static JsonNode? Reveal(JsonObject args)
    {
        var folder = args["id"] is null ? Library.LibraryPath : Find(args).FolderPath;
        Process.Start(new ProcessStartInfo { FileName = folder, UseShellExecute = true });
        return null;
    }

    private async Task<JsonNode?> Export(JsonObject args)
    {
        var manifest = Find(args);
        var target = _window.PickSaveFile(manifest.Title, "TRS-Wallpaper|*" + WallpaperImporter.PackageExt);
        await Task.Run(() => WallpaperImporter.Export(manifest, target));
        return Path.GetFileName(target);
    }

    // Importieren
    private const string ImageFilter = "Bilder|*.gif;*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.apng";
    private const string MediaFilter = "Bilder und Videos|*.gif;*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.apng;*.mp4;*.webm;*.ogv;*.m4v";

    private async Task<JsonNode?> Import(JsonObject args)
    {
        if (Text(args, "kind") == "folder")
        {
            var folder = _window.PickFolder("Ordner mit der HTML-Seite wählen");
            return await FinishImport(new[] { await Task.Run(() => WallpaperImporter.ImportHtmlFolder(Library.LibraryPath, folder)) });
        }
        return await ImportFiles(_window.PickFiles("Dateien wählen",
            "Alle unterstützten Dateien|*.mp4;*.webm;*.ogg;*.ogv;*.m4v;*.gif;*.png;*.jpg;*.jpeg;*.webp;*.bmp;*.apng;*.html;*.htm;*.trswall", multiple: true));
    }

    private async Task<JsonNode?> ImportFiles(IReadOnlyList<string> files)
    {
        var ids = new List<string>();
        foreach (var file in files) ids.Add(await Task.Run(() => WallpaperImporter.ImportFile(Library.LibraryPath, file)));
        return await FinishImport(ids);
    }

    private async Task<JsonNode?> FinishImport(IReadOnlyCollection<string> ids)
    {
        PushState();
        foreach (var id in ids)
            if (Library.FindById(id) is { } manifest) await PreviewRenderer.RenderAsync(manifest);
        PushState();
        return new JsonArray(ids.Select(id => (JsonNode)id).ToArray());
    }

    // Ersteller
    private static JsonNode? LoadScene(JsonObject args)
    {
        var manifest = Find(args);
        if (!manifest.IsCreatorScene) throw new InvalidOperationException("Dieses Wallpaper wurde nicht im Ersteller gebaut.");
        return new JsonObject { ["title"] = manifest.Title, ["scene"] = JsonNode.Parse(File.ReadAllText(manifest.SceneFullPath)) };
    }

    private JsonNode? SaveScene(JsonObject args)
    {
        var title = Text(args, "title").Trim();
        if (title.Length is 0 or > 80) title = "Mein Wallpaper";
        if (args["scene"] is not JsonObject scene) throw new ArgumentException("scene fehlt.");
        if (scene.ToJsonString().Length > MaxSceneCharacters) throw new InvalidOperationException("Das Wallpaper ist zu groß.");
        RejectForeignSources(scene);

        string? id = null;
        if (args["id"] is not null)
        {
            var existing = Find(args);
            if (!existing.IsCreatorScene) throw new InvalidOperationException("Dieses Wallpaper wurde nicht im Ersteller gebaut.");
            id = existing.Id;
        }
        id = WallpaperImporter.SaveScene(Library.LibraryPath, id, title, (JsonObject)scene.DeepClone());
        Library.Customizations.SetTitle(id, title);
        _unpublished.Add(id);
        return id;
    }

    private Task PublishAsync(string id) => _unpublished.Remove(id) ? Controller.ReloadAsync(id) : Task.CompletedTask;

    public async Task FinishEditingAsync()
    {
        if (!_editing) return;
        PushWindowVisible(false);
        await Task.Delay(400);
        foreach (var id in _unpublished.ToList()) await PublishAsync(id);
    }

    private static void RejectForeignSources(JsonNode? node)
    {
        if (node is JsonArray array) foreach (var item in array) RejectForeignSources(item);
        if (node is not JsonObject obj) return;
        foreach (var (key, value) in obj)
        {
            if (key == "src" && value?.GetValue<string>() is { Length: > 0 } src && (!src.StartsWith("assets/") || src.Contains("..")))
                throw new InvalidOperationException("Ungültige Datei im Wallpaper.");
            RejectForeignSources(value);
        }
    }

    private Task<JsonNode?> PickAssets(JsonObject args)
    {
        bool imagesOnly = args["kind"]?.GetValue<string>() == "image";
        return AddAssets(args, _window.PickFiles("Datei wählen", imagesOnly ? ImageFilter : MediaFilter, multiple: true));
    }

    private static async Task<JsonNode?> AddAssets(JsonObject args, IReadOnlyList<string> files)
    {
        var folder = Find(args).FolderPath;
        var added = new JsonArray();
        foreach (var file in files)
        {
            var source = await Task.Run(() => WallpaperImporter.AddAsset(folder, file));
            bool video = WallpaperImporter.VideoExt.Contains(Path.GetExtension(file).ToLowerInvariant());
            added.Add(new JsonObject { ["src"] = source, ["kind"] = video ? "video" : "image", ["name"] = Path.GetFileNameWithoutExtension(file) });
        }
        return added;
    }

    public void Dispose()
    {
        Controller.Changed -= PushState;
        Controller.LiveData -= Post;
        Controller.UiNeedsAudio = Controller.UiNeedsStats = Controller.UiNeedsMedia = false;
        Controller.UpdateTimers();
    }
}
