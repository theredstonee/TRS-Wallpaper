using System.Windows.Threading;
using NAudio.CoreAudioApi;
using NAudio.Dsp;
using NAudio.Wave;
using TRSLiveDesktop.Core;

#pragma warning disable CS0618

namespace TRSLiveDesktop.Services;

public sealed record AudioFrame(double[] Bands, double Bass, double Level);

public sealed record AudioOutput(string Id, string Name);

public sealed class AudioAnalyzer : IDisposable
{
    public const int BandCount = 64;
    private const int FftPower = 11;
    private const int FftSize = 1 << FftPower;
    private const double Audible = 0.0005;
    private const int TicksUntilSwitch = 6;
    private static readonly TimeSpan SilenceAfter = TimeSpan.FromMilliseconds(120);

    private sealed class Output(MMDevice device, string name)
    {
        public MMDevice Device { get; } = device;
        public string Name { get; } = name;
        public double Level { get; set; }
    }

    private readonly object _gate = new();
    private readonly float[] _samples = new float[FftSize];
    private readonly Complex[] _fft = new Complex[FftSize];
    private readonly double[] _bands = new double[BandCount];
    private readonly Dictionary<string, Output> _outputs = new();
    private readonly DispatcherTimer _frameTimer;
    private readonly DispatcherTimer _deviceTimer;
    private readonly DispatcherTimer _levelTimer;

    private WasapiLoopbackCapture? _capture;
    private string? _deviceId;
    private string _defaultId = "";
    private string _wanted = "";
    private int _position;
    private int _louderTicks;
    private DateTime _lastPacket;
    private double _peak = 0.05;
    private bool _failed;
    private bool _quiet;

    public event Action<AudioFrame>? Frame;

    public AudioAnalyzer()
    {
        _frameTimer = new DispatcherTimer(DispatcherPriority.Input) { Interval = TimeSpan.FromMilliseconds(20) };
        _frameTimer.Tick += (_, _) => Publish();
        _deviceTimer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
        _deviceTimer.Tick += (_, _) => { RefreshOutputs(); FollowOutput(); };
        _levelTimer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
        _levelTimer.Tick += (_, _) => { ReadLevels(); FollowOutput(); };
    }

    public string? ListeningTo => _deviceId is not null && _outputs.TryGetValue(_deviceId, out var output) ? output.Name : null;

    public string WantedOutput
    {
        get => _wanted;
        set
        {
            _wanted = value;
            if (Running) FollowOutput();
        }
    }

    public bool Running
    {
        get => _frameTimer.IsEnabled;
        set
        {
            if (value == _frameTimer.IsEnabled) return;
            _frameTimer.IsEnabled = value;
            _deviceTimer.IsEnabled = value;
            _levelTimer.IsEnabled = value;
            if (value)
            {
                RefreshOutputs();
                ReadLevels();
                FollowOutput();
            }
            else
            {
                StopCapture();
                ClearOutputs();
            }
        }
    }

    // Ausgänge
    public static IReadOnlyList<AudioOutput> ListOutputs()
    {
        var list = new List<AudioOutput>();
        try
        {
            using var devices = new MMDeviceEnumerator();
            foreach (var device in devices.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
                using (device) list.Add(new AudioOutput(device.ID, device.FriendlyName));
        }
        catch (Exception ex) { AppLog.Write("Ton", ex); }
        return list.OrderBy(o => o.Name, StringComparer.CurrentCultureIgnoreCase).ToList();
    }

    private void RefreshOutputs()
    {
        try
        {
            using var devices = new MMDeviceEnumerator();
            _defaultId = "";
            if (devices.HasDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia))
                using (var standard = devices.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia)) _defaultId = standard.ID;

            var seen = new HashSet<string>();
            foreach (var device in devices.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
            {
                seen.Add(device.ID);
                if (_outputs.ContainsKey(device.ID)) device.Dispose();
                else _outputs[device.ID] = new Output(device, device.FriendlyName);
            }

            foreach (var id in _outputs.Keys.Where(id => !seen.Contains(id)).ToList())
            {
                if (id == _deviceId) StopCapture();
                _outputs[id].Device.Dispose();
                _outputs.Remove(id);
            }
        }
        catch (Exception ex) { Report(ex); }
    }

    private void ReadLevels()
    {
        foreach (var output in _outputs.Values)
        {
            double level = 0;
            try { level = output.Device.AudioMeterInformation.MasterPeakValue; }
            catch { }
            output.Level = level < Audible ? output.Level * 0.5 : output.Level * 0.7 + level * 0.3;
        }
    }

