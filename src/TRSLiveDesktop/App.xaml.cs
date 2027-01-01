using System.Windows;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Services;
using TRSLiveDesktop.Views;

namespace TRSLiveDesktop;

public partial class App : Application
{
    private const string MutexName = "TRSLiveDesktop_SingleInstance";
    private const string ShowEventName = "TRSLiveDesktop_ShowWindow";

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
        AutostartManager.Repair();
        ChooseDefaultWallpaper();

        Controller = new WallpaperController(Settings, Library);
        _tray = new TrayService(onOpen: ShowManager, onMuteToggle: ToggleMute, onExit: ExitApp);
        _tray.UpdateMuted(Settings.Current.Muted);

        if (!silent) ShowManager();
        await Controller.StartAsync();

        if (Controller.RuntimeMissing)
            MessageBox.Show(
                "Die Microsoft Edge WebView2 Runtime fehlt. Ohne sie können keine Wallpaper angezeigt werden.\n\n" +
                "Kostenlos bei Microsoft: https://developer.microsoft.com/microsoft-edge/webview2/",
                AppPaths.ProductName, MessageBoxButton.OK, MessageBoxImage.Warning);
    }

    private void ChooseDefaultWallpaper()
    {
        var current = Settings.Current;
        if (current.Stopped || Library.FindById(current.ActiveWallpaperId) is not null) return;
        current.ActiveWallpaperId = (Library.FindById("trs-monitor") ?? Library.LoadAll().FirstOrDefault())?.Id;
        Settings.Save();
    }

    public void ShowManager()
    {
        if (_manager is null)
        {
            _manager = new ManagerWindow();
            _manager.Closed += (_, _) => _manager = null;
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
