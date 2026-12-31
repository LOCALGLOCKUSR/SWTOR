using System.Diagnostics;
using System.Net.Http.Headers;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.WinForms;

namespace Holocom;

internal static class Program
{
    internal const int Port = 43187;
    internal static readonly string Root = AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
    internal static readonly string Node = Path.Combine(Root, "runtime", "node.exe");
    internal static readonly string AppDir = Path.Combine(Root, "app");
    internal static readonly bool Play = Environment.GetCommandLineArgs().Any(arg => arg.Equals("--play", StringComparison.OrdinalIgnoreCase));

    [STAThread]
    private static void Main()
    {
        try
        {
            using var mutex = new Mutex(true, @"Local\HolocomDesktop", out var created);
            if (!created)
            {
                Native.ShowExisting();
                if (Play) GameLaunch.Start();
                return;
            }

            ApplicationConfiguration.Initialize();
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += (_, args) => Log.Write(args.Exception);
            AppDomain.CurrentDomain.UnhandledException += (_, args) =>
            {
                if (args.ExceptionObject is Exception error) Log.Write(error);
            };
            Application.Run(new HolocomWindow());
        }
        catch (Exception error)
        {
            Log.Write(error);
            MessageBox.Show(
                "Holocom could not start.\r\n\r\n" + error.Message + "\r\n\r\nLog: " + Log.Path,
                "Holocom",
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
        }
    }
}

internal static class Log
{
    public static readonly string Path = System.IO.Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Holocom",
        "holocom.log");

    public static void Write(string message)
    {
        try
        {
            Directory.CreateDirectory(System.IO.Path.GetDirectoryName(Path)!);
            File.AppendAllText(Path, $"{DateTime.Now:yyyy-MM-dd HH:mm:ss} {message}\r\n");
        }
        catch
        {
            // Logging must never stop the app.
        }
    }

    public static void Write(Exception error) => Write(error.ToString());
}

internal sealed class HolocomWindow : Form
{
    private WebView2? view;
    private readonly Label status = new()
    {
        Dock = DockStyle.Fill,
        TextAlign = ContentAlignment.MiddleCenter,
        ForeColor = Color.FromArgb(232, 214, 170),
        BackColor = Color.FromArgb(12, 14, 22),
        Font = new Font("Segoe UI", 12f),
        Text = "Holocom is starting…",
    };
    private readonly NotifyIcon tray = new();
    private readonly System.Windows.Forms.Timer watch = new() { Interval = 2000 };
    private readonly SayWindow say = new();
    private const int SayHotkey = 1;
    private Process? server;
    private bool allowClose;
    private bool sawServer;
    private int missedChecks;

    public HolocomWindow()
    {
        Text = "Holocom";
        Width = 1280;
        Height = 860;
        MinimumSize = new Size(980, 700);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(12, 14, 22);
        Icon = LoadIcon();
        Controls.Add(status);

        tray.Icon = Icon;
        tray.Text = "Holocom";
        tray.Visible = true;
        tray.DoubleClick += (_, _) => Reveal();
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("Open Holocom", null, (_, _) => Reveal());
        tray.ContextMenuStrip.Items.Add("Play SWTOR", null, (_, _) => LaunchGame());
        tray.ContextMenuStrip.Items.Add("Write a stream bubble (Ctrl+Shift+Enter)", null, (_, _) => say.Open());
        tray.ContextMenuStrip.Items.Add("Quit", null, (_, _) => Quit());

        watch.Tick += async (_, _) => await WatchServer();
        Shown += async (_, _) => await StartAsync();
        FormClosing += OnFormClosing;
        Log.Write("Holocom window opened.");
    }

    protected override void OnHandleCreated(EventArgs args)
    {
        base.OnHandleCreated(args);
        // Ctrl + Shift + Enter, without auto-repeat.
        if (!Native.RegisterHotKey(Handle, SayHotkey, 0x0002 | 0x0004 | 0x4000, (uint)Keys.Enter))
        {
            Log.Write("Ctrl+Shift+Enter is already used by another program.");
        }
    }

