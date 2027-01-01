using System.Windows;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Services;
using TRSLiveDesktop.Views;

namespace TRSLiveDesktop;

public partial class App : Application
{
    private static readonly string MutexName = "TRSLiveDesktop_SingleInstance" + TestMode.NameSuffix;
    private static readonly string ShowEventName = "TRSLiveDesktop_ShowWindow" + TestMode.NameSuffix;

    private Mutex? _singleInstance;
    private EventWaitHandle? _showEvent;
    private TrayService? _tray;
    private ManagerWindow? _manager;

    public SettingsStore Settings { get; private set; } = null!;
    public WallpaperLibrary Library { get; private set; } = null!;
    public WallpaperController Controller { get; private set; } = null!;

    public static new App Current => (App)Application.Current;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        bool silent = e.Args.Contains("--silent", StringComparer.OrdinalIgnoreCase);

        _showEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ShowEventName);
        _singleInstance = new Mutex(initiallyOwned: false, MutexName, out bool isFirst);
        if (!isFirst)
        {
            if (!silent) _showEvent.Set();
            Shutdown();
            return;
        }
        ThreadPool.RegisterWaitForSingleObject(_showEvent,
            (_, _) => Dispatcher.BeginInvoke(ShowManager), null, Timeout.Infinite, executeOnlyOnce: false);

        TaskScheduler.UnobservedTaskException += (_, args) =>
        {
            AppLog.Write("Task", args.Exception);
            args.SetObserved();
        };
        DispatcherUnhandledException += (_, args) =>
        {
            AppLog.Write("Oberfläche", args.Exception);
            args.Handled = true;
        };

        Settings = new SettingsStore();
        Library = new WallpaperLibrary();
        if (!TestMode.Active) AutostartManager.Repair();
        ChooseDefaultWallpaper();

        Controller = new WallpaperController(Settings, Library);
        _tray = new TrayService(onOpen: ShowManager, onMuteToggle: ToggleMute, onSong: ControlSong, onExit: ExitApp);
        _tray.UpdateMuted(Settings.Current.Muted);

        if (!silent) ShowManager();
        await Controller.StartAsync();
#if DEBUG
        if (e.Args.Contains("--render-previews"))
        {
            var only = Environment.GetEnvironmentVariable("TRS_TEST_ONLY")?.Split(',');
            foreach (var manifest in Library.LoadAll().Where(m => only is null || only.Contains(m.Id))) await PreviewRenderer.RenderAsync(manifest);
            ExitApp();
            return;
        }
#endif

        if (Controller.RuntimeMissing)
            MessageBox.Show(
                "Die Microsoft Edge WebView2 Runtime fehlt. Ohne sie können keine Wallpaper angezeigt werden.\n\n" +
                "Kostenlos bei Microsoft: https://developer.microsoft.com/microsoft-edge/webview2/",
                AppPaths.ProductName, MessageBoxButton.OK, MessageBoxImage.Warning);
    }

    private void ChooseDefaultWallpaper()
    {
        var current = Settings.Current;
        if (current.Stopped || Library.FindById(current.ActiveWallpaperId) is not null || current.Monitors.Count > 0) return;
        current.ActiveWallpaperId = (Library.FindById("trs-monitor") ?? Library.LoadAll().FirstOrDefault())?.Id;
        Settings.Save();
    }

    public void ShowManager()
    {
        if (_manager is { IsVisible: false }) _manager = null;
        if (_manager is null)
        {
            _manager = new ManagerWindow();
            var opened = _manager;
            opened.Closed += (_, _) => { if (_manager == opened) _manager = null; };
            _manager.Show();
        }
        if (_manager.WindowState == WindowState.Minimized) _manager.WindowState = WindowState.Normal;
        _manager.Activate();
    }

    private void ToggleMute()
    {
        bool muted = !Settings.Current.Muted;
        Controller.SetMuted(muted);
        _tray?.UpdateMuted(muted);
        _manager?.SyncFromSettings();
    }

    private async void ControlSong(SongAction action)
    {
        try { await Controller.ControlSongAsync(action); }
        catch (Exception ex) { AppLog.Write("Song", ex); }
    }

    public void UpdateTrayMuted() => _tray?.UpdateMuted(Settings.Current.Muted);

    private void ExitApp()
    {
        Controller.Dispose();
        _tray?.Dispose();
        Shutdown();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _singleInstance?.Dispose();
        _showEvent?.Dispose();
        base.OnExit(e);
    }
}
