using System.IO;

namespace TRSLiveDesktop.Core;

public static class AppLog
{
    private const long MaxBytes = 512 * 1024;
    private static readonly object Gate = new();

    public static void Write(string area, Exception ex) => Write(area, ex, AppPaths.LogFile);

    public static void Info(string area, string message) => Append(area, message, AppPaths.LogFile);

    public static void Write(string area, Exception ex, string file) => Append(area, ex.ToString(), file);

    private static void Append(string area, string message, string file)
    {
        try
        {
            lock (Gate)
            {
                if (File.Exists(file) && new FileInfo(file).Length > MaxBytes) File.Delete(file);
                File.AppendAllText(file, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} [{area}] {message}{Environment.NewLine}");
            }
        }
        catch { }
    }
}
