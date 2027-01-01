using System.IO;
using Microsoft.Web.WebView2.Core;
using TRSLiveDesktop.Core;

namespace TRSLiveDesktop.Services;

public static class WebViewHub
{
    public const string LibraryHost = "library.trs";
    public const string AppHost = "app.trs";

    private static Task<CoreWebView2Environment>? _environment;
    private static bool _cacheCleared;
    private static string? _runtime;

    private static string? _transition;

    public static string TransitionScript => _transition ??= File.ReadAllText(Path.Combine(AppPaths.WebFolder, "transition.js"));
    public static string RuntimeScript => _runtime ??= File.ReadAllText(Path.Combine(AppPaths.WebFolder, "runtime.js"));

    public static Task<CoreWebView2Environment> GetEnvironmentAsync()
    {
        if (_environment is null || _environment.IsFaulted) _environment = CreateAsync();
        return _environment;
    }

    public static void Forget() => _environment = null;

    private static async Task<CoreWebView2Environment> CreateAsync()
    {
        var environment = await CoreWebView2Environment.CreateAsync(
            browserExecutableFolder: null,
            userDataFolder: AppPaths.WebView2UserData,
            options: new CoreWebView2EnvironmentOptions
            {
                AdditionalBrowserArguments =
                    "--disable-background-networking --disable-component-update " +
                    "--autoplay-policy=no-user-gesture-required " +
                    "--disable-features=msSmartScreenProtection,OptimizationGuideModelDownloading,EdgeShoppingAssistant " +
                    TestMode.BrowserArguments
            });
        environment.BrowserProcessExited += (_, _) => _environment = null;
        return environment;
    }

    public static async Task PrepareAsync(CoreWebView2 core)
    {
        var s = core.Settings;
        s.AreDefaultContextMenusEnabled = false;
        s.AreDevToolsEnabled = false;
        s.IsStatusBarEnabled = false;
        s.IsZoomControlEnabled = false;
        s.IsBuiltInErrorPageEnabled = false;
        s.IsSwipeNavigationEnabled = false;
        s.IsPasswordAutosaveEnabled = false;
        s.IsGeneralAutofillEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false;
        s.AreDefaultScriptDialogsEnabled = false;

        core.NewWindowRequested += (_, e) => e.Handled = true;
        core.DownloadStarting += (_, e) => e.Cancel = true;
        core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
        await core.AddScriptToExecuteOnDocumentCreatedAsync(RuntimeScript);
        await ClearOldPagesAsync(core);
    }

    private static async Task ClearOldPagesAsync(CoreWebView2 core)
    {
        if (_cacheCleared) return;
        _cacheCleared = true;
        await core.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache);
    }
}
