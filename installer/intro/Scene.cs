using System;
using System.Globalization;
using System.Windows;
using System.Windows.Media;

namespace TRSIntro
{
    public sealed class Scene
    {
        public const double Width = 1000;
        public const double Height = 620;
        public const double Duration = 4.3;

        private const double Impact = 1.05;
        private const double TitleStart = 1.95;
        private const double FadeOut = 3.95;

        private static readonly Rect Screen = new Rect(230, 78, 540, 318);
        private static readonly Point Center = new Point(500, 228);
        private static readonly Color Red = Color.FromRgb(0xDC, 0x26, 0x26);
        private static readonly Color Light = Color.FromRgb(0xFC, 0xA5, 0xA5);

        private readonly Shard[] _shards = new Shard[46];

        private struct Shard
        {
            public double Angle, Speed, Size, Spin;
        }

        public Scene()
        {
            var random = new Random(7);
            for (int i = 0; i < _shards.Length; i++)
                _shards[i] = new Shard
                {
                    Angle = random.NextDouble() * Math.PI * 2,
                    Speed = 160 + random.NextDouble() * 420,
                    Size = 2 + random.NextDouble() * 6,
                    Spin = random.NextDouble() * 900 - 450
                };
        }

        public void Draw(DrawingContext dc, double t)
        {
            double opacity = EaseOut(t / 0.3) * (1 - EaseIn((t - FadeOut) / (Duration - FadeOut)));
            dc.PushOpacity(opacity);
            var frame = new RectangleGeometry(new Rect(0, 0, Width, Height), 18, 18);
            dc.PushClip(frame);
            DrawBackdrop(dc, t);

            double shake = t > Impact ? Math.Exp(-(t - Impact) * 9) * 9 : 0;
            dc.PushTransform(new TranslateTransform(Math.Sin(t * 95) * shake, Math.Cos(t * 83) * shake));
            DrawMonitor(dc, t);
            DrawShockwave(dc, t);
            DrawShards(dc, t);
            DrawFallingCrystal(dc, t);
            dc.Pop();

            DrawFlash(dc, t);
            DrawTitle(dc, t);
            dc.Pop();
            dc.DrawGeometry(null, new Pen(Solid(Color.FromRgb(255, 255, 255), 0.1), 1), frame);
            dc.Pop();
        }

        private static void DrawBackdrop(DrawingContext dc, double t)
        {
            dc.DrawRectangle(Solid(Color.FromRgb(10, 10, 10), 1), null, new Rect(0, 0, Width, Height));
            double life = EaseOut((t - Impact) / 0.9);
            if (life > 0)
                dc.DrawEllipse(Glow(Red, 0.34 * life), null, Center, 560, 420);
        }

        private static void DrawMonitor(DrawingContext dc, double t)
        {
            double build = EaseOut(t / 0.45);
            double life = Clamp((t - Impact) / 0.75);
            var bezel = new Rect(Screen.X - 9, Screen.Y - 9, Screen.Width + 18, Screen.Height + 18);

            dc.PushTransform(new ScaleTransform(0.94 + 0.06 * build, 0.94 + 0.06 * build, Center.X, Center.Y));

            // Gehäuse
            var stand = Mix(Color.FromRgb(42, 42, 45), Color.FromRgb(58, 26, 28), life);
            dc.DrawRectangle(Solid(stand, 1), null, new Rect(464, bezel.Bottom, 72, 26));
            dc.DrawRoundedRectangle(Solid(stand, 1), null, new Rect(410, bezel.Bottom + 24, 180, 8), 4, 4);
            dc.DrawRoundedRectangle(Solid(Color.FromRgb(24, 24, 27), 1),
                new Pen(Solid(Mix(Color.FromRgb(70, 70, 75), Red, life), 1), 2), bezel, 12, 12);

            dc.PushClip(new RectangleGeometry(Screen, 4, 4));
            DrawStaticDesktop(dc);
            if (life > 0)
            {
                double radius = EaseOut(life) * 420;
                dc.PushClip(new EllipseGeometry(Center, radius, radius));
                DrawLiveWallpaper(dc, t);
                dc.Pop();
            }
            DrawIcons(dc, t, life);
            dc.Pop();
            dc.Pop();
        }

