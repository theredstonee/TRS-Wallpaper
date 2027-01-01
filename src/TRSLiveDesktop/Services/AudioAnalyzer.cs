using System.Windows.Threading;
using NAudio.CoreAudioApi;
using NAudio.Dsp;
using NAudio.Wave;
using TRSLiveDesktop.Core;

#pragma warning disable CS0618

namespace TRSLiveDesktop.Services;

public sealed record AudioFrame(double[] Bands, double Bass, double Level);

public sealed class AudioAnalyzer : IDisposable
{
    public const int BandCount = 64;
    private const int FftPower = 11;
    private const int FftSize = 1 << FftPower;
    private static readonly TimeSpan SilenceAfter = TimeSpan.FromMilliseconds(120);

    private readonly object _gate = new();
    private readonly float[] _samples = new float[FftSize];
    private readonly Complex[] _fft = new Complex[FftSize];
    private readonly double[] _bands = new double[BandCount];
    private readonly DispatcherTimer _frameTimer;
    private readonly DispatcherTimer _deviceTimer;

    private WasapiLoopbackCapture? _capture;
    private string? _deviceId;
    private int _position;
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
        _deviceTimer.Tick += (_, _) => FollowDefaultDevice();
    }

    public bool Running
    {
        get => _frameTimer.IsEnabled;
        set
        {
            if (value == _frameTimer.IsEnabled) return;
            _frameTimer.IsEnabled = value;
            _deviceTimer.IsEnabled = value;
            if (value) FollowDefaultDevice();
            else StopCapture();
        }
    }

    private void FollowDefaultDevice()
    {
        try
        {
            using var devices = new MMDeviceEnumerator();
            if (!devices.HasDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia))
            {
                StopCapture();
                return;
            }

            var device = devices.GetDefaultAudioEndpoint(DataFlow.Render, Role.Multimedia);
            if (_capture?.CaptureState == CaptureState.Capturing && device.ID == _deviceId) return;

            StopCapture();
            _deviceId = device.ID;
            _capture = new WasapiLoopbackCapture(device);
            _capture.DataAvailable += OnData;
            _capture.StartRecording();
            _failed = false;
        }
        catch (Exception ex)
        {
            if (!_failed) AppLog.Write("Ton", ex);
            _failed = true;
            StopCapture();
        }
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

    public void Dispose()
    {
        Running = false;
        StopCapture();
    }
}
