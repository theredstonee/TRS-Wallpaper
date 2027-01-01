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

    private readonly CustomizationStore _customizations = new();

    public string LibraryPath => AppPaths.LibraryDir;
    public CustomizationStore Customizations => _customizations;

    public WallpaperLibrary()
    {
        try { SeedFromEmbeddedZip(); }
        catch (Exception ex) { AppLog.Write("Bibliothek", ex); }
        foreach (var manifest in LoadAll().Where(m => m.IsCreatorScene)) WallpaperImporter.RefreshPlayer(manifest);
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
            .Select(Load)
            .OfType<WallpaperManifest>()
            .OrderBy(m => m.Title, StringComparer.OrdinalIgnoreCase)
            .ToList();

    public WallpaperManifest? FindById(string? id)
    {
        if (string.IsNullOrEmpty(id)) return null;
        var dir = Path.Combine(LibraryPath, id);
        return FileTools.IsInside(LibraryPath, dir) && Directory.Exists(dir) ? Load(dir) : null;
    }

    private WallpaperManifest? Load(string folder)
    {
        var manifest = WallpaperManifest.Load(folder);
        if (manifest is not null) _customizations.ApplyTo(manifest);
        return manifest;
    }

    public bool IsBundled(WallpaperManifest manifest)
    {
        var relative = $"{manifest.Id}/{manifest.File}";
        return File.Exists(manifest.EntryFullPath) && IsUntouched(manifest.EntryFullPath, relative, LoadSeedState());
    }

    public bool IsTrusted(WallpaperManifest manifest) => IsBundled(manifest) || WallpaperImporter.IsOwnPage(manifest);

    public void Delete(WallpaperManifest manifest)
    {
        if (!FileTools.IsInside(LibraryPath, manifest.FolderPath)) return;
        Microsoft.VisualBasic.FileIO.FileSystem.DeleteDirectory(manifest.FolderPath,
            Microsoft.VisualBasic.FileIO.UIOption.OnlyErrorDialogs,
            Microsoft.VisualBasic.FileIO.RecycleOption.SendToRecycleBin);
        _customizations.Remove(manifest.Id);
    }

    public string Duplicate(WallpaperManifest manifest)
    {
        var title = manifest.Title + " Kopie";
        var (id, folder) = WallpaperImporter.CreateBundleFolder(LibraryPath, title);
        FileTools.CopyDirectory(manifest.FolderPath, folder);
        _customizations.Copy(manifest.Id, id);
        _customizations.SetTitle(id, title);
        return id;
    }

    public int RestoreBundled()
    {
        int before = Directory.GetDirectories(LibraryPath).Length;
        var state = LoadSeedState();
        foreach (var file in state.Files.Keys.Where(f => !Directory.Exists(Path.Combine(LibraryPath, BundleOf(f)))).ToList())
            state.Files.Remove(file);
        state.PackageHash = "";
        FileTools.WriteAtomic(AppPaths.SeedStateFile, JsonSerializer.Serialize(state));
        SeedFromEmbeddedZip();
        return Directory.GetDirectories(LibraryPath).Length - before;
    }
}
