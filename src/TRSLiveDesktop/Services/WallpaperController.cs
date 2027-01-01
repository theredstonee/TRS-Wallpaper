using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Interop;
using TRSLiveDesktop.Views;

namespace TRSLiveDesktop.Services;

public sealed class WallpaperController : IDisposable
{
    private const int MaxRecoveriesPerMinute = 3;
    private const int TransitionLead = 900;

    private sealed record Slot(MonitorInfo Monitor, WallpaperHostWindow Host);

    private readonly SettingsStore _settings;
    private readonly WallpaperLibrary _library;
    private readonly SystemStats _stats = new();
    private readonly AudioAnalyzer _audio = new();
    private readonly NowPlaying _song = new();
    private readonly List<Slot> _slots = new();
    private readonly HashSet<string> _reload = new();
    private readonly Queue<DateTime> _recoveries = new();
    private readonly DispatcherTimer _statsTimer;
    private readonly DispatcherTimer _watchTimer;
    private readonly DispatcherTimer _mouseTimer;
    private readonly Dispatcher _dispatcher = Dispatcher.CurrentDispatcher;

    private readonly long _epoch = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private IntPtr _layer;
    private Task? _syncing;
    private bool _syncAgain;
    private string? _demo;
    private bool _mismatchSeen;
    private bool _disposed;
    private System.Drawing.Point _lastMouse;
    private int _mouseTicks;

    public bool RuntimeMissing { get; private set; }
    public bool UiNeedsAudio { get; set; }
    public bool UiNeedsStats { get; set; }
    public bool UiNeedsMedia { get; set; }

    public event Action? Changed;
    public event Action<string>? LiveData;

