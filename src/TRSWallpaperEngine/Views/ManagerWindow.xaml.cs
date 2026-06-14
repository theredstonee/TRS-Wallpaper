using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using TRSWallpaperEngine.Core;

namespace TRSWallpaperEngine.Views;

public partial class ManagerWindow : Window
{
    // Segoe MDL2 Assets glyphs.
    private const string GlyphMaximize = "\uE922";
    private const string GlyphRestore = "\uE923";

    public ManagerWindow()
    {
        InitializeComponent();
        LoadLogo();
        SyncFromSettings();
        RefreshLibrary();
    }

    private void LoadLogo()
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "Assets", "logo.png");
            if (File.Exists(path))
                LogoImg.Source = LoadBitmap(path);
        }
        catch { }
    }

    private void RefreshLibrary()
    {
        var app = App.Current;
        var activeId = app.Controller.Active?.Id;
        var cards = app.Library.LoadAll()
            .Select(m => new WallpaperCardVm(m, m.Id == activeId))
            .ToList();

        LibraryItems.ItemsSource = cards;
        CountLabel.Text = cards.Count == 1 ? "1 Wallpaper" : $"{cards.Count} Wallpaper";
        UpdateActiveInfo();
    }

    public void SyncFromSettings()
    {
        var s = App.Current.Settings.Current;
        MuteToggle.IsChecked = s.Muted;
        PauseToggle.IsChecked = s.PauseOnFullscreen;
        MonitorsToggle.IsChecked = s.ApplyToAllMonitors;
        AutostartToggle.IsChecked = s.Autostart;
        UpdateActiveInfo();
    }

    private void UpdateActiveInfo()
    {
        var active = App.Current.Controller.Active;
        ActiveTitle.Text = active?.Title ?? "Ã¢â‚¬â€";
        ActiveDesc.Text = active?.Description ?? "Kein Wallpaper aktiv. WÃƒÂ¤hle eins aus der Bibliothek.";
    }

    // ===== Title bar =====
    private void OnMinimize(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void OnMaximizeRestore(object sender, RoutedEventArgs e)
        => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;

    private void OnCloseToTray(object sender, RoutedEventArgs e) => Close(); // stays in tray; engine keeps running

    protected override void OnStateChanged(EventArgs e)
    {
        base.OnStateChanged(e);
        bool max = WindowState == WindowState.Maximized;
        MaxBtn.Content = max ? GlyphRestore : GlyphMaximize;
        MaxBtn.ToolTip = max ? "Wiederherstellen" : "Maximieren";
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        // Constrain the maximized size to the monitor work area so a borderless window
        // (WindowStyle=None) never covers the taskbar when maximized.
        var src = (HwndSource)PresentationSource.FromVisual(this)!;
        src.AddHook(WindowProc);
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

    // ===== Library =====
    private void OnRefresh(object sender, RoutedEventArgs e) => RefreshLibrary();

    private void OnAddClick(object sender, RoutedEventArgs e)
    {
        if (sender is System.Windows.Controls.Button b && b.ContextMenu is not null)
        {
            b.ContextMenu.PlacementTarget = b;
            b.ContextMenu.IsOpen = true;
        }
    }

    private void OnImportVideo(object sender, RoutedEventArgs e)
        => ImportWith(lib => WallpaperImporter.ImportVideo(lib, PickFile(
            "Video-Wallpaper wählen", "Videos|*.mp4;*.webm;*.ogg;*.ogv;*.m4v")));

    private void OnImportImage(object sender, RoutedEventArgs e)
        => ImportWith(lib => WallpaperImporter.ImportImage(lib, PickFile(
            "Bild / GIF wählen", "Bilder|*.gif;*.png;*.jpg;*.jpeg;*.webp;*.bmp")));

    private void OnImportHtmlFile(object sender, RoutedEventArgs e)
        => ImportWith(lib => WallpaperImporter.ImportHtmlFile(lib, PickFile(
            "HTML-Wallpaper wählen", "HTML|*.html;*.htm")));

    private void OnImportHtmlFolder(object sender, RoutedEventArgs e)
        => ImportWith(lib =>
        {
            var dir = PickFolder("Ordner mit dem HTML-Wallpaper wählen");
            return dir is null ? null : WallpaperImporter.ImportHtmlFolder(lib, dir);
        });

    private void OnCreateBlank(object sender, RoutedEventArgs e)
        => ImportWith(lib =>
        {
            var id = WallpaperImporter.CreateBlank(lib);
            try
            {
                Process.Start(new ProcessStartInfo
                { FileName = Path.Combine(lib, id), UseShellExecute = true });
            }
            catch { }
            return id;
        });

    /// <summary>Runs an import action, then refreshes and applies the new wallpaper.</summary>
    private void ImportWith(Func<string, string?> action)
    {
        try
        {
            var id = action(App.Current.Library.LibraryPath);
            if (id is null) return; // user cancelled

            RefreshLibrary();
            var created = App.Current.Library.FindById(id);
            if (created is not null)
                App.Current.Controller.Apply(created);
            RefreshLibrary();
        }
        catch (OperationCanceledException) { /* cancelled */ }
        catch (Exception ex)
        {
            MessageBoxTrs("Import fehlgeschlagen: " + ex.Message);
        }
    }

    private static string PickFile(string title, string filter)
    {
        var dlg = new Microsoft.Win32.OpenFileDialog
        {
            Title = title,
            Filter = filter + "|Alle Dateien|*.*",
            CheckFileExists = true
        };
        if (dlg.ShowDialog() != true) throw new OperationCanceledException();
        return dlg.FileName;
    }

    private static string? PickFolder(string title)
    {
        using var dlg = new System.Windows.Forms.FolderBrowserDialog
        { Description = title, UseDescriptionForTitle = true };
        return dlg.ShowDialog() == System.Windows.Forms.DialogResult.OK ? dlg.SelectedPath : null;
    }

    private void OnApplyWallpaper(object sender, RoutedEventArgs e)
    {
        if (sender is FrameworkElement { Tag: WallpaperCardVm vm })
        {
            App.Current.Controller.Apply(vm.Manifest);
            RefreshLibrary();
        }
    }

    private void OnStop(object sender, RoutedEventArgs e)
    {
        App.Current.Controller.Stop();
        RefreshLibrary();
    }

    // ===== Settings toggles =====
    private void OnToggleMute(object sender, RoutedEventArgs e)
    {
        bool muted = MuteToggle.IsChecked == true;
        App.Current.Controller.SetMuted(muted);
    }

    private void OnTogglePause(object sender, RoutedEventArgs e)
    {
        App.Current.Settings.Current.PauseOnFullscreen = PauseToggle.IsChecked == true;
        App.Current.Settings.Save();
    }

    private void OnToggleMonitors(object sender, RoutedEventArgs e)
    {
        App.Current.Settings.Current.ApplyToAllMonitors = MonitorsToggle.IsChecked == true;
        App.Current.Settings.Save();
        MessageBoxTrs("Diese Einstellung wird beim nÃƒÂ¤chsten Start der App wirksam.");
    }

    private void OnToggleAutostart(object sender, RoutedEventArgs e)
    {
        bool on = AutostartToggle.IsChecked == true;
        App.Current.Settings.Current.Autostart = on;
        App.Current.Settings.Save();
        AutostartManager.Apply(on);
    }

    private void OnOpenFolder(object sender, RoutedEventArgs e)
    {
        try
        {
            Process.Start(new ProcessStartInfo
            {
                FileName = App.Current.Library.LibraryPath,
                UseShellExecute = true
            });
        }
        catch { }
    }

    private static void MessageBoxTrs(string message)
        => MessageBox.Show(message, "TRS Wallpaper", MessageBoxButton.OK, MessageBoxImage.Information);

    internal static BitmapImage LoadBitmap(string path)
    {
        var bmp = new BitmapImage();
        bmp.BeginInit();
        bmp.CacheOption = BitmapCacheOption.OnLoad;          // load fully, then release the file
        bmp.CreateOptions = BitmapCreateOptions.IgnoreImageCache;
        bmp.UriSource = new Uri(path, UriKind.Absolute);
        bmp.DecodePixelWidth = 480;                          // thumbnails don't need full res
        bmp.EndInit();
        bmp.Freeze();
        return bmp;
    }
}

/// <summary>Lightweight view item for a library card.</summary>
public sealed class WallpaperCardVm
{
    public WallpaperManifest Manifest { get; }
    public string Title => Manifest.Title;
    public string TypeLabel => Manifest.Type.ToUpperInvariant();
    public ImageSource? PreviewSource { get; }
    public Visibility ActiveVisibility { get; }

    public WallpaperCardVm(WallpaperManifest manifest, bool isActive)
    {
        Manifest = manifest;
        ActiveVisibility = isActive ? Visibility.Visible : Visibility.Collapsed;
        try
        {
            if (manifest.HasPreview)
                PreviewSource = ManagerWindow.LoadBitmap(manifest.PreviewFullPath);
        }
        catch { PreviewSource = null; }
    }
}