    protected override void OnHandleDestroyed(EventArgs args)
    {
        Native.UnregisterHotKey(Handle, SayHotkey);
        base.OnHandleDestroyed(args);
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == 0x0312 && message.WParam == SayHotkey)
        {
            say.Open();
            return;
        }
        base.WndProc(ref message);
    }

    private static Icon LoadIcon()
    {
        try
        {
            var extracted = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            if (extracted is not null) return extracted;
        }
        catch (Exception error)
        {
            Log.Write(error);
        }

        try
        {
            var file = System.IO.Path.Combine(Program.Root, "holocom.ico");
            if (File.Exists(file)) return new Icon(file);
        }
        catch (Exception error)
        {
            Log.Write(error);
        }

        return SystemIcons.Application;
    }

    private async Task StartAsync()
    {
        try
        {
            ShortcutRepair.Apply();
            status.Text = "Holocom is checking for updates…";
            if (await UpdateCheck.TryStart())
            {
                allowClose = true;
                Close();
                return;
            }

            status.Text = "Holocom is starting…";
            await EnsureServer();
            await OpenView();
            watch.Start();
            if (Program.Play) LaunchGame();
        }
        catch (Exception error)
        {
            Log.Write(error);
            status.Text = error.Message;
            MessageBox.Show(this, error.Message + "\r\n\r\nLog: " + Log.Path, "Holocom", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private async Task EnsureServer()
    {
        if (await ServerReady())
        {
            sawServer = true;
            Log.Write("Holocom service is already responding.");
            return;
        }

        if (!File.Exists(Program.Node) || !File.Exists(System.IO.Path.Combine(Program.AppDir, "server.js")))
        {
            throw new InvalidOperationException("This Holocom install is incomplete. Run Holocom-Setup.exe again.");
        }

        var start = new ProcessStartInfo(Program.Node, "server.js")
        {
            WorkingDirectory = Program.AppDir,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        start.Environment["HOLOCOM_AUTO"] = "1";
        start.Environment["PORT"] = Program.Port.ToString();
        start.Environment["HOSTNAME"] = "127.0.0.1";
        server = Process.Start(start) ?? throw new InvalidOperationException("Holocom did not start.");
        Log.Write("Holocom service started.");

        for (var attempt = 0; attempt < 60; attempt++)
        {
            if (server.HasExited)
            {
                throw new InvalidOperationException("The Holocom service stopped during startup. Run Holocom-Setup.exe again.");
            }
            if (await ServerReady())
            {
                sawServer = true;
                Log.Write("Holocom service is ready.");
                return;
            }
            await Task.Delay(500);
        }

        throw new InvalidOperationException("Holocom did not start. Run Holocom-Setup.exe again.");
    }

    private async Task OpenView()
    {
        try
        {
            view = new WebView2 { Dock = DockStyle.Fill };
            Controls.Add(view);
            var data = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Holocom", "webview");
            Directory.CreateDirectory(data);
            var environment = await Microsoft.Web.WebView2.Core.CoreWebView2Environment.CreateAsync(null, data);
            await view.EnsureCoreWebView2Async(environment);
            view.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
            view.CoreWebView2.Settings.AreDevToolsEnabled = false;
            view.CoreWebView2.Settings.IsStatusBarEnabled = false;
            view.CoreWebView2.NewWindowRequested += (_, args) =>
            {
                args.Handled = true;
                Process.Start(new ProcessStartInfo(args.Uri) { UseShellExecute = true });
            };
            view.CoreWebView2.Navigate($"http://127.0.0.1:{Program.Port}/?app=1");
            status.Visible = false;
            view.BringToFront();
            Log.Write("Holocom window is ready.");
        }
        catch (Exception error)
        {
            Log.Write(error);
            EdgeApp.Open();
            status.Text = "Holocom is open in an app window.";
        }
    }

    private async Task WatchServer()
    {
        if (!sawServer) return;
        if (server is { HasExited: true })
        {
            Log.Write("The Holocom service stopped.");
            allowClose = true;
            Quit();
            return;
        }

        if (await ServerReady())
        {
            missedChecks = 0;
            return;
        }

        missedChecks += 1;
        if (missedChecks < 8) return;
        Log.Write("The Holocom service stopped responding.");
        allowClose = true;
        Quit();
    }

    private void LaunchGame()
    {
        try
        {
            GameLaunch.Start();
        }
        catch (Exception error)
        {
            Log.Write(error);
            MessageBox.Show(this, error.Message, "Holocom", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private void Reveal()
    {
        Show();
        WindowState = FormWindowState.Normal;
        Activate();
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs args)
    {
        if (allowClose) return;
        args.Cancel = true;
        Hide();
    }

    private void Quit()
    {
        allowClose = true;
        watch.Stop();
        tray.Visible = false;
        try
        {
            if (server is { HasExited: false }) server.Kill(true);
        }
        catch
        {
            // The game watcher may already have stopped the local server.
        }
        Close();
    }

    internal static async Task<bool> ServerReady()
    {
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(5) };
            using var response = await client.GetAsync($"http://127.0.0.1:{Program.Port}/api/health");
            return response.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }
}

internal static class GameLaunch
{
    public static void Start()
    {
        var start = new ProcessStartInfo(Program.Node, $"\"{System.IO.Path.Combine(Program.Root, "launch-game.cjs")}\"")
        {
            WorkingDirectory = Program.Root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardError = true,
        };
        using var process = Process.Start(start) ?? throw new InvalidOperationException("SWTOR could not be launched.");
        var error = process.StandardError.ReadToEnd();
        process.WaitForExit(15000);
        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException(string.IsNullOrWhiteSpace(error) ? "SWTOR was not found. Set the path to swtor.exe in Holocom." : error.Trim());
        }
    }
}

internal static class EdgeApp
{
    public static void Open()
    {
        var candidates = new[]
        {
            System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
            System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
        };
        var edge = candidates.FirstOrDefault(File.Exists);
        if (edge is null) throw new InvalidOperationException("Holocom needs Microsoft Edge to show its window.");
        Process.Start(new ProcessStartInfo(edge, $"--app=http://127.0.0.1:{Program.Port}/?app=1 --window-size=1280,860")
        {
            UseShellExecute = false,
        });
    }
}

internal static class UpdateCheck
{
    public static async Task<bool> TryStart()
    {
        if (Environment.GetEnvironmentVariable("HOLOCOM_SKIP_UPDATE") == "1") return false;
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
            client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("Holocom", "0.7"));
            client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
            using var response = await client.GetAsync("https://api.github.com/repos/LOCALGLOCKUSR/SWTOR/releases/latest");
            if (!response.IsSuccessStatusCode) return false;
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var latest = doc.RootElement.GetProperty("tag_name").GetString() ?? "";
            if (!IsNewer(latest, InstalledVersion())) return false;

            using var download = new HttpClient { Timeout = TimeSpan.FromMinutes(5) };
            var zipBytes = await download.GetByteArrayAsync("https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip");
            if (zipBytes.Length < 1_000_000 || zipBytes[0] != (byte)'P' || zipBytes[1] != (byte)'K') return false;

            var zip = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "Holocom-Windows-update.zip");
            await File.WriteAllBytesAsync(zip, zipBytes);
            var script = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "holocom-update.ps1");
            var relaunch = Program.Play ? "--play" : "";
            await File.WriteAllTextAsync(script, UpdateScript(zip, relaunch), new UTF8Encoding(false));
            Process.Start(new ProcessStartInfo("powershell.exe", $"-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{script}\"")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
            });
            return true;
        }
        catch (Exception error)
        {
            Log.Write(error);
            return false;
        }
    }

    private static string InstalledVersion()
    {
        try
        {
            return File.ReadAllText(System.IO.Path.Combine(Program.Root, "version.txt")).Trim().TrimStart('v', 'V');
        }
        catch
        {
            return "0.0.0";
        }
    }

    private static bool IsNewer(string latest, string current)
    {
        var left = latest.Trim().TrimStart('v', 'V').Split('.').Select(part => int.TryParse(part, out var value) ? value : 0).ToArray();
        var right = current.Trim().TrimStart('v', 'V').Split('.').Select(part => int.TryParse(part, out var value) ? value : 0).ToArray();
        var length = Math.Max(left.Length, right.Length);
        for (var index = 0; index < length; index++)
        {
            var a = index < left.Length ? left[index] : 0;
            var b = index < right.Length ? right[index] : 0;
            if (a != b) return a > b;
        }
        return false;
    }

    private static string UpdateScript(string zip, string relaunch)
    {
        return string.Join("\r\n", new[]
        {
            "$ErrorActionPreference = 'Stop'",
            $"$Root = '{Program.Root.Replace("'", "''")}'",
            $"$Zip = '{zip.Replace("'", "''")}'",
            "$Stage = Join-Path $env:TEMP 'Holocom-update'",
            "Start-Sleep -Seconds 2",
            "try {",
            "  Get-Process -Name Holocom,node -ErrorAction SilentlyContinue | Where-Object { $_.Path -like \"$Root*\" } | Stop-Process -Force -ErrorAction SilentlyContinue",
            "  if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }",
            "  Expand-Archive -Path $Zip -DestinationPath $Stage -Force",
            "  if (-not (Test-Path (Join-Path $Stage 'Holocom.exe'))) { throw 'Holocom archive is incomplete.' }",
            "  foreach ($name in @('app', 'runtime')) {",
            "    $target = Join-Path $Root $name",
            "    if (Test-Path $target) { Remove-Item $target -Recurse -Force }",
            "  }",
            "  Copy-Item -Path (Join-Path $Stage '*') -Destination $Root -Recurse -Force",
            "} catch {",
            "  $Log = Join-Path $env:LOCALAPPDATA 'Holocom\\holocom.log'",
            "  Add-Content -Path $Log -Value ((Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + ' Update failed: ' + $_.Exception.Message)",
            "}",
            "$env:HOLOCOM_SKIP_UPDATE = '1'",
            $"Start-Process -FilePath (Join-Path $Root 'Holocom.exe') -ArgumentList '{relaunch}' -WorkingDirectory $Root",
            "",
        });
    }
}

