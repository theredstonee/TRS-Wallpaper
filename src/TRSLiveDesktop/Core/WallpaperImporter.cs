using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace TRSLiveDesktop.Core;

public static class WallpaperImporter
{
    public static readonly string[] VideoExt = { ".mp4", ".webm", ".ogg", ".ogv", ".m4v" };
    public static readonly string[] ImageExt = { ".gif", ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".apng" };
    public static readonly string[] HtmlExt = { ".html", ".htm" };

    private static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };

    public static string ImportFile(string libraryPath, string sourceFile)
    {
        var ext = Path.GetExtension(sourceFile).ToLowerInvariant();
        if (VideoExt.Contains(ext)) return ImportVideo(libraryPath, sourceFile);
        if (ImageExt.Contains(ext)) return ImportImage(libraryPath, sourceFile);
        if (HtmlExt.Contains(ext)) return ImportHtmlFile(libraryPath, sourceFile);
        throw new NotSupportedException($"Dateityp {ext} wird nicht unterstützt.");
    }

    public static string ImportVideo(string libraryPath, string sourceFile)
    {
        var title = Path.GetFileNameWithoutExtension(sourceFile);
        var (id, folder) = CreateBundleFolder(libraryPath, title);
        var ext = Path.GetExtension(sourceFile).ToLowerInvariant();
        File.Copy(sourceFile, Path.Combine(folder, "media" + ext), overwrite: true);

        File.WriteAllText(Path.Combine(folder, "index.html"), VideoHtml("media" + ext), Encoding.UTF8);
        WriteManifest(folder, title, "video", "Importiertes Video-Wallpaper.");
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
            isGif ? "Importiertes animiertes Bild." : "Importiertes Bild-Wallpaper.");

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

        WriteManifest(folder, title, "web", "Importiertes HTML-Wallpaper.");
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
        WriteManifest(folder, title, "web", "Importiertes HTML-Wallpaper.", entryName);
        if (!File.Exists(Path.Combine(folder, "preview.png")))
            GeneratePoster(Path.Combine(folder, "preview.png"), title, "WEB");
        return id;
    }

    public static string CreateBlank(string libraryPath, string title = "Mein Wallpaper")
    {
        var (id, folder) = CreateBundleFolder(libraryPath, title);
        File.WriteAllText(Path.Combine(folder, "index.html"), BlankTemplateHtml(), Encoding.UTF8);
        WriteManifest(folder, title, "scene", "Eigenes Wallpaper – bearbeite index.html.");
        GeneratePoster(Path.Combine(folder, "preview.png"), title, "EIGEN");
        return id;
    }

    // Helfer

    private static (string id, string folder) CreateBundleFolder(string libraryPath, string title)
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

    private static void WriteManifest(string folder, string title, string type, string desc, string file = "index.html")
    {
        var manifest = new
        {
            title,
            type,
            file,
            preview = "preview.png",
            description = desc,
            author = "Importiert",
            tags = Array.Empty<string>()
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

    private static string VideoHtml(string media) => $$"""
        <!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>
        html,body{margin:0;height:100%;overflow:hidden;background:#000;cursor:none}
        video{position:fixed;inset:0;width:100%;height:100%;object-fit:cover}
        </style></head><body>
        <video id="v" src="{{media}}" autoplay loop playsinline></video>
        <script>
        const v=document.getElementById('v');
        if(window.chrome&&window.chrome.webview)window.chrome.webview.addEventListener('message',e=>{
          if(e.data.type==='visibility'){ e.data.visible? v.play() : v.pause(); }
        });
        </script></body></html>
        """;

    private static string ImageHtml(string media) => $$"""
        <!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>
        html,body{margin:0;height:100%;overflow:hidden;background:#000;cursor:none}
        .bg{position:fixed;inset:0;background:url("{{media}}") center center / cover no-repeat}
        </style></head><body><div class="bg"></div></body></html>
        """;

    private static string BlankTemplateHtml() => """
        <!DOCTYPE html>
        <html lang="de">
        <head>
        <meta charset="utf-8">
        <title>Mein TRS Wallpaper</title>
        <style>
          html,body{margin:0;height:100%;overflow:hidden;background:#0a0a0a;cursor:none;
            font-family:"Segoe UI",sans-serif;color:#f3f4f6}
          .c{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column}
          h1{font-size:48px;font-weight:800}h1 span{color:#dc2626}
          p{color:#6b7280;letter-spacing:6px}
        </style>
        </head>
        <body>
          <div class="c"><h1>MEIN <span>WALLPAPER</span></h1><p>BEARBEITE INDEX.HTML</p></div>
          <script>
          if(window.chrome&&window.chrome.webview)window.chrome.webview.addEventListener('message',e=>{
            if(e.data.type==='visibility'){ /* e.data.visible === false -> pausieren */ }
          });
          </script>
        </body>
        </html>
        """;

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
