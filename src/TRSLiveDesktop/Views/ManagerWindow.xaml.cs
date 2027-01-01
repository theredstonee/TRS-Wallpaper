using System.Diagnostics;
using System.IO;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using TRSLiveDesktop.Core;

namespace TRSLiveDesktop.Views;

public partial class ManagerWindow : Window
{
    private const string GlyphMaximize = "\uE922";
    private const string GlyphRestore = "\uE923";

    public ManagerWindow()
    {
        InitializeComponent();
        LoadLogo();
        VersionLabel.Text = $"TheRedStonee · {AppPaths.ProductName} v{GetType().Assembly.GetName().Version?.ToString(3)}";
        SyncFromSettings();
        RefreshLibrary();

        App.Current.Controller.ActiveChanged += RefreshLibrary;
        Closed += (_, _) => App.Current.Controller.ActiveChanged -= RefreshLibrary;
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
        AutostartToggle.IsChecked = AutostartManager.IsEnabled();
        UpdateActiveInfo();
    }

    private void UpdateActiveInfo()
    {
        var active = App.Current.Controller.Active;
        ActiveTitle.Text = active?.Title ?? "—";
        ActiveDesc.Text = active?.Description ?? "Kein Wallpaper aktiv. Wähle eins aus der Bibliothek.";
    }

    private void OnMinimize(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void OnMaximizeRestore(object sender, RoutedEventArgs e)
        => WindowState = WindowState == WindowState.Maximized ? WindowState.Normal : WindowState.Maximized;

    private void OnCloseToTray(object sender, RoutedEventArgs e) => Close();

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

    private void OnRefresh(object sender, RoutedEventArgs e) => RefreshLibrary();

    private void OnAddClick(object sender, RoutedEventArgs e)
    {
        if (sender is System.Windows.Controls.Button b && b.ContextMenu is not null)
        {
            b.ContextMenu.PlacementTarget = b;
            b.ContextMenu.IsOpen = true;
        }
    }

    private async void OnImportVideo(object sender, RoutedEventArgs e)
        => await ImportAsync(PickFile("Video-Wallpaper wählen", "Videos|*.mp4;*.webm;*.ogg;*.ogv;*.m4v"),
            WallpaperImporter.ImportVideo);

    private async void OnImportImage(object sender, RoutedEventArgs e)
        => await ImportAsync(PickFile("Bild / GIF wählen", "Bilder|*.gif;*.png;*.jpg;*.jpeg;*.webp;*.bmp"),
            WallpaperImporter.ImportImage);

    private async void OnImportHtmlFile(object sender, RoutedEventArgs e)
        => await ImportAsync(PickFile("HTML-Wallpaper wählen", "HTML|*.html;*.htm"),
            WallpaperImporter.ImportHtmlFile);

    private async void OnImportHtmlFolder(object sender, RoutedEventArgs e)
        => await ImportAsync(PickFolder("Ordner mit dem HTML-Wallpaper wählen"),
            WallpaperImporter.ImportHtmlFolder);

    private async void OnCreateBlank(object sender, RoutedEventArgs e)
    {
        var id = await ImportAsync("Mein Wallpaper", WallpaperImporter.CreateBlank);
        if (id is not null) OpenInExplorer(Path.Combine(App.Current.Library.LibraryPath, id));
    }

    private async Task<string?> ImportAsync(string? source, Func<string, string, string> import)
    {
        if (source is null) return null;
        AddButton.IsEnabled = false;
        AddButton.Content = "Importiere…";
        try
        {
            var library = App.Current.Library;
            var id = await Task.Run(() => import(library.LibraryPath, source));
            if (library.FindById(id) is { } created) await App.Current.Controller.ApplyAsync(created);
            return id;
        }
        catch (Exception ex)
        {
            AppLog.Write("Import", ex);
            ShowMessage("Import fehlgeschlagen: " + ex.Message);
            return null;
        }
        finally
        {
            AddButton.IsEnabled = true;
            AddButton.Content = "+ Hinzufügen";
        }
    }

    private static string? PickFile(string title, string filter)
    {
        var dlg = new Microsoft.Win32.OpenFileDialog
        {
            Title = title,
            Filter = filter + "|Alle Dateien|*.*",
            CheckFileExists = true
        };
        return dlg.ShowDialog() == true ? dlg.FileName : null;
    }

    private static string? PickFolder(string title)
    {
        using var dlg = new System.Windows.Forms.FolderBrowserDialog
        { Description = title, UseDescriptionForTitle = true };
        return dlg.ShowDialog() == System.Windows.Forms.DialogResult.OK ? dlg.SelectedPath : null;
    }

    private async void OnApplyWallpaper(object sender, RoutedEventArgs e)
    {
        if (sender is FrameworkElement { Tag: WallpaperCardVm vm })
            await App.Current.Controller.ApplyAsync(vm.Manifest);
    }

    private async void OnStop(object sender, RoutedEventArgs e) => await App.Current.Controller.StopAsync();

    private void OnToggleMute(object sender, RoutedEventArgs e)
    {
        bool muted = MuteToggle.IsChecked == true;
        App.Current.Controller.SetMuted(muted);
        App.Current.UpdateTrayMuted();
    }

    private void OnTogglePause(object sender, RoutedEventArgs e)
    {
        App.Current.Settings.Current.PauseOnFullscreen = PauseToggle.IsChecked == true;
        App.Current.Settings.Save();
    }

    private async void OnToggleMonitors(object sender, RoutedEventArgs e)
    {
        App.Current.Settings.Current.ApplyToAllMonitors = MonitorsToggle.IsChecked == true;
        App.Current.Settings.Save();
        await App.Current.Controller.RebuildAsync("Monitor-Schalter");
    }

    private void OnToggleAutostart(object sender, RoutedEventArgs e)
        => AutostartManager.Set(AutostartToggle.IsChecked == true);

    private void OnOpenFolder(object sender, RoutedEventArgs e) => OpenInExplorer(App.Current.Library.LibraryPath);

    private static void OpenInExplorer(string folder)
    {
        try { Process.Start(new ProcessStartInfo { FileName = folder, UseShellExecute = true }); }
        catch (Exception ex) { AppLog.Write("Explorer", ex); }
    }

    private static void ShowMessage(string message)
        => MessageBox.Show(message, AppPaths.ProductName, MessageBoxButton.OK, MessageBoxImage.Information);

    internal static BitmapImage LoadBitmap(string path)
    {
        var bmp = new BitmapImage();
        bmp.BeginInit();
        bmp.CacheOption = BitmapCacheOption.OnLoad;
        bmp.CreateOptions = BitmapCreateOptions.IgnoreImageCache;
        bmp.UriSource = new Uri(path, UriKind.Absolute);
        bmp.DecodePixelWidth = 480;
        bmp.EndInit();
        bmp.Freeze();
        return bmp;
    }
}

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
