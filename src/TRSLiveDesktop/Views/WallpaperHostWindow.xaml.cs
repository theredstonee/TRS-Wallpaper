using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Interop;
using TRSLiveDesktop.Services;

namespace TRSLiveDesktop.Views;

public partial class WallpaperHostWindow : Window
{
    private const string VirtualHost = "wallpaper.trs";

    private readonly System.Drawing.Rectangle _bounds;
    private IntPtr _layer;
    private bool _ready;
    private bool _mapped;
    private bool _paused;
    private bool _covered;

    public IntPtr Handle { get; private set; }
    public System.Drawing.Rectangle ScreenBounds => _bounds;
    public WallpaperManifest? Manifest { get; private set; }
    public bool Broken { get; private set; }
    public bool Paused => _paused;

    public event Action? ContentLoaded;

    public WallpaperHostWindow(System.Drawing.Rectangle bounds)
    {
        InitializeComponent();
        _bounds = bounds;
        Left = bounds.Left;
        Top = bounds.Top;
        Width = bounds.Width;
        Height = bounds.Height;
    }

    public async Task InitializeAsync()
    {
        await Web.EnsureCoreWebView2Async(await WebViewHub.GetEnvironmentAsync());
        var core = Web.CoreWebView2;
        await WebViewHub.PrepareAsync(core);
        core.NavigationCompleted += (_, _) => OnContentLoaded();
        core.ProcessFailed += (_, e) => OnProcessFailed(e);
        _ready = true;
    }

    private void OnContentLoaded()
    {
        if (Manifest?.Type.Equals("video", StringComparison.OrdinalIgnoreCase) == true)
            _ = Web.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('video').forEach(v => v.muted = false)");
        ContentLoaded?.Invoke();
        if (_paused) PostVisibility();
    }

    private void OnProcessFailed(CoreWebView2ProcessFailedEventArgs e)
    {
        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) Broken = true;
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

    public void LoadWallpaper(WallpaperManifest manifest, int fps)
    {
        if (!_ready) return;
        bool sameFolder = Manifest?.FolderPath == manifest.FolderPath;
        Manifest = manifest;

        var core = Web.CoreWebView2;
        if (!sameFolder)
        {
            if (_mapped) core.ClearVirtualHostNameToFolderMapping(VirtualHost);
            core.SetVirtualHostNameToFolderMapping(VirtualHost, manifest.FolderPath, CoreWebView2HostResourceAccessKind.Allow);
            _mapped = true;
            core.Navigate($"https://{VirtualHost}/{manifest.RelativeUrl(fps)}");
            return;
        }

        // Gleiche Adresse mit neuem Hash lädt nicht neu
        core.Navigate($"https://{VirtualHost}/{manifest.RelativeUrl(fps).Replace("#", $"&r={Environment.TickCount64}#")}");
    }

    public void SetMuted(bool muted)
    {
        if (_ready) Web.CoreWebView2.IsMuted = muted;
    }

    public void Post(string json)
    {
        if (!_ready || Broken) return;
        try { Web.CoreWebView2.PostWebMessageAsJson(json); }
        catch (Exception ex) { AppLog.Write("Nachricht", ex); }
    }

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

    private void PostVisibility() => Post(JsonSerializer.Serialize(new { type = "visibility", visible = !_paused }));

    public async Task CaptureAsync(Stream target)
        => await Web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, target);

    public void Shutdown()
    {
        _ready = false;
        ContentLoaded = null;
        try { WorkerWManager.DetachHost(Handle); } catch { }
        try { Web.Dispose(); } catch { }
        try { Close(); } catch { }
    }
}
