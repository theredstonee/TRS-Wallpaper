using System.Windows.Forms;
using System.Windows.Threading;
using TRSWallpaperEngine.Core;
using TRSWallpaperEngine.Interop;
using TRSWallpaperEngine.Views;

namespace TRSWallpaperEngine.Services;

/// <summary>
/// Owns the wallpaper host windows (one per monitor), applies wallpapers,
/// streams live system stats and pauses playback under fullscreen apps.
/// </summary>
public sealed class WallpaperController : IDisposable
{
    private readonly SettingsStore _settings;
    private readonly WallpaperLibrary _library;
    private readonly SystemStats _stats = new();

    private readonly List<WallpaperHostWindow> _hosts = new();
    private readonly DispatcherTimer _statsTimer;
    private readonly DispatcherTimer _watchTimer;

    private IntPtr _workerW;
    private bool _statsActive;
    private bool _paused;

    public WallpaperManifest? Active { get; private set; }

    public WallpaperController(SettingsStore settings, WallpaperLibrary library)
    {
        _settings = settings;
        _library = library;

        _statsTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        _statsTimer.Tick += (_, __) => PushStats();

        _watchTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(2) };
        _watchTimer.Tick += (_, __) => CheckFullscreen();
    }

    public async Task StartAsync()
    {
        _workerW = WorkerWManager.GetOrCreateWorkerW();

        // No desktop layer found → don't paint a black fullscreen window. The app/UI still works.
        if (_workerW == IntPtr.Zero)
            return;

        // Only host monitors the desktop layer actually covers. On Windows 11 24H2 the layer
        // is often just Progman (primary monitor); hosting a secondary there would leave a
        // black window covering that screen + its taskbar.
        var layerBounds = WorkerWManager.GetBounds(_workerW);

        var candidates = _settings.Current.ApplyToAllMonitors
            ? Screen.AllScreens
            : new[] { Screen.PrimaryScreen! };

        var screens = candidates.Where(s =>
        {
            if (layerBounds.IsEmpty) return s.Primary;
            var center = new System.Drawing.Point(s.Bounds.X + s.Bounds.Width / 2, s.Bounds.Y + s.Bounds.Height / 2);
            return layerBounds.Contains(center);
        }).ToArray();

        if (screens.Length == 0)
            screens = new[] { Screen.PrimaryScreen! };

        foreach (var screen in screens)
        {
            var host = new WallpaperHostWindow(screen.Bounds);
            host.Show();
            // Re-parent behind the icons IMMEDIATELY (before the slow WebView2 init), so the
            // black host window is never visible on top of the desktop or taskbar.
            host.AttachToDesktop(_workerW);
            await host.InitializeAsync();
            host.SetMuted(_settings.Current.Muted);
            _hosts.Add(host);
        }

        _watchTimer.Start();

        var last = _library.FindById(_settings.Current.ActiveWallpaperId);
        if (last is not null)
            Apply(last);
    }

    public void Apply(WallpaperManifest manifest)
    {
        Active = manifest;
        _settings.Current.ActiveWallpaperId = manifest.Id;
        _settings.Save();

        foreach (var host in _hosts)
        {
            host.SetWallpaperVisible(true); // in case it was stopped/hidden
            host.LoadWallpaper(manifest);
        }

        // Live stats only run for monitor-style wallpapers.
        if (manifest.IsMonitor)
        {
            _statsActive = true;
            PushStats();             // immediate first frame
            _statsTimer.Start();
        }
        else
        {
            _statsActive = false;
            _statsTimer.Stop();
        }
    }

    public void SetMuted(bool muted)
    {
        _settings.Current.Muted = muted;
        _settings.Save();
        foreach (var host in _hosts)
            host.SetMuted(muted);
    }

    /// <summary>Stops playback and reveals the original Windows wallpaper.</summary>
    public void Stop()
    {
        Active = null;
        _settings.Current.ActiveWallpaperId = null;
        _settings.Save();
        _statsActive = false;
        _statsTimer.Stop();
        foreach (var host in _hosts)
            host.SetWallpaperVisible(false);
    }

    private void PushStats()
    {
        if (!_statsActive || _paused) return;
        var snap = _stats.Read();
        foreach (var host in _hosts)
            host.PushStats(snap);
    }

    private void CheckFullscreen()
    {
        // Keep the wallpaper pinned behind the icons (some shell actions reset the z-order).
        foreach (var host in _hosts)
            host.ReassertZOrder();

        if (!_settings.Current.PauseOnFullscreen) return;

        bool shouldPause = FullscreenDetector.IsForegroundFullscreen();
        if (shouldPause == _paused) return;

        _paused = shouldPause;
        foreach (var host in _hosts)
            host.SetVisible(!_paused);
    }

    public void Dispose()
    {
        _statsTimer.Stop();
        _watchTimer.Stop();
        foreach (var host in _hosts)
            host.Shutdown();
        _hosts.Clear();
        _stats.Dispose();
    }
}
