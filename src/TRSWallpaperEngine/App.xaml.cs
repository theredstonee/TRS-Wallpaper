using System.Windows;
using TRSWallpaperEngine.Core;
using TRSWallpaperEngine.Services;
using TRSWallpaperEngine.Views;

namespace TRSWallpaperEngine;

public partial class App : Application
{
    private static Mutex? _singleInstance;
    private static bool _ownsMutex;

    public SettingsStore Settings { get; private set; } = null!;
    public WallpaperLibrary Library { get; private set; } = null!;
    public WallpaperController Controller { get; private set; } = null!;

    private TrayService? _tray;
    private ManagerWindow? _manager;

    public static new App Current => (App)Application.Current;

    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        // Single instance — if already running, just bail (we never owned the mutex).
        _singleInstance = new Mutex(initiallyOwned: true, "TRSWallpaperEngine_SingleInstance", out bool isNew);
        _ownsMutex = isNew;
        if (!isNew)
        {
            Shutdown();
            return;
        }

        // Swallow faulted-task exceptions (e.g. fire-and-forget WebView2 suspend/resume)
        // so they never bubble up as a process-killing unhandled exception.
        System.Threading.Tasks.TaskScheduler.UnobservedTaskException += (_, args) => args.SetObserved();

        DispatcherUnhandledException += (_, args) =>
        {
            // Keep the wallpaper alive even if the UI hiccups.
            args.Handled = true;
        };

        bool silent = e.Args.Any(a => a.Equals("--silent", StringComparison.OrdinalIgnoreCase));

        Settings = new SettingsStore();
        Library = new WallpaperLibrary();

        // First run: default to the system monitor so the desktop isn't blank.
        if (string.IsNullOrEmpty(Settings.Current.ActiveWallpaperId))
        {
            var all = Library.LoadAll();
            Settings.Current.ActiveWallpaperId =
                all.FirstOrDefault(w => w.Id == "trs-monitor")?.Id ?? all.FirstOrDefault()?.Id;
            Settings.Save();
        }

        // Keep autostart registry entry in sync with the saved preference.
        AutostartManager.Apply(Settings.Current.Autostart);

        // Construct the controller (cheap) before showing UI; StartAsync (slow) runs after.
        Controller = new WallpaperController(Settings, Library);

        _tray = new TrayService(
            onOpen: ShowManager,
            onMuteToggle: ToggleMute,
            onExit: ExitApp);
        _tray.UpdateMuted(Settings.Current.Muted);

        // Show the app window immediately so it always feels responsive — even if the
        // desktop-hooking below runs into trouble.
        if (!silent)
            ShowManager();

        try
        {
            await Controller.StartAsync();
        }
        catch
        {
            // Wallpaper rendering failed, but the app/UI stays usable.
        }

        _manager?.SyncFromSettings();
    }

    public void ShowManager()
    {
        if (_manager is null)
        {
            _manager = new ManagerWindow();
            _manager.Closed += (_, __) => _manager = null;
            _manager.Show();
        }
        else
        {
            _manager.WindowState = WindowState.Normal;
            _manager.Activate();
        }
    }

    private void ToggleMute()
    {
        bool muted = !Settings.Current.Muted;
        Controller.SetMuted(muted);
        _tray?.UpdateMuted(muted);
        _manager?.SyncFromSettings();
    }

    private void ExitApp()
    {
        try { Controller.Dispose(); } catch { }
        try { _tray?.Dispose(); } catch { }
        Shutdown();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        // Only the owning instance may release; releasing a non-owned mutex throws.
        if (_ownsMutex)
        {
            try { _singleInstance?.ReleaseMutex(); } catch { }
            _ownsMutex = false;
        }
        _singleInstance?.Dispose();
        base.OnExit(e);
    }
}
