using System.Windows;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Services;

namespace TRSLiveDesktop.Views;

public partial class ManagerWindow : Window
{
    private const string GlyphMaximize = "\uE922";
    private const string GlyphRestore = "\uE923";

    private UiBridge? _bridge;
    private bool _readyToClose;

    public ManagerWindow()
    {
        InitializeComponent();
        if (TestMode.Active)
        {
            WindowStartupLocation = WindowStartupLocation.Manual;
            Left = -40000;
            Top = -40000;
            ShowActivated = false;
            ShowInTaskbar = false;
        }
        Loaded += async (_, _) => await LoadInterfaceAsync();
        Closed += (_, _) =>
        {
            _bridge?.Dispose();
            Web.Dispose();
        };
    }

    private async Task LoadInterfaceAsync()
    {
        try
        {
            await Web.EnsureCoreWebView2Async(await WebViewHub.GetEnvironmentAsync());
            var core = Web.CoreWebView2;
            await WebViewHub.PrepareAsync(core);
            core.IsMuted = true;
            core.SetVirtualHostNameToFolderMapping(WebViewHub.AppHost, AppPaths.WebFolder, CoreWebView2HostResourceAccessKind.DenyCors);
            core.SetVirtualHostNameToFolderMapping(WebViewHub.LibraryHost, AppPaths.LibraryDir, CoreWebView2HostResourceAccessKind.Allow);
            core.NavigationStarting += (_, e) => e.Cancel = !e.Uri.StartsWith($"https://{WebViewHub.AppHost}/", StringComparison.Ordinal);
            core.ProcessFailed += (_, e) =>
            {
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited) Close();
                else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
            };
            _bridge = new UiBridge(core, this);
            core.Navigate($"https://{WebViewHub.AppHost}/index.html");
        }
        catch (Exception ex)
        {
            AppLog.Write("Oberfläche", ex);
            Web.Visibility = Visibility.Collapsed;
            Failure.Visibility = Visibility.Visible;
            FailureText.Text = ex is WebView2RuntimeNotFoundException
                ? "Es fehlt die Microsoft Edge WebView2 Runtime. Installiere sie von developer.microsoft.com/microsoft-edge/webview2 und starte die App neu."
                : "Versuch es noch einmal. Details stehen in " + AppPaths.LogFile;
        }
    }

    private void OnRetry(object sender, RoutedEventArgs e)
    {
        Close();
        App.Current.ShowManager();
    }

    // Dateiauswahl
    public string[] PickFiles(string title, string filter, bool multiple)
    {
        var dialog = new Microsoft.Win32.OpenFileDialog { Title = title, Filter = filter, Multiselect = multiple, CheckFileExists = true };
        return dialog.ShowDialog(this) == true ? dialog.FileNames : throw new OperationCanceledException();
    }

    public string PickFolder(string title)
    {
        var dialog = new Microsoft.Win32.OpenFolderDialog { Title = title };
        return dialog.ShowDialog(this) == true ? dialog.FolderName : throw new OperationCanceledException();
    }

    public string PickSaveFile(string name, string filter)
    {
        var safe = string.Concat(name.Split(System.IO.Path.GetInvalidFileNameChars()));
        var dialog = new Microsoft.Win32.SaveFileDialog { FileName = safe, Filter = filter };
        return dialog.ShowDialog(this) == true ? dialog.FileName : throw new OperationCanceledException();
    }

    // Fenster
    private void OnMinimize(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void OnMaximizeRestore(object sender, RoutedEventArgs e)
        => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;

    private void OnCloseToTray(object sender, RoutedEventArgs e) => Close();

    protected override async void OnClosing(System.ComponentModel.CancelEventArgs e)
    {
        base.OnClosing(e);
        if (_readyToClose || _bridge is null || App.Current.Dispatcher.HasShutdownStarted) return;
        e.Cancel = true;
        _readyToClose = true;
        Hide();
        try { await _bridge.FinishEditingAsync(); }
        catch (Exception ex) { AppLog.Write("Ersteller", ex); }
        Close();
    }

    protected override void OnStateChanged(EventArgs e)
    {
        base.OnStateChanged(e);
        bool max = WindowState == WindowState.Maximized;
        MaxBtn.Content = max ? GlyphRestore : GlyphMaximize;
        MaxBtn.ToolTip = max ? "Wiederherstellen" : "Maximieren";
        _bridge?.PushWindowVisible(WindowState != WindowState.Minimized);
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        ((HwndSource)PresentationSource.FromVisual(this)!).AddHook(WindowProc);
    }

    private static IntPtr WindowProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        const int WM_GETMINMAXINFO = 0x0024;
        if (msg == WM_GETMINMAXINFO)
        {
            WindowMaxFix.ApplyWorkArea(hwnd, lParam);
            handled = true;
        }
        return IntPtr.Zero;
    }

    public void SyncFromSettings() => _bridge?.PushState();
}
