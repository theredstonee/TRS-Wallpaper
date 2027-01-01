namespace TRSLiveDesktop.Core;

public static class Transitions
{
    public const string Off = "off";
    private const string Random = "random";
    private const string Match = "match";

    private static readonly string[] Styles = { "shatter", "tiles", "page", "ball", "fall", "strips", "burn", "vortex", "melt" };

    public static bool IsStyle(string? value) => value is not null && Styles.Contains(value);

    public static bool IsSetting(string value) => IsStyle(value) || value is Off or Random or Match;

    public static string Resolve(string setting, WallpaperManifest? from, WallpaperManifest to)
    {
        if (setting == Off) return Off;
        if (IsStyle(from?.LeaveWith)) return from!.LeaveWith!;
        if (IsStyle(to.ArriveWith)) return to.ArriveWith!;
        if (setting == Match && IsStyle(to.Transition)) return to.Transition!;
        return IsStyle(setting) ? setting : Styles[System.Random.Shared.Next(Styles.Length)];
    }
}