    private string? ChooseOutput()
    {
        if (_wanted.Length > 0 && _outputs.ContainsKey(_wanted)) return _wanted;

        var loudest = _outputs.MaxBy(o => o.Value.Level);
        var current = _deviceId is not null ? _outputs.GetValueOrDefault(_deviceId) : null;
        if (loudest.Value is null || loudest.Value.Level < Audible)
            return current is not null ? _deviceId : _outputs.ContainsKey(_defaultId) ? _defaultId : _outputs.Keys.FirstOrDefault();

        if (current is null || current.Level < Audible) return loudest.Key;

        _louderTicks = loudest.Key != _deviceId && loudest.Value.Level > current.Level * 2 ? _louderTicks + 1 : 0;
        return _louderTicks >= TicksUntilSwitch ? loudest.Key : _deviceId;
    }

    private void FollowOutput()
    {
        var id = ChooseOutput();
        if (id is null)
        {
            StopCapture();
            return;
        }
        if (id == _deviceId && _capture?.CaptureState is CaptureState.Capturing or CaptureState.Starting) return;

        try
        {
            StopCapture();
            _deviceId = id;
            _louderTicks = 0;
            _capture = new WasapiLoopbackCapture(_outputs[id].Device);
            _capture.DataAvailable += OnData;
            _capture.StartRecording();
            _failed = false;
            AppLog.Info("Ton", "Hört auf " + _outputs[id].Name);
        }
        catch (Exception ex)
        {
            Report(ex);
            StopCapture();
        }
    }

    private void Report(Exception ex)
    {
        if (!_failed) AppLog.Write("Ton", ex);
        _failed = true;
    }

    private void OnData(object? sender, WaveInEventArgs e)
    {
        if (sender is not WasapiLoopbackCapture capture) return;
        int channels = capture.WaveFormat.Channels;
        int frameSize = capture.WaveFormat.BlockAlign;
        if (capture.WaveFormat.BitsPerSample != 32) return;

        lock (_gate)
        {
            for (int offset = 0; offset + frameSize <= e.BytesRecorded; offset += frameSize)
            {
                float sum = 0;
                for (int c = 0; c < channels; c++) sum += BitConverter.ToSingle(e.Buffer, offset + c * 4);
                _samples[_position] = sum / channels;
                _position = (_position + 1) % FftSize;
            }
            if (e.BytesRecorded > 0) _lastPacket = DateTime.UtcNow;
        }
    }

    private void Publish()
    {
        var frame = Analyze();
        bool quiet = frame.Bands.All(b => b == 0);
        if (!quiet || !_quiet) Frame?.Invoke(frame);
        _quiet = quiet;
    }

    private AudioFrame Analyze()
    {
        double rate = _capture?.WaveFormat.SampleRate ?? 48000;
        bool silent;
        lock (_gate)
        {
            silent = DateTime.UtcNow - _lastPacket > SilenceAfter;
            for (int i = 0; i < FftSize; i++)
            {
                _fft[i].X = silent ? 0 : _samples[(_position + i) % FftSize] * (float)FastFourierTransform.HannWindow(i, FftSize);
                _fft[i].Y = 0;
            }
        }
        if (!silent) FastFourierTransform.FFT(true, FftPower, _fft);

        double max = 0;
        var target = new double[BandCount];
        for (int band = 0; band < BandCount; band++)
        {
            int from = BinOf(band, rate), to = Math.Max(from + 1, BinOf(band + 1, rate));
            double value = 0;
            for (int bin = from; bin < to && bin < FftSize / 2; bin++)
                value = Math.Max(value, Math.Sqrt(_fft[bin].X * _fft[bin].X + _fft[bin].Y * _fft[bin].Y));
            target[band] = value * (1 + band * 0.06);
            max = Math.Max(max, target[band]);
        }

        _peak = Math.Max(0.004, Math.Max(max, _peak * 0.995));
        for (int band = 0; band < BandCount; band++)
        {
            double value = Math.Min(1, Math.Pow(target[band] / _peak, 0.6));
            _bands[band] = value > _bands[band] ? _bands[band] + (value - _bands[band]) * 0.65 : _bands[band] * 0.86;
            if (_bands[band] < 0.002) _bands[band] = 0;
        }

        var rounded = _bands.Select(b => Math.Round(b, 3)).ToArray();
        return new AudioFrame(rounded, Math.Round(rounded.Take(10).Average(), 3), Math.Round(rounded.Average(), 3));
    }

    private static int BinOf(int band, double rate)
        => (int)(35 * Math.Pow(15000.0 / 35, band / (double)BandCount) / rate * FftSize) + 1;

    private void StopCapture()
    {
        var capture = _capture;
        _capture = null;
        _deviceId = null;
        if (capture is null) return;
        capture.DataAvailable -= OnData;
        try { capture.Dispose(); } catch { }
    }

    private void ClearOutputs()
    {
        foreach (var output in _outputs.Values) output.Device.Dispose();
        _outputs.Clear();
    }

    public void Dispose()
    {
        Running = false;
        StopCapture();
        ClearOutputs();
    }
}
