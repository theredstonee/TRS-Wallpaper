using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace TRSIntro
{
    public static class Program
    {
        private const int HardLimitMs = 9000;

        [STAThread]
        public static int Main(string[] args)
        {
            try
            {
                if (args.Length == 2 && args[0] == "--render")
                {
                    RenderAssets(args[1]);
                    return 0;
                }
                if (!SystemParameters.ClientAreaAnimation) return 0;

                new Thread(() => { Thread.Sleep(HardLimitMs); Environment.Exit(0); }) { IsBackground = true }.Start();
                new Application().Run(new IntroWindow());
                return 0;
            }
            catch { return 1; }
        }

        private static void RenderAssets(string folder)
        {
            Directory.CreateDirectory(folder);
            foreach (var time in new[] { 0.45, 0.95, 1.12, 1.4, 1.9, 2.6, 3.4 })
                Save(Path.Combine(folder, "frame-" + (int)(time * 1000) + ".png"), (int)Scene.Width, (int)Scene.Height,
                    dc => new Scene().Draw(dc, time));
            Save(Path.Combine(folder, "wizard.png"), 328, 628, dc => Scene.DrawWizardImage(dc, 328, 628));
            Save(Path.Combine(folder, "wizard-small.png"), 116, 116, dc => Scene.DrawSmallImage(dc, 116));
        }

        private static void Save(string path, int width, int height, Action<DrawingContext> draw)
        {
            var visual = new DrawingVisual();
            using (var dc = visual.RenderOpen()) draw(dc);
            var bitmap = new RenderTargetBitmap(width, height, 96, 96, PixelFormats.Pbgra32);
            bitmap.Render(visual);
            var encoder = new PngBitmapEncoder();
            encoder.Frames.Add(BitmapFrame.Create(bitmap));
            using (var file = File.Create(path)) encoder.Save(file);
        }
    }

    public sealed class IntroWindow : Window
    {
        private const int AnyProcess = -1;

        [DllImport("user32.dll")]
        private static extern bool AllowSetForegroundWindow(int processId);

        public IntroWindow()
        {
            Title = "TRS Live Desktop";
            Width = Scene.Width;
            Height = Scene.Height;
            WindowStyle = WindowStyle.None;
            ResizeMode = ResizeMode.NoResize;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Topmost = true;
            Cursor = Cursors.Hand;
            Content = new SceneView(Close);
            MouseDown += (s, e) => Close();
            KeyDown += (s, e) => Close();
            Loaded += (s, e) => Activate();
            Closing += (s, e) => AllowSetForegroundWindow(AnyProcess);
        }
    }

    public sealed class SceneView : FrameworkElement
    {
        private readonly Scene _scene = new Scene();
        private readonly Action _finished;
        private TimeSpan? _start;
        private double _time;
        private bool _done;

        public SceneView(Action finished)
        {
            _finished = finished;
            CompositionTarget.Rendering += OnFrame;
        }

        private void OnFrame(object sender, EventArgs e)
        {
            var now = ((RenderingEventArgs)e).RenderingTime;
            if (_start == null) _start = now;
            _time = (now - _start.Value).TotalSeconds;
            if (_time >= Scene.Duration && !_done)
            {
                _done = true;
                CompositionTarget.Rendering -= OnFrame;
                _finished();
                return;
            }
            InvalidateVisual();
        }

        protected override void OnRender(DrawingContext dc) => _scene.Draw(dc, _time);
    }
}
