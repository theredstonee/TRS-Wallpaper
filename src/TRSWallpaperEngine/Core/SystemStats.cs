using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json.Serialization;
using System.Windows.Forms;

namespace TRSWallpaperEngine.Core;

/// <summary>Snapshot of live system metrics pushed to monitor-style wallpapers.</summary>
public sealed class StatsSnapshot
{
    [JsonPropertyName("cpu")] public double Cpu { get; set; }            // %
    [JsonPropertyName("ram")] public double Ram { get; set; }            // %
    [JsonPropertyName("ramUsedGb")] public double RamUsedGb { get; set; }
    [JsonPropertyName("ramTotalGb")] public double RamTotalGb { get; set; }
    [JsonPropertyName("disk")] public double Disk { get; set; }          // %
    [JsonPropertyName("diskUsedGb")] public double DiskUsedGb { get; set; }
    [JsonPropertyName("diskTotalGb")] public double DiskTotalGb { get; set; }
    [JsonPropertyName("net")] public double Net { get; set; }            // % of recent peak throughput
    [JsonPropertyName("netDownMbps")] public double NetDownMbps { get; set; }
    [JsonPropertyName("netUpMbps")] public double NetUpMbps { get; set; }
    [JsonPropertyName("time")] public string Time { get; set; } = "";
    [JsonPropertyName("date")] public string Date { get; set; } = "";
}

/// <summary>
/// Reads CPU/RAM/Disk/Battery without third-party dependencies.
/// CPU uses a PerformanceCounter (needs a warm-up read); RAM uses GlobalMemoryStatusEx.
/// </summary>
public sealed class SystemStats : IDisposable
{
    private readonly PerformanceCounter? _cpu;
    private readonly string _systemDriveRoot;

    // Network throughput tracking.
    private long _prevRx, _prevTx, _prevTicks;
    private double _netPeak = 1.0; // Mbps, adapts to recent activity

    public SystemStats()
    {
        try
        {
            _cpu = new PerformanceCounter("Processor", "% Processor Time", "_Total", readOnly: true);
            _cpu.NextValue(); // discard the first (always 0) reading
        }
        catch
        {
            _cpu = null;
        }
        _systemDriveRoot = Path.GetPathRoot(Environment.SystemDirectory) ?? "C:\\";
        (_prevRx, _prevTx) = ReadNetTotals();
        _prevTicks = Environment.TickCount64;
    }

    private static (long rx, long tx) ReadNetTotals()
    {
        long rx = 0, tx = 0;
        try
        {
            foreach (var ni in System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != System.Net.NetworkInformation.OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType == System.Net.NetworkInformation.NetworkInterfaceType.Loopback) continue;
                var s = ni.GetIPv4Statistics();
                rx += s.BytesReceived;
                tx += s.BytesSent;
            }
        }
        catch { }
        return (rx, tx);
    }

    public StatsSnapshot Read()
    {
        var now = DateTime.Now;
        var snap = new StatsSnapshot
        {
            Time = now.ToString("HH:mm"),
            Date = now.ToString("ddd, dd.MM.yyyy")
        };

        try { snap.Cpu = Math.Clamp(Math.Round(_cpu?.NextValue() ?? 0, 1), 0, 100); } catch { }

        var mem = new MEMORYSTATUSEX();
        if (GlobalMemoryStatusEx(mem))
        {
            double totalGb = mem.ullTotalPhys / 1073741824.0;
            double availGb = mem.ullAvailPhys / 1073741824.0;
            snap.RamTotalGb = Math.Round(totalGb, 1);
            snap.RamUsedGb = Math.Round(totalGb - availGb, 1);
            snap.Ram = Math.Clamp((double)mem.dwMemoryLoad, 0, 100);
        }

        try
        {
            var drive = new DriveInfo(_systemDriveRoot);
            if (drive.IsReady)
            {
                double totalGb = drive.TotalSize / 1073741824.0;
                double freeGb = drive.TotalFreeSpace / 1073741824.0;
                snap.DiskTotalGb = Math.Round(totalGb, 1);
                snap.DiskUsedGb = Math.Round(totalGb - freeGb, 1);
                snap.Disk = totalGb > 0 ? Math.Clamp(Math.Round((totalGb - freeGb) / totalGb * 100, 1), 0, 100) : 0;
            }
        }
        catch { }

        try
        {
            var (rx, tx) = ReadNetTotals();
            long ticks = Environment.TickCount64;
            double secs = Math.Max(0.001, (ticks - _prevTicks) / 1000.0);
            double down = Math.Max(0, (rx - _prevRx)) * 8 / 1_000_000.0 / secs; // Mbit/s
            double up = Math.Max(0, (tx - _prevTx)) * 8 / 1_000_000.0 / secs;
            _prevRx = rx; _prevTx = tx; _prevTicks = ticks;

            double total = down + up;
            // Adaptive peak: rise instantly, decay slowly, never below 1 Mbps.
            _netPeak = Math.Max(1.0, Math.Max(total, _netPeak * 0.92));

            snap.NetDownMbps = Math.Round(down, down < 10 ? 1 : 0);
            snap.NetUpMbps = Math.Round(up, up < 10 ? 1 : 0);
            snap.Net = Math.Clamp(Math.Round(total / _netPeak * 100, 0), 0, 100);
        }
        catch { }

        return snap;
    }

    public void Dispose() => _cpu?.Dispose();

    [StructLayout(LayoutKind.Sequential)]
    private sealed class MEMORYSTATUSEX
    {
        public uint dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
        public uint dwMemoryLoad;
        public ulong ullTotalPhys;
        public ulong ullAvailPhys;
        public ulong ullTotalPageFile;
        public ulong ullAvailPageFile;
        public ulong ullTotalVirtual;
        public ulong ullAvailVirtual;
        public ulong ullAvailExtendedVirtual;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool GlobalMemoryStatusEx([In, Out] MEMORYSTATUSEX lpBuffer);
}
