using System.IO;
using System.IO.Compression;
using System.Reflection;

namespace TRSWallpaperEngine.Core;

/// <summary>
/// Discovers wallpaper bundles. Looks in the user library folder first
/// (%APPDATA%\TRS Wallpaper\wallpapers) and seeds it from the bundled
/// wallpapers shipped next to the exe on first run.
/// </summary>
public sealed class WallpaperLibrary
{
    public string LibraryPath { get; }

    public WallpaperLibrary()
    {
        LibraryPath = Path.Combine(AppPaths.DataDir, "wallpapers");
        Directory.CreateDirectory(LibraryPath);
        SeedFromBundled();
    }

    private const string EmbeddedZipName = "TRSWallpaperEngine.Wallpapers.zip";

    private void SeedFromBundled()
    {
        // Existing bundles we must never overwrite (the user may have edited them).
        var existing = new HashSet<string>(
            Directory.GetDirectories(LibraryPath).Select(d => Path.GetFileName(d)!),
            StringComparer.OrdinalIgnoreCase);

        if (SeedFromEmbeddedZip(existing)) return;
        SeedFromFolder(existing); // dev fallback when running from a build output folder
    }

    private bool SeedFromEmbeddedZip(HashSet<string> existing)
    {
        try
        {
            using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(EmbeddedZipName);
            if (stream is null) return false;

            using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
            foreach (var entry in zip.Entries)
            {
                if (string.IsNullOrEmpty(entry.Name)) continue; // directory marker
                var top = entry.FullName.Replace('\\', '/').Split('/')[0];
                if (existing.Contains(top)) continue;            // user already has this bundle

                var dest = Path.Combine(LibraryPath, entry.FullName.Replace('/', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                entry.ExtractToFile(dest, overwrite: true);
            }
            return true;
        }
        catch
        {
            return false;
        }
    }

    private void SeedFromFolder(HashSet<string> existing)
    {
        var bundled = Path.Combine(AppContext.BaseDirectory, "wallpapers");
        if (!Directory.Exists(bundled)) return;

        foreach (var dir in Directory.GetDirectories(bundled))
        {
            var name = Path.GetFileName(dir);
            if (existing.Contains(name)) continue; // never overwrite user copies
            CopyDir(dir, Path.Combine(LibraryPath, name));
        }
    }

    private static void CopyDir(string from, string to)
    {
        Directory.CreateDirectory(to);
        foreach (var file in Directory.GetFiles(from))
            File.Copy(file, Path.Combine(to, Path.GetFileName(file)), overwrite: true);
        foreach (var sub in Directory.GetDirectories(from))
            CopyDir(sub, Path.Combine(to, Path.GetFileName(sub)));
    }

    public IReadOnlyList<WallpaperManifest> LoadAll()
    {
        var list = new List<WallpaperManifest>();
        foreach (var dir in Directory.GetDirectories(LibraryPath))
        {
            var m = WallpaperManifest.Load(dir);
            if (m is not null) list.Add(m);
        }
        return list.OrderBy(m => m.Title, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public WallpaperManifest? FindById(string? id)
    {
        if (string.IsNullOrEmpty(id)) return null;
        var dir = Path.Combine(LibraryPath, id);
        return Directory.Exists(dir) ? WallpaperManifest.Load(dir) : null;
    }
}