        private static void DrawStaticDesktop(DrawingContext dc)
        {
            dc.DrawRectangle(new LinearGradientBrush(Color.FromRgb(66, 66, 70), Color.FromRgb(44, 44, 48), 90), null, Screen);
        }

        private static void DrawLiveWallpaper(DrawingContext dc, double t)
        {
            dc.DrawRectangle(Solid(Color.FromRgb(12, 6, 7), 1), null, Screen);
            dc.DrawEllipse(Glow(Color.FromRgb(0xEF, 0x44, 0x44), 0.55), null, Center, 260, 190);

            double rise = EaseOut((t - Impact) / 1.1);
            var colors = new[]
            {
                Color.FromRgb(127, 29, 29), Color.FromRgb(185, 28, 28),
                Color.FromRgb(220, 38, 38), Color.FromRgb(239, 68, 68)
            };
            for (int layer = 0; layer < colors.Length; layer++)
            {
                double baseY = Screen.Bottom - rise * (150 - layer * 34) + (1 - rise) * 30;
                double amplitude = (20 - layer * 2) * (1 + 1.4 * Math.Exp(-(t - Impact) * 2));
                double speed = 3.4 - layer * 0.5;
                var wave = new StreamGeometry();
                using (var g = wave.Open())
                {
                    g.BeginFigure(new Point(Screen.Left, Screen.Bottom), true, true);
                    for (double x = 0; x <= Screen.Width + 6; x += 6)
                        g.LineTo(new Point(Screen.Left + x, baseY
                            + Math.Sin(x * (0.016 - layer * 0.0016) + t * speed + layer) * amplitude
                            + Math.Sin(x * 0.034 + t * speed * 1.5) * amplitude * 0.3), false, true);
                    g.LineTo(new Point(Screen.Right, Screen.Bottom), false, false);
                }
                wave.Freeze();
                dc.DrawGeometry(Solid(colors[layer], 0.62), null, wave);
            }

            double beat = 1 + Math.Sin((t - Impact) * 5) * 0.03;
            double appear = EaseOutBack((t - Impact) / 0.5);
            DrawCrystal(dc, new Point(Center.X, Center.Y - 22), 0.62 * appear * beat, 0);
        }

        private static void DrawIcons(DrawingContext dc, double t, double life)
        {
            var idle = Color.FromRgb(118, 118, 124);
            for (int i = 0; i < 8; i++)
            {
                double pop = EaseOutBack((t - 0.12 - i * 0.035) / 0.3);
                if (pop <= 0) continue;
                int column = i / 4, row = i % 4;
                var at = new Point(Screen.Left + 30 + column * 50, Screen.Top + 32 + row * 58);
                double distance = (at - Center).Length;
                double hop = Bump((t - Impact - distance / 900) / 0.35) * -12;
                var fill = Mix(idle, Colors.White, EaseOut((life * 420 - distance) / 120));

                dc.PushTransform(new TranslateTransform(0, hop));
                dc.PushTransform(new ScaleTransform(pop, pop, at.X, at.Y));
                dc.DrawRoundedRectangle(Solid(fill, 0.95), null, new Rect(at.X - 13, at.Y - 13, 26, 26), 6, 6);
                dc.DrawRoundedRectangle(Solid(fill, 0.55), null, new Rect(at.X - 15, at.Y + 18, 30, 4), 2, 2);
                dc.Pop();
                dc.Pop();
            }

            // Taskleiste
            dc.DrawRectangle(Solid(Color.FromRgb(16, 16, 18), 0.86), null, new Rect(Screen.Left, Screen.Bottom - 24, Screen.Width, 24));
            for (int i = 0; i < 5; i++)
            {
                var color = i == 0 ? Mix(idle, Color.FromRgb(0xEF, 0x44, 0x44), life) : idle;
                dc.DrawRoundedRectangle(Solid(color, 0.9), null, new Rect(Center.X - 58 + i * 24, Screen.Bottom - 18, 12, 12), 3, 3);
            }
        }

        private static void DrawFallingCrystal(DrawingContext dc, double t)
        {
            const double start = 0.55;
            if (t < start || t >= Impact) return;
            double progress = (t - start) / (Impact - start);
            double y = -80 + (Center.Y + 80) * Math.Pow(progress, 2.4);

            var trail = new LinearGradientBrush(Color.FromArgb(0, 239, 68, 68), Color.FromArgb(210, 239, 68, 68), 90);
            double length = 40 + 260 * progress;
            dc.DrawRectangle(trail, null, new Rect(Center.X - 9, y - length, 18, length));
            dc.DrawEllipse(Glow(Color.FromRgb(0xEF, 0x44, 0x44), 0.7), null, new Point(Center.X, y), 110, 110);
            DrawCrystal(dc, new Point(Center.X, y), 0.72, (1 - progress) * 24);
        }

