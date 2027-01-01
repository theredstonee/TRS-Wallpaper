using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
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
    private string? _transition;

    public IntPtr Handle { get; private set; }
    public System.Drawing.Rectangle ScreenBounds => _bounds;
    public WallpaperManifest? Manifest { get; private set; }
    public JsonObject? SafeArea { get; private set; }
    public JsonObject? Span { get; private set; }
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
        await core.AddScriptToExecuteOnDocumentCreatedAsync(WebViewHub.TransitionScript);
        core.WebMessageReceived += (_, e) => SendTransition(e);
        core.NavigationCompleted += (_, _) => OnContentLoaded();
        core.ProcessFailed += (_, e) => OnProcessFailed(e);
        _ready = true;
    }

    private void OnContentLoaded()
    {
        if (Manifest?.Type.Equals("video", StringComparison.OrdinalIgnoreCase) == true)
            _ = Web.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('video').forEach(v => v.muted = false)");
        ContentLoaded?.Invoke();
        if (_paused) _ = PauseAfterFirstPaintAsync();
    }

    private async Task PauseAfterFirstPaintAsync()
    {
        await Task.Delay(700);
        if (_paused) PostVisibility();
    }

    private void SendTransition(CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (_transition is null || e.WebMessageAsJson != "\"transition\"") return;
        Post(_transition);
        _transition = null;
    }

    public async Task ChangeWallpaperAsync(WallpaperManifest manifest, int fps, string transition, bool showOld, JsonObject stage, int seed, long begin)
    {
        if (_ready && !_paused && !Broken && transition != "off")
        {
            string? image = showOld ? await CaptureOldAsync() : null;
            _transition = JsonSerializer.Serialize(new { type = "transition", style = transition, image, stage, seed, begin });
        }
        LoadWallpaper(manifest, fps);
    }

    private async Task<string?> CaptureOldAsync()
    {
        try
        {
            using var picture = new MemoryStream();
            await Web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Jpeg, picture).WaitAsync(TimeSpan.FromMilliseconds(1200));
            return Convert.ToBase64String(picture.ToArray());
        }
        catch (Exception ex)
        {
            AppLog.Write("Übergang", ex);
            return null;
        }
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
        if (core.IsSuspended) core.Resume();
        // Gleiche Adresse mit neuem Hash lädt nicht neu
        var address = $"https://{VirtualHost}/{manifest.RelativeUrl(fps, SafeArea, Span).Replace("#", $"&r={Environment.TickCount64}#")}" + (_transition is null ? "" : "&transition");
        if (!sameFolder)
        {
            if (_mapped) core.ClearVirtualHostNameToFolderMapping(VirtualHost);
            core.SetVirtualHostNameToFolderMapping(VirtualHost, manifest.FolderPath, CoreWebView2HostResourceAccessKind.Allow);
            _mapped = true;
        }
        core.Navigate(address);
    }

    public void SetSpan(JsonObject? span, bool tell)
    {
        if (JsonNode.DeepEquals(span, Span)) return;
        Span = span;
        if (tell) Post(new JsonObject { ["type"] = "span", ["data"] = span?.DeepClone() }.ToJsonString());
    }

    public void SetSafeArea(JsonObject area)
    {
        if (JsonNode.DeepEquals(area, SafeArea)) return;
        SafeArea = area;
        Post(new JsonObject { ["type"] = "safe", ["data"] = area.DeepClone() }.ToJsonString());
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
            if (!_covered && Web.CoreWebView2.IsSuspended) Web.CoreWebView2.Resume();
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
