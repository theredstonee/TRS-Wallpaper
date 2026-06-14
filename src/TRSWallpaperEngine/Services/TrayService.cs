using System.Drawing;
using System.IO;
using System.Windows.Forms;
using TRSWallpaperEngine.Core;

namespace TRSWallpaperEngine.Services;

/// <summary>System-tray presence with a small TRS-flavoured context menu.</summary>
public sealed class TrayService : IDisposable
{
    private readonly NotifyIcon _icon;
    private readonly ToolStripMenuItem _muteItem;

    public TrayService(Action onOpen, Action onMuteToggle, Action onExit)
    {
        var menu = new ContextMenuStrip
        {
            ShowImageMargin = false,
            BackColor = ColorTranslator.FromHtml("#141414"),
            ForeColor = ColorTranslator.FromHtml("#F3F4F6"),
            Renderer = new TrsMenuRenderer()
        };

        var open = new ToolStripMenuItem("TRS Wallpaper öffnen", null, (_, __) => onOpen());
        open.Font = new Font("Segoe UI", 9f, System.Drawing.FontStyle.Bold);

        _muteItem = new ToolStripMenuItem("Ton stummschalten", null, (_, __) => onMuteToggle());
        var exit = new ToolStripMenuItem("Beenden", null, (_, __) => onExit());

        menu.Items.Add(open);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(_muteItem);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(exit);

        _icon = new NotifyIcon
        {
            Icon = LoadIcon(),
            Visible = true,
            Text = "TRS Wallpaper",
            ContextMenuStrip = menu
        };
        _icon.DoubleClick += (_, __) => onOpen();
    }

    public void UpdateMuted(bool muted)
        => _muteItem.Text = muted ? "Ton aktivieren" : "Ton stummschalten";

    private static Icon LoadIcon()
    {
        try
        {
            var path = Path.Combine(AppContext.BaseDirectory, "Assets", "app.ico");
            if (File.Exists(path)) return new Icon(path);
        }
        catch { }
        try
        {
            var exe = Environment.ProcessPath;
            if (exe is not null)
            {
                var ico = Icon.ExtractAssociatedIcon(exe);
                if (ico is not null) return ico;
            }
        }
        catch { }
        return SystemIcons.Application;
    }

    public void Dispose()
    {
        _icon.Visible = false;
        _icon.Dispose();
    }

    /// <summary>Dark renderer so the menu matches the brand instead of the OS default.</summary>
    private sealed class TrsMenuRenderer : ToolStripProfessionalRenderer
    {
        public TrsMenuRenderer() : base(new TrsColors()) { }

        private sealed class TrsColors : ProfessionalColorTable
        {
            public override Color MenuItemSelected => ColorTranslator.FromHtml("#DC2626");
            public override Color MenuItemSelectedGradientBegin => ColorTranslator.FromHtml("#DC2626");
            public override Color MenuItemSelectedGradientEnd => ColorTranslator.FromHtml("#B91C1C");
            public override Color MenuItemBorder => ColorTranslator.FromHtml("#DC2626");
            public override Color ToolStripDropDownBackground => ColorTranslator.FromHtml("#141414");
            public override Color ImageMarginGradientBegin => ColorTranslator.FromHtml("#141414");
            public override Color ImageMarginGradientMiddle => ColorTranslator.FromHtml("#141414");
            public override Color ImageMarginGradientEnd => ColorTranslator.FromHtml("#141414");
            public override Color SeparatorDark => ColorTranslator.FromHtml("#2A2A2A");
        }
    }
}