        private static void DrawCrystal(DrawingContext dc, Point at, double scale, double angle)
        {
            if (scale <= 0) return;
            dc.PushTransform(new TranslateTransform(at.X, at.Y));
            dc.PushTransform(new RotateTransform(angle));
            dc.PushTransform(new ScaleTransform(scale, scale));
            Facet(dc, Color.FromRgb(0xFE, 0xCA, 0xCA), 0, -84, 40, -48, 6, -30);
            Facet(dc, Color.FromRgb(0xF8, 0x71, 0x71), 0, -84, 6, -30, -40, -48);
            Facet(dc, Color.FromRgb(0xEF, 0x44, 0x44), 40, -48, 40, 42, 6, 58, 6, -30);
            Facet(dc, Color.FromRgb(0xB9, 0x1C, 0x1C), -40, -48, 6, -30, 6, 58, -40, 42);
            Facet(dc, Color.FromRgb(0xDC, 0x26, 0x26), 40, 42, 0, 88, 6, 58);
            Facet(dc, Color.FromRgb(0x7F, 0x1D, 0x1D), -40, 42, 6, 58, 0, 88);
            dc.Pop();
            dc.Pop();
            dc.Pop();
        }

        private static void Facet(DrawingContext dc, Color color, params double[] p)
        {
            var geometry = new StreamGeometry();
            using (var g = geometry.Open())
            {
                g.BeginFigure(new Point(p[0], p[1]), true, true);
                for (int i = 2; i < p.Length; i += 2) g.LineTo(new Point(p[i], p[i + 1]), true, false);
            }
            geometry.Freeze();
            var brush = Solid(color, 1);
            dc.DrawGeometry(brush, new Pen(brush, 0.8), geometry);
        }

        private static void DrawShockwave(DrawingContext dc, double t)
        {
            for (int i = 0; i < 2; i++)
            {
                double p = (t - Impact - i * 0.1) / 0.8;
                if (p <= 0 || p >= 1) continue;
                double radius = EaseOut(p) * (540 - i * 130);
                dc.DrawEllipse(null, new Pen(Solid(Light, (1 - p) * 0.85), 1 + 7 * (1 - p)), Center, radius, radius);
            }
        }

        private void DrawShards(DrawingContext dc, double t)
        {
            double age = t - Impact;
            if (age <= 0 || age > 1.3) return;
            double fade = 1 - age / 1.3;
            foreach (var shard in _shards)
            {
                double distance = shard.Speed * (1 - Math.Exp(-age * 2.6)) / 1.5;
                var at = new Point(
                    Center.X + Math.Cos(shard.Angle) * distance,
                    Center.Y + Math.Sin(shard.Angle) * distance + 190 * age * age);
                dc.PushTransform(new RotateTransform(shard.Spin * age, at.X, at.Y));
                dc.DrawRectangle(Solid(shard.Size > 5 ? Light : Red, fade), null,
                    new Rect(at.X - shard.Size / 2, at.Y - shard.Size, shard.Size, shard.Size * 2));
                dc.Pop();
            }
        }

        private static void DrawFlash(DrawingContext dc, double t)
        {
            double age = t - Impact;
            if (age < 0 || age > 0.35) return;
            dc.DrawEllipse(Glow(Colors.White, Math.Pow(1 - age / 0.35, 2) * 0.9), null, Center, 480, 400);
        }

