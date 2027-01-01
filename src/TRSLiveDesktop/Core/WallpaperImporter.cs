using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Text;
using System.IO.Compression;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace TRSLiveDesktop.Core;

public static class WallpaperImporter
{
    public static readonly string[] VideoExt = { ".mp4", ".webm", ".ogg", ".ogv", ".m4v" };
    public static readonly string[] ImageExt = { ".gif", ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".apng" };
    public const string PackageExt = ".trswall";
    public static readonly string[] HtmlExt = { ".html", ".htm" };

    private static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };

    public static string ImportFile(string libraryPath, string sourceFile)
    {
        var ext = Path.GetExtension(sourceFile).ToLowerInvariant();
        if (VideoExt.Contains(ext)) return ImportVideo(libraryPath, sourceFile);
        if (ImageExt.Contains(ext)) return ImportImage(libraryPath, sourceFile);
        if (HtmlExt.Contains(ext)) return ImportHtmlFile(libraryPath, sourceFile);
        if (ext == PackageExt) return ImportPackage(libraryPath, sourceFile);
        throw new NotSupportedException($"Dateityp {ext} wird nicht unterstützt.");
    }

    public static string ImportVideo(string libraryPath, string sourceFile)
    {
        var title = Path.GetFileNameWithoutExtension(sourceFile);
        var (id, folder) = CreateBundleFolder(libraryPath, title);
        var ext = Path.GetExtension(sourceFile).ToLowerInvariant();
        File.Copy(sourceFile, Path.Combine(folder, "media" + ext), overwrite: true);

        File.WriteAllText(Path.Combine(folder, "index.html"), VideoHtml("media" + ext), Encoding.UTF8);
        WriteManifest(folder, title, "video", "Importiertes Video", properties: MediaProperties(video: true));
        GeneratePoster(Path.Combine(folder, "preview.png"), title, "VIDEO");
        return id;
    }

    public static string ImportImage(string libraryPath, string sourceFile)
    {
        var title = Path.GetFileNameWithoutExtension(sourceFile);
        var (id, folder) = CreateBundleFolder(libraryPath, title);
        var ext = Path.GetExtension(sourceFile).ToLowerInvariant();
        var mediaName = "media" + ext;
        File.Copy(sourceFile, Path.Combine(folder, mediaName), overwrite: true);

        bool isGif = ext is ".gif" or ".apng";
        File.WriteAllText(Path.Combine(folder, "index.html"), ImageHtml(mediaName), Encoding.UTF8);
        WriteManifest(folder, title, isGif ? "gif" : "image",
            isGif ? "Importiertes animiertes Bild" : "Importiertes Bild", properties: MediaProperties(video: false));

        if (!TryImagePreview(sourceFile, Path.Combine(folder, "preview.png")))
            GeneratePoster(Path.Combine(folder, "preview.png"), title, isGif ? "GIF" : "BILD");
        return id;
    }

    public static string ImportHtmlFile(string libraryPath, string sourceFile)
    {
        var title = Path.GetFileNameWithoutExtension(sourceFile);
        var (id, folder) = CreateBundleFolder(libraryPath, title);
        File.Copy(sourceFile, Path.Combine(folder, "index.html"), overwrite: true);

        CopyReferencedAssets(Path.GetDirectoryName(Path.GetFullPath(sourceFile))!, sourceFile, folder);

        WriteManifest(folder, title, "web", "Importierte HTML-Seite");
        GeneratePoster(Path.Combine(folder, "preview.png"), title, "WEB");
        return id;
    }

    public static string ImportHtmlFolder(string libraryPath, string sourceDir)
    {
        if (FileTools.IsInside(sourceDir, libraryPath))
            throw new InvalidOperationException("Dieser Ordner enthält die Wallpaper-Bibliothek selbst.");

        var entry = Path.Combine(sourceDir, "index.html");
        if (!File.Exists(entry))
        {
            var firstHtml = Directory.GetFiles(sourceDir, "*.htm*").FirstOrDefault()
                ?? throw new FileNotFoundException("Keine HTML-Datei im Ordner gefunden.");
            entry = firstHtml;
        }

        var title = new DirectoryInfo(sourceDir).Name;
        var (id, folder) = CreateBundleFolder(libraryPath, title);
        FileTools.CopyDirectory(sourceDir, folder);

        var entryName = Path.GetFileName(entry);
        WriteManifest(folder, title, "web", "Importierte HTML-Seite", entryName);
        if (!File.Exists(Path.Combine(folder, "preview.png")))
            GeneratePoster(Path.Combine(folder, "preview.png"), title, "WEB");
        return id;
    }

    // Helfer

    public static (string id, string folder) CreateBundleFolder(string libraryPath, string title)
    {
        var baseSlug = Slug(title);
        var slug = baseSlug;
        int n = 1;
        while (Directory.Exists(Path.Combine(libraryPath, slug)))
            slug = $"{baseSlug}-{n++}";
        var folder = Path.Combine(libraryPath, slug);
        Directory.CreateDirectory(folder);
        return (slug, folder);
    }

    private static string Slug(string s)
    {
        var sb = new StringBuilder();
        foreach (var ch in s.ToLowerInvariant())
        {
            if (char.IsLetterOrDigit(ch)) sb.Append(ch);
            else if (sb.Length > 0 && sb[^1] != '-') sb.Append('-');
        }
        var slug = sb.ToString().Trim('-');
        return string.IsNullOrEmpty(slug) ? "wallpaper" : slug;
    }

    private static void WriteManifest(string folder, string title, string type, string desc, string file = "index.html", JsonArray? properties = null)
    {
        var manifest = new
        {
            title,
            type,
            file,
            preview = "preview.png",
            description = desc,
            author = "Importiert",
            tags = Array.Empty<string>(),
            properties
        };
        File.WriteAllText(Path.Combine(folder, "project.json"), JsonSerializer.Serialize(manifest, JsonOpts), Encoding.UTF8);
    }

    private static readonly Regex AssetReference = new(
        """(?:src|href|poster|data)\s*=\s*["']([^"'<>]+)["']|url\(\s*["']?([^"')]+)["']?\s*\)|(?:import|from)\s*\(?\s*["']([^"']+)["']""",
        RegexOptions.IgnoreCase | RegexOptions.Compiled, TimeSpan.FromSeconds(5));

    private static readonly string[] ScannedExt = { ".html", ".htm", ".css", ".js", ".mjs", ".svg" };

    private static void CopyReferencedAssets(string sourceRoot, string entryFile, string targetFolder)
    {
        var entry = Path.GetFullPath(entryFile);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { entry };
        var queue = new Queue<string>();
        queue.Enqueue(entry);

        while (queue.TryDequeue(out var file))
        {
            if (!ScannedExt.Contains(Path.GetExtension(file).ToLowerInvariant())) continue;
            var baseDir = Path.GetDirectoryName(file)!;

            foreach (Match match in AssetReference.Matches(File.ReadAllText(file)))
            {
                var reference = match.Groups.Cast<Group>().Skip(1).First(g => g.Success).Value;
                var path = ResolveAsset(baseDir, reference);
                if (path is null || !FileTools.IsInside(sourceRoot, path) || !File.Exists(path) || !seen.Add(path)) continue;

                var target = Path.Combine(targetFolder, Path.GetRelativePath(sourceRoot, path));
                if (File.Exists(target)) continue;
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                File.Copy(path, target);
                queue.Enqueue(path);
            }
        }
    }

    private static string? ResolveAsset(string baseDir, string reference)
    {
        var clean = reference.Split('?', '#')[0].Trim();
        if (clean.Length == 0 || clean.Contains(':') || clean.StartsWith('/')) return null;
        try { return Path.GetFullPath(Path.Combine(baseDir, Uri.UnescapeDataString(clean))); }
        catch (ArgumentException) { return null; }
    }

    // HTML Vorlagen

    private const string MediaStyle = """
        <!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>
        html,body{margin:0;height:100%;overflow:hidden;background:#000;cursor:none}
        #m{position:fixed;inset:0;width:100%;height:100%;object-fit:cover}
        #d{position:fixed;inset:0;background:#000;opacity:0}
        </style></head><body>
        """;

    private const string MediaScript = """
        <div id="d"></div><script>
        const m=document.getElementById('m'),d=document.getElementById('d');
        function apply(){
          const p=trs.props,blur=Number(p.blur||0);
          m.style.objectFit=p.fit||'cover';
          m.style.filter=`blur(${blur}px) saturate(${p.saturate??100}%)`;
          m.style.transform=blur?`scale(${1+blur/250})`:'';
          d.style.opacity=(p.dim||0)/100;
          if(m.play){m.playbackRate=(p.rate??100)/100;m.volume=(p.volume??100)/100;}
        }
        if(window.trs){trs.on('props',apply);apply();
          trs.on('visibility',visible=>{if(m.play)visible?m.play():m.pause();});}
        </script></body></html>
        """;

    private static string VideoHtml(string media)
        => MediaStyle + $"<video id=\"m\" src=\"{media}\" autoplay loop playsinline></video>" + MediaScript;

    private static string ImageHtml(string media)
        => MediaStyle + $"<img id=\"m\" src=\"{media}\" alt=\"\">" + MediaScript;

    private static JsonArray MediaProperties(bool video)
    {
        var list = new JsonArray
        {
            new JsonObject { ["key"] = "fit", ["label"] = "Anpassung", ["type"] = "select", ["value"] = "cover",
                ["options"] = new JsonObject { ["cover"] = "Ausfüllen", ["contain"] = "Ganz zeigen", ["fill"] = "Strecken" } },
            Range("dim", "Abdunkeln", 0, 90, 0, "%"),
            Range("blur", "Weichzeichnen", 0, 40, 0, "px"),
            Range("saturate", "Sättigung", 0, 200, 100, "%")
        };
        if (video)
        {
            list.Add(Range("rate", "Tempo", 25, 200, 100, "%"));
            list.Add(Range("volume", "Lautstärke", 0, 100, 100, "%"));
        }
        return list;
    }

    private static JsonObject Range(string key, string label, int min, int max, int value, string unit) => new()
    {
        ["key"] = key, ["label"] = label, ["type"] = "range", ["min"] = min, ["max"] = max, ["value"] = value, ["unit"] = unit
    };

    // Teilen
    private const long MaxPackageBytes = 2L * 1024 * 1024 * 1024;
    private const int MaxPackageFiles = 5000;

    public static void Export(WallpaperManifest manifest, string targetFile)
    {
        if (File.Exists(targetFile)) File.Delete(targetFile);
        ZipFile.CreateFromDirectory(manifest.FolderPath, targetFile, CompressionLevel.Optimal, includeBaseDirectory: false);
        if (JsonNode.Parse(File.ReadAllText(Path.Combine(manifest.FolderPath, "project.json"))) is not JsonObject project) return;

        var values = manifest.EffectiveValues();
        project["title"] = manifest.Title;
        foreach (var property in (project["properties"] as JsonArray ?? new JsonArray()).OfType<JsonObject>())
            if (property["key"]?.GetValue<string>() is { } key && values.ContainsKey(key)) property["value"] = values[key]?.DeepClone();

        using var zip = ZipFile.Open(targetFile, ZipArchiveMode.Update);
        zip.GetEntry("project.json")?.Delete();
        using var writer = new StreamWriter(zip.CreateEntry("project.json").Open());
        writer.Write(project.ToJsonString(JsonOpts));
    }

    public static string ImportPackage(string libraryPath, string sourceFile)
    {
        using var zip = ZipFile.OpenRead(sourceFile);
        if (zip.Entries.Count > MaxPackageFiles || zip.Entries.Sum(e => e.Length) > MaxPackageBytes)
            throw new InvalidOperationException("Die Datei ist zu groß.");
        if (zip.GetEntry("project.json") is null)
            throw new InvalidOperationException("Das ist keine Wallpaper-Datei.");

        var (id, folder) = CreateBundleFolder(libraryPath, Path.GetFileNameWithoutExtension(sourceFile));
        try
        {
            foreach (var entry in zip.Entries.Where(e => e.Name.Length > 0))
            {
                var target = Path.Combine(folder, entry.FullName);
                if (!FileTools.IsInside(folder, target)) throw new InvalidOperationException("Die Datei enthält ungültige Pfade.");
                Directory.CreateDirectory(Path.GetDirectoryName(target)!);
                entry.ExtractToFile(target);
            }
            if (WallpaperManifest.Load(folder) is null) throw new InvalidOperationException("Das Wallpaper ist beschädigt.");
            return id;
        }
        catch
        {
            Directory.Delete(folder, recursive: true);
            throw;
        }
    }

    // Ersteller
    public static string SaveScene(string libraryPath, string? id, string title, JsonObject scene)
    {
        string folder;
        if (id is null) (id, folder) = CreateBundleFolder(libraryPath, title);
        else folder = Path.Combine(libraryPath, id);
        Directory.CreateDirectory(Path.Combine(folder, "assets"));

        var needs = scene["needs"] as JsonObject;
        bool Needs(string key) => needs?[key]?.GetValue<bool>() == true;
        var manifest = new JsonObject
        {
            ["title"] = title, ["type"] = "scene", ["file"] = "index.html", ["preview"] = "preview.png",
            ["description"] = "Selbst erstellt", ["author"] = "Eigenes Wallpaper", ["tags"] = new JsonArray("eigene"),
            ["liveStats"] = Needs("stats"), ["audio"] = Needs("audio"), ["mouse"] = Needs("mouse"), ["media"] = Needs("media"),
            ["properties"] = new JsonArray(Range("speed", "Tempo", 20, 300, 100, "%"))
        };

        FileTools.WriteAtomic(Path.Combine(folder, "scene.json"), scene.ToJsonString(JsonOpts));
        FileTools.WriteAtomic(Path.Combine(folder, "project.json"), manifest.ToJsonString(JsonOpts));
        File.Copy(PlayerSource, Path.Combine(folder, "player.js"), overwrite: true);
        FileTools.WriteAtomic(Path.Combine(folder, "index.html"), SceneHtml(scene, DateTime.UtcNow.Ticks.ToString("x")));
        return id;
    }

    private static string SceneHtml(JsonNode scene, string stamp) => $$"""
            <!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>
            html,body{margin:0;height:100%;overflow:hidden;background:#000;cursor:none}
            </style></head><body><script src="player.js?{{stamp}}"></script><script>
            new TrsScene(document.body,{{scene.ToJsonString()}}).start();
            </script></body></html>
            """;

    private static bool IsScenePage(WallpaperManifest manifest, string page)
    {
        var stamp = Regex.Match(page, "player\\.js\\?([0-9a-f]+)\"").Groups[1].Value;
        return JsonNode.Parse(File.ReadAllText(manifest.SceneFullPath)) is { } scene && page == SceneHtml(scene, stamp);
    }

    private static string PlayerSource => Path.Combine(AppPaths.WebFolder, "player.js");

    private static bool HasCurrentPlayer(WallpaperManifest manifest)
        => File.ReadAllBytes(Path.Combine(manifest.FolderPath, "player.js")).AsSpan().SequenceEqual(File.ReadAllBytes(PlayerSource));

    public static void RefreshPlayer(WallpaperManifest manifest)
    {
        try
        {
            if (!IsScenePage(manifest, File.ReadAllText(manifest.EntryFullPath)) || HasCurrentPlayer(manifest)) return;
            var player = Path.Combine(manifest.FolderPath, "player.js");
            File.Copy(PlayerSource, player, overwrite: true);
            File.SetLastWriteTimeUtc(player, DateTime.UtcNow);
        }
        catch (Exception ex) { AppLog.Write("Ersteller", ex); }
    }

    public static bool IsOwnPage(WallpaperManifest manifest)
    {
        try
        {
            var page = File.ReadAllText(manifest.EntryFullPath);
            if (manifest.IsCreatorScene) return IsScenePage(manifest, page) && HasCurrentPlayer(manifest);

            return Directory.EnumerateFiles(manifest.FolderPath, "media.*").Select(f => Path.GetFileName(f))
                .Any(media => page == VideoHtml(media) || page == ImageHtml(media));
        }
        catch { return false; }
    }

    public static string AddAsset(string folder, string sourceFile)
    {
        var ext = Path.GetExtension(sourceFile).ToLowerInvariant();
        if (!ImageExt.Contains(ext) && !VideoExt.Contains(ext))
            throw new NotSupportedException($"Dateityp {ext} wird nicht unterstützt.");
        var assets = Path.Combine(folder, "assets");
        Directory.CreateDirectory(assets);
        var slug = Slug(Path.GetFileNameWithoutExtension(sourceFile));
        var name = slug + ext;
        for (int n = 1; File.Exists(Path.Combine(assets, name)); n++) name = $"{slug}-{n}{ext}";
        File.Copy(sourceFile, Path.Combine(assets, name));
        return "assets/" + name;
    }

    // Vorschaubilder

    private static bool TryImagePreview(string sourceImage, string destPng)
    {
        try
        {
            using var src = Image.FromFile(sourceImage);
            const int W = 1280, H = 720;
            using var bmp = new Bitmap(W, H);
            using var g = Graphics.FromImage(bmp);
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.Clear(Color.Black);
            double scale = Math.Max((double)W / src.Width, (double)H / src.Height);
            int dw = (int)(src.Width * scale), dh = (int)(src.Height * scale);
            g.DrawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
            bmp.Save(destPng, ImageFormat.Png);
            return true;
        }
        catch { return false; }
    }

    private static void GeneratePoster(string destPng, string title, string typeLabel)
    {
        try
        {
            const int W = 1280, H = 720;
            using var bmp = new Bitmap(W, H);
            using var g = Graphics.FromImage(bmp);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;

            using (var bg = new LinearGradientBrush(new Rectangle(0, 0, W, H),
                ColorTranslator.FromHtml("#0A0A0A"), ColorTranslator.FromHtml("#141414"), 90f))
                g.FillRectangle(bg, 0, 0, W, H);

            // Glow
            using (var path = new GraphicsPath())
            {
                path.AddEllipse(W / 2 - 420, -260, 840, 720);
                using var pgb = new PathGradientBrush(path)
                {
                    CenterColor = Color.FromArgb(70, 220, 38, 38),
                    SurroundColors = new[] { Color.FromArgb(0, 220, 38, 38) }
                };
                g.FillPath(pgb, path);
            }

            // Logo
            var logoPath = Path.Combine(AppContext.BaseDirectory, "Assets", "logo.png");
            if (File.Exists(logoPath))
            {
                try
                {
                    using var logo = Image.FromFile(logoPath);
                    int ls = 150;
                    g.DrawImage(logo, (W - ls) / 2, H / 2 - 150, ls, ls);
                }
                catch { }
            }

            // Titel
            using var titleFont = new Font("Segoe UI", 40, FontStyle.Bold, GraphicsUnit.Pixel);
            using var white = new SolidBrush(Color.FromArgb(243, 244, 246));
            var sf = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center };
            g.DrawString(title, titleFont, white, new RectangleF(40, H / 2f + 20, W - 80, 80), sf);

            // Typ
            using var badgeFont = new Font("Segoe UI", 20, FontStyle.Bold, GraphicsUnit.Pixel);
            using var red = new SolidBrush(ColorTranslator.FromHtml("#DC2626"));
            using var badgeBg = new SolidBrush(Color.FromArgb(200, 0, 0, 0));
            var badgeRect = new RectangleF(40, 40, 40 + typeLabel.Length * 14, 40);
            g.FillRectangle(badgeBg, badgeRect);
            g.DrawString(typeLabel, badgeFont, red, new RectangleF(54, 46, 300, 30));

            bmp.Save(destPng, ImageFormat.Png);
        }
        catch { }
    }
}
