using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Text.Json;
using System.Windows.Threading;
using TRSLiveDesktop.Core;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace TRSLiveDesktop.Services;

public sealed class NowPlaying : IDisposable
{
    private const int CoverSize = 640;
    private const ulong MaxCoverBytes = 12 * 1024 * 1024;
    private const double SeekTolerance = 1.5;

    private readonly DispatcherTimer _timer;
    private GlobalSystemMediaTransportControlsSessionManager? _sessions;
    private bool _reading;
    private bool _failed;
    private string _track = "";
    private string? _cover;
    private int _coverAttempts;
    private bool _playing;
    private double _position;
    private double _duration;
    private DateTime _sentAt;

    public event Action<string>? Changed;

    public string? Json { get; private set; }

    public NowPlaying()
    {
        _timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        _timer.Tick += async (_, _) => await ReadAsync();
    }

    public bool Running
    {
        get => _timer.IsEnabled;
        set
        {
            if (value == _timer.IsEnabled) return;
            _timer.IsEnabled = value;
            if (value) _ = ReadAsync();
        }
    }

    private async Task ReadAsync()
    {
        if (_reading) return;
        _reading = true;
        try
        {
            _sessions ??= await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
            var session = ChooseSession();
            if (session is null) Publish("", null, null, null, false, 0, 0);
            else await ReadSessionAsync(session);
            _failed = false;
        }
        catch (Exception ex)
        {
            if (!_failed) AppLog.Write("Song", ex);
            _failed = true;
            _sessions = null;
        }
        finally { _reading = false; }
    }

    private GlobalSystemMediaTransportControlsSession? ChooseSession()
    {
        var all = _sessions!.GetSessions();
        return all.Where(IsPlaying).OrderByDescending(IsSpotify).FirstOrDefault()
            ?? all.FirstOrDefault(IsSpotify)
            ?? _sessions.GetCurrentSession();
    }

    private static bool IsSpotify(GlobalSystemMediaTransportControlsSession session)
        => session.SourceAppUserModelId.Contains("spotify", StringComparison.OrdinalIgnoreCase);

    private static bool IsPlaying(GlobalSystemMediaTransportControlsSession session)
        => session.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;

    private async Task ReadSessionAsync(GlobalSystemMediaTransportControlsSession session)
    {
        var media = await session.TryGetMediaPropertiesAsync();
        bool playing = IsPlaying(session);
        var timeline = session.GetTimelineProperties();
        double duration = (timeline.EndTime - timeline.StartTime).TotalSeconds;
        double position = (timeline.Position - timeline.StartTime).TotalSeconds;
        if (playing && timeline.LastUpdatedTime.Year > 2000)
            position += (DateTimeOffset.Now - timeline.LastUpdatedTime).TotalSeconds * (session.GetPlaybackInfo().PlaybackRate ?? 1);
        position = Math.Clamp(position, 0, Math.Max(0, duration));

        var track = $"{session.SourceAppUserModelId}\n{media.Title}\n{media.Artist}";
        if (track != _track)
        {
            _cover = null;
            _coverAttempts = 0;
        }
        if (_cover is null && _coverAttempts < 5)
        {
            _coverAttempts++;
            _cover = await ReadCoverAsync(media.Thumbnail);
            if (_cover is not null) Json = null;
        }
        Publish(track, media.Title, media.Artist, media.AlbumTitle, playing, position, duration);
    }

    private static async Task<string?> ReadCoverAsync(IRandomAccessStreamReference? reference)
    {
        if (reference is null) return null;
        try
        {
            using var stream = await reference.OpenReadAsync();
            if (stream.Size is 0 or > MaxCoverBytes) return null;
            using var source = Image.FromStream(stream.AsStreamForRead());
            int side = Math.Min(source.Width, source.Height), size = Math.Min(CoverSize, side);
            using var square = new Bitmap(size, size);
            using (var g = Graphics.FromImage(square))
            {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.DrawImage(source, new Rectangle(0, 0, size, size),
                    new Rectangle((source.Width - side) / 2, (source.Height - side) / 2, side, side), GraphicsUnit.Pixel);
            }
            using var target = new MemoryStream();
            square.Save(target, ImageFormat.Jpeg);
            return "data:image/jpeg;base64," + Convert.ToBase64String(target.ToArray());
        }
        catch { return null; }
    }

    private void Publish(string track, string? title, string? artist, string? album, bool playing, double position, double duration)
    {
        double expected = _position + (_playing ? (DateTime.UtcNow - _sentAt).TotalSeconds : 0);
        bool same = track == _track && playing == _playing && Math.Abs(duration - _duration) < 1
            && Math.Abs(Math.Min(expected, duration) - position) < SeekTolerance;
        if (same && Json is not null) return;

        (_track, _playing, _position, _duration, _sentAt) = (track, playing, position, duration, DateTime.UtcNow);
        Json = JsonSerializer.Serialize(new
        {
            type = "media",
            data = track.Length == 0 ? null : new { title, artist, album, playing, position, duration, cover = _cover }
        });
        Changed?.Invoke(Json);
    }

    public string? Current()
    {
        var last = Json;
        Json = null;
        _ = ReadAsync();
        return last;
    }

    public void Dispose() => Running = false;
}
