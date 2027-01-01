using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text.Json;

namespace TRSLiveDesktop.Core;

public sealed class WallpaperLibrary
{
    private const string EmbeddedZipName = "TRSLiveDesktop.Wallpapers.zip";
    private const string LegacyHashesName = "TRSLiveDesktop.LegacyHashes.json";

    public string LibraryPath => AppPaths.LibraryDir;

    public WallpaperLibrary()
    {
        try { SeedFromEmbeddedZip(); }
        catch (Exception ex) { AppLog.Write("Bibliothek", ex); }
    }

    private sealed class SeedState
    {
        public string PackageHash { get; set; } = "";
        public Dictionary<string, string> Files { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    }

    private void SeedFromEmbeddedZip()
    {
        using var stream = OpenResource(EmbeddedZipName);
        if (stream is null) return;

        var packageHash = Hash(stream);
        var state = LoadSeedState();
        if (state.PackageHash == packageHash) return;

        stream.Position = 0;
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
        var existing = Directory.GetDirectories(LibraryPath)
            .Select(d => Path.GetFileName(d)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var known = state.Files.Keys.Select(BundleOf).ToHashSet(StringComparer.OrdinalIgnoreCase);

        foreach (var entry in zip.Entries.Where(e => e.Name.Length > 0))
        {
            var relative = entry.FullName.Replace('\\', '/');
            var bundle = BundleOf(relative);
            bool deletedByUser = known.Contains(bundle) && !existing.Contains(bundle);
            if (deletedByUser) continue;

            var target = Path.Combine(LibraryPath, relative.Replace('/', Path.DirectorySeparatorChar));
            if (!FileTools.IsInside(LibraryPath, target)) continue;
            if (File.Exists(target) && !IsUntouched(target, relative, state)) continue;

            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            entry.ExtractToFile(target, overwrite: true);
            state.Files[relative] = HashFile(target);
        }

        state.PackageHash = packageHash;
        FileTools.WriteAtomic(AppPaths.SeedStateFile, JsonSerializer.Serialize(state));
    }

    private static bool IsUntouched(string target, string relative, SeedState state)
        => state.Files.TryGetValue(relative, out var seeded) && seeded == HashFile(target);

    private static SeedState LoadSeedState()
    {
        if (File.Exists(AppPaths.SeedStateFile))
        {
            try
            {
                var saved = JsonSerializer.Deserialize<SeedState>(File.ReadAllText(AppPaths.SeedStateFile));
                if (saved is not null)
                {
                    saved.Files = new(saved.Files, StringComparer.OrdinalIgnoreCase);
                    return saved;
                }
            }
            catch (Exception ex) { AppLog.Write("Bibliothek", ex); }
        }

        var state = new SeedState();
        using var legacy = OpenResource(LegacyHashesName);
        if (legacy is null) return state;

        var hashes = JsonSerializer.Deserialize<Dictionary<string, string>>(legacy)!;
        foreach (var (file, hash) in hashes)
            if (Directory.Exists(Path.Combine(AppPaths.LibraryDir, BundleOf(file))))
                state.Files[file] = hash;
        return state;
    }

    private static string BundleOf(string relative) => relative.Split('/')[0];

    private static Stream? OpenResource(string name)
        => Assembly.GetExecutingAssembly().GetManifestResourceStream(name);

    private static string Hash(Stream stream) => Convert.ToHexString(SHA256.HashData(stream));

    private static string HashFile(string path)
    {
        using var file = File.OpenRead(path);
        return Hash(file);
    }

    public IReadOnlyList<WallpaperManifest> LoadAll()
        => Directory.GetDirectories(LibraryPath)
            .Select(WallpaperManifest.Load)
            .OfType<WallpaperManifest>()
            .OrderBy(m => m.Title, StringComparer.OrdinalIgnoreCase)
            .ToList();

    public WallpaperManifest? FindById(string? id)
    {
        if (string.IsNullOrEmpty(id)) return null;
        var dir = Path.Combine(LibraryPath, id);
        return FileTools.IsInside(LibraryPath, dir) && Directory.Exists(dir) ? WallpaperManifest.Load(dir) : null;
    }
}
