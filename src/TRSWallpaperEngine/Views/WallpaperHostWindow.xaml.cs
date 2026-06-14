using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using TRSWallpaperEngine.Core;
using TRSWallpaperEngine.Interop;

namespace TRSWallpaperEngine.Views;

/// <summary>
/// One borderless WebView2 window per monitor, re-parented behind the desktop icons.
/// Every wallpaper type renders through here as an HTML document.
/// </summary>
public partial class WallpaperHostWindow : Window
{
    private const string VirtualHost = "wallpaper.trs";
    private readonly System.Drawing.Rectangle _bounds;
    private bool _ready;
    private string? _mappedFolder;
    private IntPtr _workerW;

    public IntPtr Handle { get; private set; }

    public WallpaperHostWindow(System.Drawing.Rectangle bounds)
    {
        InitializeComponent();
        _bounds = bounds;

        // Position in device pixels; we are DPI-aware (PerMonitorV2) so use raw bounds.
        Left = bounds.Left;
        Top = bounds.Top;
        Width = bounds.Width;
        Height = bounds.Height;
    }

    public async Task InitializeAsync()
    {
        // Privacy: wallpapers render local content only, so cut off all of WebView2's
        // background networking (telemetry, component/SmartScreen pings, update checks).
        var options = new CoreWebView2EnvironmentOptions
        {
            AdditionalBrowserArguments =
                "--disable-background-networking --disable-component-update " +
                "--disable-features=msSmartScreenProtection,OptimizationGuideModelDownloading,EdgeShoppingAssistant"
        };

        var env = await CoreWebView2Environment.CreateAsync(
            browserExecutableFolder: null,
            userDataFolder: AppPaths.WebView2UserData,
            options: options);

        await Web.EnsureCoreWebView2Async(env);

        var s = Web.CoreWebView2.Settings;
        s.AreDefaultContextMenusEnabled = false;
        s.AreDevToolsEnabled = false;
        s.IsStatusBarEnabled = false;
        s.IsZoomControlEnabled = false;
        s.IsBuiltInErrorPageEnabled = false;
        s.IsSwipeNavigationEnabled = false;
        s.IsPasswordAutosaveEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false;

        Web.CoreWebView2.WebMessageReceived += (_, __) => { /* reserved for wallpaper -> host */ };

        _ready = true;
    }

    /// <summary>Attaches this window to the WorkerW layer so it sits under the icons.</summary>
    public void AttachToDesktop(IntPtr workerW)
    {
        _workerW = workerW;
        Handle = new WindowInteropHelper(this).EnsureHandle();
        WorkerWManager.AttachHost(Handle, workerW, _bounds);
    }

    /// <summary>Keeps the wallpaper directly behind the desktop icons (called on a timer).</summary>
    public void ReassertZOrder()
    {
        if (Handle != IntPtr.Zero && _workerW != IntPtr.Zero && Visibility == Visibility.Visible)
            WorkerWManager.PlaceBelowIcons(Handle, _workerW);
    }

    public void LoadWallpaper(WallpaperManifest manifest)
    {
        if (!_ready) return;

        // Re-map the virtual host to the new bundle folder, then navigate to its entry file.
        try
        {
            if (_mappedFolder is not null)
                Web.CoreWebView2.ClearVirtualHostNameToFolderMapping(VirtualHost);
        }
        catch { /* ignore */ }

        Web.CoreWebView2.SetVirtualHostNameToFolderMapping(
            VirtualHost, manifest.FolderPath, CoreWebView2HostResourceAccessKind.Allow);
        _mappedFolder = manifest.FolderPath;

        Web.CoreWebView2.Navigate($"https://{VirtualHost}/{manifest.File}");
    }

    public void SetMuted(bool muted)
    {
        if (!_ready) return;
        try { Web.CoreWebView2.IsMuted = muted; } catch { }
    }

    /// <summary>Hides/shows the wallpaper window so the original Windows wallpaper can show through.</summary>
    public void SetWallpaperVisible(bool visible)
        => Visibility = visible ? Visibility.Visible : Visibility.Hidden;

    /// <summary>Pushes a live stats snapshot to monitor-style wallpapers.</summary>
    public void PushStats(StatsSnapshot snap)
    {
        if (!_ready) return;
        try
        {
            var payload = JsonSerializer.Serialize(new { type = "stats", data = snap });
            Web.CoreWebView2.PostWebMessageAsJson(payload);
        }
        catch { }
    }

    /// <summary>Tells the wallpaper to pause/resume (e.g. when a fullscreen game is active).</summary>
    public void SetVisible(bool visible)
    {
        if (!_ready) return;
        try
        {
            var payload = JsonSerializer.Serialize(new { type = "visibility", visible });
            Web.CoreWebView2.PostWebMessageAsJson(payload);
            if (visible) Web.CoreWebView2.Resume();
            else _ = Web.CoreWebView2.TrySuspendAsync();
        }
        catch { }
    }

    public void Shutdown()
    {
        try { WorkerWManager.DetachHost(Handle); } catch { }
        try { Web.Dispose(); } catch { }
        Close();
    }
}
