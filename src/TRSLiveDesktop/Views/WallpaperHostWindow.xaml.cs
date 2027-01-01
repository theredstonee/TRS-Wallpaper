using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Interop;

namespace TRSLiveDesktop.Views;

public partial class WallpaperHostWindow : Window
{
    private const string VirtualHost = "wallpaper.trs";

    private readonly System.Drawing.Rectangle _bounds;
    private WallpaperManifest? _manifest;
    private IntPtr _layer;
    private bool _ready;
    private bool _mapped;
    private bool _paused;
    private bool _covered;

    public IntPtr Handle { get; private set; }
    public System.Drawing.Rectangle ScreenBounds => _bounds;

    public event Action? ContentLoaded;
    public event Action? BrowserExited;

    public WallpaperHostWindow(System.Drawing.Rectangle bounds)
    {
        InitializeComponent();
        _bounds = bounds;
        Left = bounds.Left;
        Top = bounds.Top;
        Width = bounds.Width;
        Height = bounds.Height;
    }

    public static Task<CoreWebView2Environment> CreateEnvironmentAsync()
        => CoreWebView2Environment.CreateAsync(
            browserExecutableFolder: null,
            userDataFolder: AppPaths.WebView2UserData,
            options: new CoreWebView2EnvironmentOptions
            {
                AdditionalBrowserArguments =
                    "--disable-background-networking --disable-component-update " +
                    "--autoplay-policy=no-user-gesture-required " +
                    "--disable-features=msSmartScreenProtection,OptimizationGuideModelDownloading,EdgeShoppingAssistant"
            });

    public async Task InitializeAsync(CoreWebView2Environment env)
    {
        await Web.EnsureCoreWebView2Async(env);

        var core = Web.CoreWebView2;
        var s = core.Settings;
        s.AreDefaultContextMenusEnabled = false;
        s.AreDevToolsEnabled = false;
        s.IsStatusBarEnabled = false;
        s.IsZoomControlEnabled = false;
        s.IsBuiltInErrorPageEnabled = false;
        s.IsSwipeNavigationEnabled = false;
        s.IsPasswordAutosaveEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false;
        s.AreDefaultScriptDialogsEnabled = false;

        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.DownloadStarting += (_, e) => e.Cancel = true;
        core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        core.NavigationCompleted += (_, _) => OnContentLoaded();
        core.ProcessFailed += (_, e) => OnProcessFailed(e);

        _ready = true;
    }

    private void OnContentLoaded()
    {
        if (_manifest?.Type.Equals("video", StringComparison.OrdinalIgnoreCase) == true)
            _ = Web.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('video').forEach(v => v.muted = false)");
        ContentLoaded?.Invoke();
        if (_paused) PostVisibility();
    }

    private void OnProcessFailed(CoreWebView2ProcessFailedEventArgs e)
    {
        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) BrowserExited?.Invoke();
        else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) Web.CoreWebView2.Reload();
    }

    public void AttachToDesktop(IntPtr layer)
    {
        _layer = layer;
        Handle = new WindowInteropHelper(this).EnsureHandle();
        WorkerWManager.AttachHost(Handle, layer, _bounds);
    }

    public void ReassertZOrder()
    {
        if (Handle != IntPtr.Zero) WorkerWManager.PlaceBelowIcons(Handle, _layer);
    }

    public void LoadWallpaper(WallpaperManifest manifest)
    {
        if (!_ready) return;
        _manifest = manifest;

        if (_mapped) Web.CoreWebView2.ClearVirtualHostNameToFolderMapping(VirtualHost);
        Web.CoreWebView2.SetVirtualHostNameToFolderMapping(
            VirtualHost, manifest.FolderPath, CoreWebView2HostResourceAccessKind.Allow);
        _mapped = true;

        var file = string.Join('/', manifest.File.Split('/', '\\').Select(Uri.EscapeDataString));
        Web.CoreWebView2.Navigate($"https://{VirtualHost}/{file}");
    }

    public void SetMuted(bool muted)
    {
        if (_ready) Web.CoreWebView2.IsMuted = muted;
    }

    public void PushStats(StatsSnapshot snap) => Post(new { type = "stats", data = snap });

    public async void SetPaused(bool paused, bool covered)
    {
        if (!_ready || (paused == _paused && covered == _covered)) return;
        _paused = paused;
        _covered = covered;

        try
        {
            if (!covered) Web.Visibility = Visibility.Visible;
            PostVisibility();
            if (!covered) return;

            // TrySuspendAsync wirft, solange das WebView sichtbar ist
            Web.Visibility = Visibility.Hidden;
            await Web.CoreWebView2.TrySuspendAsync();
        }
        catch (Exception ex) { AppLog.Write("Pause", ex); }
    }

    private void PostVisibility() => Post(new { type = "visibility", visible = !_paused });

    private void Post(object message)
    {
        if (!_ready) return;
        try { Web.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(message)); }
        catch (Exception ex) { AppLog.Write("Nachricht", ex); }
    }

    public void Shutdown()
    {
        _ready = false;
        ContentLoaded = null;
        BrowserExited = null;
        try { WorkerWManager.DetachHost(Handle); } catch { }
        try { Web.Dispose(); } catch { }
        try { Close(); } catch { }
    }
}
