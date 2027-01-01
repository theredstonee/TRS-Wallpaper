using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Text.Json;
using TRSLiveDesktop.Core;
using TRSLiveDesktop.Views;

namespace TRSLiveDesktop.Services;

public static class PreviewRenderer
{
    private const int Width = 1280, Height = 720;
    private static readonly SemaphoreSlim Gate = new(1, 1);

    public static async Task<bool> RenderAsync(WallpaperManifest manifest)
    {
        await Gate.WaitAsync();
        WallpaperHostWindow? host = null;
        try
        {
            host = new WallpaperHostWindow(new Rectangle(-30000, -30000, Width, Height));
            var loaded = new TaskCompletionSource();
            host.ContentLoaded += () => loaded.TrySetResult();
            host.Show();
            await host.InitializeAsync();
            host.SetMuted(true);
            host.LoadWallpaper(manifest, 30);
            await Task.WhenAny(loaded.Task, Task.Delay(8000));

            for (int i = 0; i < 30; i++)
            {
                if (manifest.Audio) host.Post(SampleAudio(i));
                if (manifest.Media && i == 0) host.Post(SampleSong());
                if (manifest.NeedsStats && i % 10 == 0) host.Post(SampleStats());
                await Task.Delay(100);
            }

            using var raw = new MemoryStream();
            await host.CaptureAsync(raw);
            raw.Position = 0;
            using var source = Image.FromStream(raw);
            using var target = new Bitmap(Width, Height);
            using (var g = Graphics.FromImage(target))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.DrawImage(source, 0, 0, Width, Height);
            }
            target.Save(manifest.PreviewFullPath, ImageFormat.Png);
            return true;
        }
        catch (Exception ex)
        {
            AppLog.Write("Vorschaubild", ex);
            return false;
        }
        finally
        {
            host?.Shutdown();
            Gate.Release();
        }
    }

    private static string SampleAudio(int step)
    {
        var bands = Enumerable.Range(0, AudioAnalyzer.BandCount)
            .Select(i => Math.Round((0.45 + 0.4 * Math.Sin(i * 0.7 + step * 0.3) * Math.Sin(i * 0.23 + step * 0.1)) * (1 - i / 110.0), 3)).ToArray();
        return JsonSerializer.Serialize(new { type = "audio", data = new { bands, bass = 0.6, level = 0.4 } });
    }

    private static string SampleSong() => JsonSerializer.Serialize(new
    {
        type = "media",
        data = new { title = "Dein Lieblingslied", artist = "Aus Spotify oder jedem anderen Player", album = "", playing = true, position = 74, duration = 201, cover = (string?)null, tone = "#ff6a4a" }
    });

    private static string SampleStats() => JsonSerializer.Serialize(new
    {
        type = "stats",
        data = new StatsSnapshot
        {
            Cpu = 34, Ram = 58, RamUsedGb = 18.6, RamTotalGb = 32, Disk = 47, DiskUsedGb = 470, DiskTotalGb = 1000,
            Net = 62, NetDownMbps = 84, NetUpMbps = 12, Time = DateTime.Now.ToString("HH:mm"), Date = DateTime.Now.ToString("ddd, dd.MM.yyyy")
        }
    });
}