internal static class ShortcutRepair
{
    public static void Apply()
    {
        try
        {
            var desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            WriteShortcut(System.IO.Path.Combine(desktop, "Holocom.lnk"), "");
            foreach (var oldName in new[] { "Jouer a SWTOR.lnk", "Jouer à SWTOR.lnk" })
            {
                var previous = System.IO.Path.Combine(desktop, oldName);
                if (File.Exists(previous)) File.Delete(previous);
            }
            WriteShortcut(System.IO.Path.Combine(desktop, "Play SWTOR.lnk"), "--play");
        }
        catch (Exception error)
        {
            Log.Write(error);
        }
    }

    private static void WriteShortcut(string path, string arguments)
    {
        var shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType is null) return;
        dynamic shell = Activator.CreateInstance(shellType)!;
        dynamic shortcut = shell.CreateShortcut(path);
        shortcut.TargetPath = System.IO.Path.Combine(Program.Root, "Holocom.exe");
        shortcut.Arguments = arguments;
        shortcut.WorkingDirectory = Program.Root;
        shortcut.IconLocation = System.IO.Path.Combine(Program.Root, "Holocom.exe") + ",0";
        shortcut.Description = arguments.Length == 0 ? "Open Holocom" : "Start SWTOR and Holocom";
        shortcut.Save();
    }
}

internal static class Native
{
    public static void ShowExisting()
    {
        var handle = FindWindow(null, "Holocom");
        if (handle == IntPtr.Zero) return;
        ShowWindow(handle, 9);
        SetForegroundWindow(handle);
    }

    [DllImport("user32.dll")]
    public static extern bool RegisterHotKey(IntPtr handle, int id, uint modifiers, uint key);

    [DllImport("user32.dll")]
    public static extern bool UnregisterHotKey(IntPtr handle, int id);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string? className, string windowName);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr handle, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr handle);
}