    public WallpaperController(SettingsStore settings, WallpaperLibrary library)
    {
        _settings = settings;
        _library = library;

        _statsTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        _statsTimer.Tick += (_, _) => PushStats();
        _watchTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        _watchTimer.Tick += async (_, _) => await WatchAsync();
        _mouseTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(33) };
        _mouseTimer.Tick += (_, _) => PushMouse();
        _audio.Frame += PushAudio;
        _song.Changed += PushMedia;
        _audio.WantedOutput = settings.Current.AudioOutput;
    }

    public async Task StartAsync()
    {
        MigrateSingleMonitorSetting();
        SystemEvents.DisplaySettingsChanged += OnDisplayChanged;
        await SyncAsync();
        _watchTimer.Start();
    }

    private void MigrateSingleMonitorSetting()
    {
        var s = _settings.Current;
        if (s.ApplyToAllMonitors) return;
        foreach (var monitor in MonitorInfo.All().Where(m => !m.Primary)) s.Monitors[monitor.Key] = "";
        s.ApplyToAllMonitors = true;
        _settings.Save();
    }

    private void OnDisplayChanged(object? sender, EventArgs e) => _dispatcher.BeginInvoke(() => Changed?.Invoke());

    // Zuordnung
    public string? AssignedId(MonitorInfo monitor)
    {
        var s = _settings.Current;
        if (s.Stopped) return null;
        var id = s.Monitors.TryGetValue(monitor.Key, out var own) ? own : s.ActiveWallpaperId;
        return string.IsNullOrEmpty(id) ? null : id;
    }

    public Task ApplyAsync(string id, string? monitorKey = null)
    {
        var s = _settings.Current;
        if (s.Stopped)
        {
            s.Stopped = false;
            if (monitorKey is not null)
            {
                s.ActiveWallpaperId = null;
                s.Monitors.Clear();
            }
        }

        if (monitorKey is null)
        {
            s.ActiveWallpaperId = id;
            s.Monitors.Clear();
        }
        else s.Monitors[monitorKey] = id;

        _settings.Save();
        return SyncAsync();
    }

    public Task ClearAsync(string? monitorKey)
    {
        if (monitorKey is null) _settings.Current.Stopped = true;
        else _settings.Current.Monitors[monitorKey] = "";
        _settings.Save();
        return SyncAsync();
    }

    public Task ForgetAsync(string id)
    {
        var s = _settings.Current;
        foreach (var key in s.Monitors.Where(m => m.Value == id).Select(m => m.Key).ToList()) s.Monitors.Remove(key);
        if (s.ActiveWallpaperId == id) s.ActiveWallpaperId = _library.LoadAll().FirstOrDefault(w => w.Id != id)?.Id;
        _settings.Save();
        return SyncAsync();
    }

    public Task ShowTransitionAsync(string? style)
    {
        _demo = style ?? "";
        return SyncAsync();
    }

    public Task ControlSongAsync(SongAction action) => _song.ControlAsync(action);

    public Task ReloadAsync(string id)
    {
        _reload.Add(id);
        return SyncAsync();
    }

    // Panorama
    public JsonObject? SpanFor(MonitorInfo monitor)
    {
        if (AssignedId(monitor) is not { } id || _library.FindById(id)?.Span != true) return null;
        return monitor.AreaWithin(MonitorInfo.All().Where(m => AssignedId(m) == id).ToList(), _epoch);
    }

    private static JsonObject? SpanFor(MonitorInfo monitor, WallpaperManifest manifest, Dictionary<MonitorInfo, string> wanted, long epoch)
        => manifest.Span ? monitor.AreaWithin(wanted.Where(w => w.Value == manifest.Id).Select(w => w.Key).ToList(), epoch) : null;

    // Abgleich
    public Task SyncAsync()
    {
        _syncAgain = true;
        if (_syncing is null || _syncing.IsCompleted) _syncing = SyncLoopAsync();
        return _syncing;
    }

    private async Task SyncLoopAsync()
    {
        while (_syncAgain && !_disposed)
        {
            _syncAgain = false;
            try { await SyncOnceAsync(); }
            catch (Exception ex)
            {
                CloseWhere(_ => true);
                RuntimeMissing = ex is WebView2RuntimeNotFoundException;
                AppLog.Write("Aufbau", ex);
            }
        }
        UpdateTimers();
        Changed?.Invoke();
    }

    private async Task SyncOnceAsync()
    {
        var layer = TestMode.Active ? TestMode.Layer
            : WorkerWManager.IsAlive(_layer) ? _layer : WorkerWManager.GetOrCreateWorkerW();
        if (layer == IntPtr.Zero && !TestMode.Active) return;
        if (layer != _layer) CloseWhere(_ => true);
        _layer = layer;

        var wanted = WantedWallpapers();
        CloseWhere(slot => IsDead(slot) || !wanted.ContainsKey(slot.Monitor));

        var demo = _demo;
        _demo = null;
        var changes = new List<Task>();
        int seed = Random.Shared.Next(1, int.MaxValue);
        long begin = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + TransitionLead;
        bool Changes(MonitorInfo monitor, string id) => _slots.FirstOrDefault(s => s.Monitor == monitor) is { } slot && (slot.Host.Manifest?.Id != id || demo is not null);
        var stage = wanted.Where(w => _library.FindById(w.Value) is not null && Changes(w.Key, w.Value)).Select(w => w.Key).ToList();
        foreach (var (monitor, id) in wanted)
        {
            var manifest = _library.FindById(id);
            if (manifest is null) continue;

            var slot = _slots.FirstOrDefault(s => s.Monitor == monitor);
            var span = SpanFor(monitor, manifest, wanted, _epoch);
            if (slot is not null)
            {
                slot.Host.SetSpan(span, tell: slot.Host.Manifest?.Id == id);
                if (stage.Contains(monitor)) changes.Add(ChangeAsync(slot, manifest, demo, monitor.AreaWithin(stage, _epoch), seed, begin));
                else if (_reload.Contains(id)) slot.Host.LoadWallpaper(manifest, _settings.Current.Fps);
                continue;
            }

            AppLog.Info("Aufbau", $"Monitor {monitor.Number}: {id}");
            var bounds = TestMode.Active
                ? new System.Drawing.Rectangle(monitor.Bounds.X - 20000, monitor.Bounds.Y - 20000, monitor.Bounds.Width, monitor.Bounds.Height)
                : monitor.Bounds;
            var host = new WallpaperHostWindow(bounds);
            _slots.Add(new Slot(monitor, host));
            host.ContentLoaded += PushStats;
            host.ContentLoaded += () => { UpdateTimers(); RepeatMedia(); };
            host.Show();
            if (_layer != IntPtr.Zero) host.AttachToDesktop(_layer);
            await host.InitializeAsync();
            host.SetMuted(_settings.Current.Muted);
            host.SetSafeArea(monitor.SafeArea());
            host.SetSpan(span, tell: false);
            host.LoadWallpaper(manifest, _settings.Current.Fps);
            RuntimeMissing = false;
        }
        await Task.WhenAll(changes);
        _reload.Clear();
    }

    private Task ChangeAsync(Slot slot, WallpaperManifest next, string? demo, JsonObject stage, int seed, long begin)
    {
        AppLog.Info("Wechsel", $"Monitor {slot.Monitor.Number}: {next.Id}");
        var current = slot.Host.Manifest;
        // Fremde Seiten dürfen weder Liedtitel noch eigene Bilder sehen
        bool showOld = current is not null && (_library.IsTrusted(next) || (_library.IsBundled(current) && !current.Media));
        var style = demo is { Length: > 0 } ? demo : Transitions.Resolve(_settings.Current.Transition, current, next);
        return slot.Host.ChangeWallpaperAsync(next, _settings.Current.Fps, style, showOld, stage, seed, begin);
    }

    private Dictionary<MonitorInfo, string> WantedWallpapers()
    {
        // Nicht abgedeckte Monitore würden ein schwarzes Fenster zeigen
        var layer = WorkerWManager.GetBounds(_layer);
        return MonitorInfo.All()
            .Where(m => TestMode.Active || layer.Contains(m.Bounds.X + m.Bounds.Width / 2, m.Bounds.Y + m.Bounds.Height / 2))
            .Select(m => (Monitor: m, Id: AssignedId(m)))
            .Where(x => x.Id is not null)
            .ToDictionary(x => x.Monitor, x => x.Id!);
    }

    private static bool IsDead(Slot slot)
        => slot.Host.Broken || (!TestMode.Active && !WorkerWManager.IsAlive(slot.Host.Handle));

    private void CloseWhere(Func<Slot, bool> condition)
    {
        foreach (var slot in _slots.Where(condition).ToList())
        {
            slot.Host.Shutdown();
            _slots.Remove(slot);
        }
    }

    // Überwachung
    private async Task WatchAsync()
    {
        if (_syncing is { IsCompleted: false } || RuntimeMissing) return;

        bool layerLost = !TestMode.Active && !WorkerWManager.IsAlive(_layer);
        var wanted = layerLost ? new() : WantedWallpapers();
        bool mismatch = layerLost || _slots.Any(IsDead)
            || !wanted.Keys.ToHashSet().SetEquals(_slots.Select(s => s.Monitor));
        if (mismatch)
        {
            if (_mismatchSeen && MayRecover()) await SyncAsync();
            _mismatchSeen = true;
            return;
        }
        _mismatchSeen = false;

        foreach (var slot in _slots)
        {
            slot.Host.ReassertZOrder();
            slot.Host.SetSafeArea(slot.Monitor.SafeArea());
        }

        var covered = _settings.Current.PauseOnFullscreen ? FullscreenDetector.FindFullscreenMonitor() : null;
        foreach (var slot in _slots) slot.Host.SetPaused(covered is not null, slot.Monitor.Bounds == covered);
        UpdateTimers();
    }

    private bool MayRecover()
    {
        var now = DateTime.UtcNow;
        while (_recoveries.TryPeek(out var oldest) && now - oldest > TimeSpan.FromMinutes(1)) _recoveries.Dequeue();
        if (_recoveries.Count >= MaxRecoveriesPerMinute) return false;
        _recoveries.Enqueue(now);
        return true;
    }

    // Live Daten
    public void UpdateTimers()
    {
        var active = _slots.Where(s => !s.Host.Paused).Select(s => s.Host.Manifest).OfType<WallpaperManifest>().ToList();
        _statsTimer.IsEnabled = UiNeedsStats || active.Any(m => m.NeedsStats);
        _audio.Running = UiNeedsAudio || active.Any(m => m.Audio);
        _song.Running = UiNeedsMedia || active.Any(m => m.Media);
        _mouseTimer.IsEnabled = active.Any(m => m.Mouse);
    }

    private void Broadcast(string json, Func<WallpaperManifest, bool> wants)
    {
        foreach (var slot in _slots)
            if (!slot.Host.Paused && slot.Host.Manifest is { } manifest && wants(manifest)) slot.Host.Post(json);
    }

    private void PushStats()
    {
        if (!UiNeedsStats && !_slots.Any(s => s.Host.Manifest?.NeedsStats == true)) return;
        var json = JsonSerializer.Serialize(new { type = "stats", data = _stats.Read() });
        Broadcast(json, m => m.NeedsStats);
        if (UiNeedsStats) LiveData?.Invoke(json);
    }

    private void PushAudio(AudioFrame frame)
    {
        var json = JsonSerializer.Serialize(new { type = "audio", data = new { bands = frame.Bands, bass = frame.Bass, level = frame.Level } });
        Broadcast(json, m => m.Audio);
        if (UiNeedsAudio) LiveData?.Invoke(json);
    }

    private void PushMedia(string json)
    {
        Broadcast(json, m => m.Media && _library.IsTrusted(m));
        if (UiNeedsMedia) LiveData?.Invoke(json);
    }

    public void RepeatMedia()
    {
        if (_song.Running && _song.Current() is { } json) PushMedia(json);
    }

    private void PushMouse()
    {
        var mouse = System.Windows.Forms.Cursor.Position;
        bool moved = mouse != _lastMouse, remind = ++_mouseTicks % 15 == 0;
        if (!moved && !remind) return;
        _lastMouse = mouse;
        foreach (var slot in _slots)
        {
            if (slot.Host.Paused || slot.Host.Manifest?.Mouse != true || (!moved && !slot.Host.Manifest.Span)) continue;
            var b = slot.Monitor.Bounds;
            slot.Host.Post(JsonSerializer.Serialize(new
            {
                type = "mouse",
                x = (mouse.X - b.X) / (double)b.Width,
                y = (mouse.Y - b.Y) / (double)b.Height
            }));
        }
    }

    public void PushValues(string id, JsonObject values)
    {
        var json = new JsonObject { ["type"] = "props", ["values"] = values.DeepClone() }.ToJsonString();
        foreach (var slot in _slots)
            if (slot.Host.Manifest?.Id == id) slot.Host.Post(json);
    }

    public void SetFps(int fps)
    {
        _settings.Current.Fps = fps;
        _settings.Save();
        foreach (var slot in _slots) slot.Host.Post(JsonSerializer.Serialize(new { type = "config", fps }));
    }

    public void SetAudioOutput(string id)
    {
        _settings.Current.AudioOutput = id;
        _settings.Save();
        _audio.WantedOutput = id;
    }

    public void SetTransition(string transition)
    {
        _settings.Current.Transition = transition;
        _settings.Save();
    }

    public void SetMuted(bool muted)
    {
        _settings.Current.Muted = muted;
        _settings.Save();
        foreach (var slot in _slots) slot.Host.SetMuted(muted);
    }

    public void Dispose()
    {
        _disposed = true;
        SystemEvents.DisplaySettingsChanged -= OnDisplayChanged;
        _statsTimer.Stop();
        _watchTimer.Stop();
        _mouseTimer.Stop();
        _audio.Dispose();
        _song.Dispose();
        CloseWhere(_ => true);
        _stats.Dispose();
    }
}
