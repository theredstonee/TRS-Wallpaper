using System.Windows.Forms;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Core;
using Microsoft.Win32;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Interop;
using TRSLiveDesktop.Views;

namespace TRSLiveDesktop.Services;

public sealed class WallpaperController : IDisposable
{
    private readonly SettingsStore _settings;
    private readonly WallpaperLibrary _library;
    private readonly SystemStats _stats = new();
    private readonly Dispatcher _dispatcher = Dispatcher.CurrentDispatcher;

    private readonly List<WallpaperHostWindow> _hosts = new();
    private readonly DispatcherTimer _statsTimer;
    private readonly DispatcherTimer _watchTimer;
    private readonly DispatcherTimer _displayTimer;

    private const int MaxRecoveriesPerMinute = 3;
    private readonly Queue<DateTime> _recoveries = new();

    private IntPtr _layer;
    private bool _building;
    private bool _rebuildRequested;
    private bool _disposed;
    private bool _allPaused;

    public WallpaperManifest? Active { get; private set; }
    public bool RuntimeMissing { get; private set; }

    public event Action? ActiveChanged;

    public WallpaperController(SettingsStore settings, WallpaperLibrary library)
    {
        _settings = settings;
        _library = library;

        _statsTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        _statsTimer.Tick += (_, _) => PushStats();

        _watchTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        _watchTimer.Tick += async (_, _) => await WatchAsync();

        _displayTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1.5) };
        _displayTimer.Tick += async (_, _) =>
        {
            _displayTimer.Stop();
            if (LayoutChanged()) await RecoverAsync("Monitore geändert");
        };
    }

    public async Task StartAsync()
    {
        SystemEvents.DisplaySettingsChanged += OnDisplayChanged;
        if (!_settings.Current.Stopped)
            Active = _library.FindById(_settings.Current.ActiveWallpaperId);
        await RebuildAsync("Start");
        _watchTimer.Start();
    }

    private void OnDisplayChanged(object? sender, EventArgs e)
        => _dispatcher.BeginInvoke(() =>
        {
            _displayTimer.Stop();
            _displayTimer.Start();
        });

    private bool LayoutChanged()
    {
        if (_building || Active is null) return false;
        var wanted = SelectScreens().Select(s => s.Bounds).ToHashSet();
        return !wanted.SetEquals(_hosts.Select(h => h.ScreenBounds));
    }

    private async Task RecoverAsync(string reason)
    {
        var now = DateTime.UtcNow;
        while (_recoveries.TryPeek(out var oldest) && now - oldest > TimeSpan.FromMinutes(1)) _recoveries.Dequeue();
        if (_recoveries.Count >= MaxRecoveriesPerMinute) return;
        _recoveries.Enqueue(now);
        await RebuildAsync(reason);
    }

    public async Task RebuildAsync(string reason)
    {
        AppLog.Info("Aufbau", reason);
        _rebuildRequested = true;
        if (_building) return;
        _building = true;
        try
        {
            while (_rebuildRequested && !_disposed)
            {
                _rebuildRequested = false;
                CloseHosts();
                if (Active is not null) await BuildHostsAsync();
            }
        }
        catch (Exception ex)
        {
            CloseHosts();
            RuntimeMissing = ex is WebView2RuntimeNotFoundException;
            AppLog.Write("Aufbau", ex);
        }
        finally { _building = false; }
        UpdateStatsTimer();
        ActiveChanged?.Invoke();
    }

    private async Task BuildHostsAsync()
    {
        _layer = WorkerWManager.GetOrCreateWorkerW();
        if (_layer == IntPtr.Zero) return;

        var env = await WallpaperHostWindow.CreateEnvironmentAsync();
        RuntimeMissing = false;

        foreach (var screen in SelectScreens())
        {
            if (_rebuildRequested || _disposed) return;
            var host = new WallpaperHostWindow(screen.Bounds);
            _hosts.Add(host);
            host.ContentLoaded += PushStats;
            host.BrowserExited += () => _dispatcher.BeginInvoke(async () => await RecoverAsync("Browser beendet"));
            host.Show();
            host.AttachToDesktop(_layer);
            await host.InitializeAsync(env);
            host.SetMuted(_settings.Current.Muted);
            if (Active is not null) host.LoadWallpaper(Active);
        }
    }

    private Screen[] SelectScreens()
    {
        var primary = Screen.PrimaryScreen ?? Screen.AllScreens[0];
        if (!_settings.Current.ApplyToAllMonitors) return new[] { primary };

        // Nicht abgedeckte Monitore würden ein schwarzes Fenster zeigen
        var layer = WorkerWManager.GetBounds(_layer);
        var covered = Screen.AllScreens.Where(s => layer.Contains(
            s.Bounds.X + s.Bounds.Width / 2, s.Bounds.Y + s.Bounds.Height / 2)).ToArray();
        return covered.Length > 0 ? covered : new[] { primary };
    }

    public async Task ApplyAsync(WallpaperManifest manifest)
    {
        Active = manifest;
        _settings.Current.ActiveWallpaperId = manifest.Id;
        _settings.Current.Stopped = false;
        _settings.Save();

        if (_building || _hosts.Count == 0)
        {
            await RebuildAsync("Wallpaper gewählt");
            return;
        }

        foreach (var host in _hosts) host.LoadWallpaper(manifest);
        UpdateStatsTimer();
        ActiveChanged?.Invoke();
    }

    public void SetMuted(bool muted)
    {
        _settings.Current.Muted = muted;
        _settings.Save();
        foreach (var host in _hosts) host.SetMuted(muted);
    }

    public async Task StopAsync()
    {
        Active = null;
        _settings.Current.Stopped = true;
        _settings.Save();
        await RebuildAsync("Gestoppt");
    }

    private void UpdateStatsTimer() => _statsTimer.IsEnabled = Active?.IsMonitor == true && _hosts.Count > 0;

    private void PushStats()
    {
        if (Active?.IsMonitor != true || _allPaused) return;
        var snap = _stats.Read();
        foreach (var host in _hosts) host.PushStats(snap);
    }

    private async Task WatchAsync()
    {
        if (_building || Active is null || RuntimeMissing) return;
        if (_hosts.Count == 0 || !WorkerWManager.IsAlive(_layer) || _hosts.Any(h => !WorkerWManager.IsAlive(h.Handle)))
        {
            await RecoverAsync("Desktop-Ebene verloren");
            return;
        }

        foreach (var host in _hosts) host.ReassertZOrder();

        var covered = _settings.Current.PauseOnFullscreen ? FullscreenDetector.FindFullscreenMonitor() : null;
        _allPaused = covered is not null;
        foreach (var host in _hosts) host.SetPaused(_allPaused, host.ScreenBounds == covered);
    }

    private void CloseHosts()
    {
        foreach (var host in _hosts) host.Shutdown();
        _hosts.Clear();
        _allPaused = false;
    }

    public void Dispose()
    {
        _disposed = true;
        SystemEvents.DisplaySettingsChanged -= OnDisplayChanged;
        _statsTimer.Stop();
        _watchTimer.Stop();
        _displayTimer.Stop();
        CloseHosts();
        _stats.Dispose();
    }
}