        private static void DrawTitle(DrawingContext dc, double t)
        {
            const string title = "TRS LIVE DESKTOP";
            var widths = new double[title.Length];
            double total = 0;
            for (int i = 0; i < title.Length; i++)
            {
                widths[i] = (title[i] == ' ' ? 14 : Text(title[i].ToString(), 42, FontWeights.Bold, Brushes.White).Width) + 4;
                total += widths[i];
            }

            double x = Center.X - total / 2;
            for (int i = 0; i < title.Length; i++)
            {
                double p = EaseOut((t - TitleStart - i * 0.028) / 0.4);
                if (p > 0 && title[i] != ' ')
                {
                    var brush = Solid(i < 3 ? Color.FromRgb(0xEF, 0x44, 0x44) : Color.FromRgb(0xF3, 0xF4, 0xF6), p);
                    dc.DrawText(Text(title[i].ToString(), 42, FontWeights.Bold, brush), new Point(x, 462 + (1 - p) * 26));
                }
                x += widths[i];
            }

            double line = EaseOut((t - TitleStart - 0.35) / 0.6);
            if (line <= 0) return;
            dc.DrawRoundedRectangle(Solid(Red, 1), null, new Rect(Center.X - 90 * line, 526, 180 * line, 3), 1.5, 1.5);
            bool german = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de";
            var tagline = Text(german ? "Dein Desktop erwacht zum Leben." : "Your desktop comes alive.", 17,
                FontWeights.Normal, Solid(Color.FromRgb(0xB4, 0xB8, 0xC0), line));
            dc.DrawText(tagline, new Point(Center.X - tagline.Width / 2, 544));
        }

        public static void DrawWizardImage(DrawingContext dc, double width, double height)
        {
            dc.DrawRectangle(Solid(Color.FromRgb(12, 8, 9), 1), null, new Rect(0, 0, width, height));
            dc.DrawEllipse(Glow(Red, 0.6), null, new Point(width / 2, height * 0.4), width * 0.95, width * 0.95);
            var colors = new[] { Color.FromRgb(127, 29, 29), Color.FromRgb(185, 28, 28), Color.FromRgb(220, 38, 38) };
            for (int layer = 0; layer < colors.Length; layer++)
            {
                var wave = new StreamGeometry();
                using (var g = wave.Open())
                {
                    g.BeginFigure(new Point(0, height), true, true);
                    for (double x = 0; x <= width + 4; x += 4)
                        g.LineTo(new Point(x, height * (0.72 + layer * 0.09) + Math.Sin(x * 0.017 + layer * 1.7) * 24), false, true);
                    g.LineTo(new Point(width, height), false, false);
                }
                wave.Freeze();
                dc.DrawGeometry(Solid(colors[layer], 0.65), null, wave);
            }
            DrawCrystal(dc, new Point(width / 2, height * 0.38), 1.25, 0);
        }

        public static void DrawSmallImage(DrawingContext dc, double size)
        {
            dc.DrawEllipse(Glow(Red, 0.6), null, new Point(size / 2, size / 2), size / 2, size / 2);
            DrawCrystal(dc, new Point(size / 2, size / 2), size / 200, 0);
        }

        private static FormattedText Text(string text, double size, FontWeight weight, Brush brush)
            => new FormattedText(text, CultureInfo.InvariantCulture, FlowDirection.LeftToRight,
                new Typeface(new FontFamily("Segoe UI"), FontStyles.Normal, weight, FontStretches.Normal), size, brush, 1.0);

        private static Brush Solid(Color color, double opacity)
        {
            var brush = new SolidColorBrush(Color.FromArgb((byte)(Clamp(opacity) * 255), color.R, color.G, color.B));
            brush.Freeze();
            return brush;
        }

        private static Brush Glow(Color color, double opacity)
        {
            var brush = new RadialGradientBrush(
                Color.FromArgb((byte)(Clamp(opacity) * 255), color.R, color.G, color.B),
                Color.FromArgb(0, color.R, color.G, color.B));
            brush.Freeze();
            return brush;
        }

        private static Color Mix(Color a, Color b, double p)
        {
            p = Clamp(p);
            return Color.FromRgb((byte)(a.R + (b.R - a.R) * p), (byte)(a.G + (b.G - a.G) * p), (byte)(a.B + (b.B - a.B) * p));
        }

        private static double Clamp(double v) => v < 0 ? 0 : v > 1 ? 1 : v;
        private static double EaseOut(double v) => 1 - Math.Pow(1 - Clamp(v), 3);
        private static double EaseIn(double v) => Math.Pow(Clamp(v), 2);
        private static double Bump(double v) => v <= 0 || v >= 1 ? 0 : Math.Sin(v * Math.PI);

        private static double EaseOutBack(double v)
        {
            if (v <= 0) return 0;
            double p = Clamp(v) - 1;
            return 1 + 2.7 * p * p * p + 1.7 * p * p;
        }
    }
}
