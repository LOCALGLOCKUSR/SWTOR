using System.Diagnostics;
using System.IO.Compression;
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
        using var mutex = new Mutex(true, @"Local\HolocomDesktop", out var created);
        if (!created)
        {
            Native.ShowExisting();
            if (Play) GameLaunch.Start();
            return;
        }

        ApplicationConfiguration.Initialize();
        Application.Run(new HolocomWindow());
    }
}

internal sealed class HolocomWindow : Form
{
    private readonly WebView2 view = new() { Dock = DockStyle.Fill };
    private readonly Label status = new()
    {
        Dock = DockStyle.Fill,
        TextAlign = ContentAlignment.MiddleCenter,
        ForeColor = Color.FromArgb(232, 214, 170),
        BackColor = Color.FromArgb(12, 14, 22),
        Font = new Font("Segoe UI", 12f),
        Text = "Holocom demarre…",
    };
    private readonly NotifyIcon tray = new();
    private readonly System.Windows.Forms.Timer watch = new() { Interval = 1500 };
    private Process? server;
    private bool allowClose;
    private bool sawServer;

    public HolocomWindow()
    {
        Text = "Holocom";
        Width = 1280;
        Height = 860;
        MinimumSize = new Size(980, 700);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(12, 14, 22);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
        Controls.Add(view);
        Controls.Add(status);

        tray.Icon = Icon;
        tray.Text = "Holocom";
        tray.Visible = true;
        tray.DoubleClick += (_, _) => Reveal();
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("Ouvrir Holocom", null, (_, _) => Reveal());
        tray.ContextMenuStrip.Items.Add("Jouer a SWTOR", null, (_, _) => LaunchGame());
        tray.ContextMenuStrip.Items.Add("Quitter", null, (_, _) => Quit());

        watch.Tick += async (_, _) => await WatchServer();
        Shown += async (_, _) => await StartAsync();
        FormClosing += OnFormClosing;
    }

    private async Task StartAsync()
    {
        try
        {
            ShortcutRepair.Apply();
            if (await UpdateCheck.TryStart())
            {
                allowClose = true;
                Close();
                return;
            }

            await EnsureServer();
            await OpenView();
            watch.Start();
            if (Program.Play) LaunchGame();
        }
        catch (Exception error)
        {
            status.Text = error.Message;
            MessageBox.Show(this, error.Message, "Holocom", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private async Task EnsureServer()
    {
        if (await ServerReady())
        {
            sawServer = true;
            return;
        }

        if (!File.Exists(Program.Node) || !File.Exists(Path.Combine(Program.AppDir, "server.js")))
        {
            throw new InvalidOperationException("L'installation de Holocom est incomplete. Relance Holocom-Setup.exe.");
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
        server = Process.Start(start) ?? throw new InvalidOperationException("Holocom n'a pas demarre.");

        for (var attempt = 0; attempt < 40; attempt++)
        {
            if (await ServerReady())
            {
                sawServer = true;
                return;
            }
            await Task.Delay(500);
        }

        throw new InvalidOperationException("Holocom n'a pas demarre.");
    }

    private async Task OpenView()
    {
        try
        {
            var data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Holocom", "webview");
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
        }
        catch
        {
            EdgeApp.Open();
            status.Text = "Holocom est ouvert dans une fenetre d'application.";
        }
    }

    private async Task WatchServer()
    {
        if (!sawServer) return;
        if (server is { HasExited: true } || !await ServerReady())
        {
            allowClose = true;
            Quit();
        }
    }

    private void LaunchGame()
    {
        try
        {
            GameLaunch.Start();
        }
        catch (Exception error)
        {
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
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(1.5) };
            using var response = await client.GetAsync($"http://127.0.0.1:{Program.Port}/api/state");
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
        var start = new ProcessStartInfo(Program.Node, $"\"{Path.Combine(Program.Root, "launch-game.cjs")}\"")
        {
            WorkingDirectory = Program.Root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardError = true,
        };
        using var process = Process.Start(start) ?? throw new InvalidOperationException("SWTOR n'a pas pu etre lance.");
        var error = process.StandardError.ReadToEnd();
        process.WaitForExit(15000);
        if (process.ExitCode != 0)
        {
            throw new InvalidOperationException(string.IsNullOrWhiteSpace(error) ? "SWTOR est introuvable. Indique le chemin de swtor.exe dans Holocom." : error.Trim());
        }
    }
}

internal static class EdgeApp
{
    public static void Open()
    {
        var candidates = new[]
        {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), "Microsoft", "Edge", "Application", "msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "Microsoft", "Edge", "Application", "msedge.exe"),
        };
        var edge = candidates.FirstOrDefault(File.Exists);
        if (edge is null) throw new InvalidOperationException("Holocom a besoin de Microsoft Edge pour afficher la fenetre.");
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
            client.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("Holocom", "0.5"));
            client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
            using var response = await client.GetAsync("https://api.github.com/repos/LOCALGLOCKUSR/SWTOR/releases/latest");
            if (!response.IsSuccessStatusCode) return false;
            using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            var latest = doc.RootElement.GetProperty("tag_name").GetString() ?? "";
            if (!IsNewer(latest, InstalledVersion())) return false;

            using var download = new HttpClient { Timeout = TimeSpan.FromMinutes(2) };
            var zipBytes = await download.GetByteArrayAsync("https://github.com/LOCALGLOCKUSR/SWTOR/releases/latest/download/Holocom-Windows.zip");
            if (zipBytes.Length < 1_000_000 || zipBytes[0] != (byte)'P' || zipBytes[1] != (byte)'K') return false;

            var zip = Path.Combine(Path.GetTempPath(), "Holocom-Windows-update.zip");
            await File.WriteAllBytesAsync(zip, zipBytes);
            var script = Path.Combine(Path.GetTempPath(), "holocom-update.ps1");
            var relaunch = Program.Play ? "--play" : "";
            await File.WriteAllTextAsync(script, UpdateScript(zip, relaunch), new UTF8Encoding(false));
            Process.Start(new ProcessStartInfo("powershell.exe", $"-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{script}\"")
            {
                UseShellExecute = false,
                CreateNoWindow = true,
            });
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static string InstalledVersion()
    {
        try
        {
            return File.ReadAllText(Path.Combine(Program.Root, "version.txt")).Trim().TrimStart('v', 'V');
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
            "  if (-not (Test-Path (Join-Path $Stage 'Holocom.exe'))) { throw 'Archive Holocom incomplete.' }",
            "  foreach ($name in @('app', 'runtime')) {",
            "    $target = Join-Path $Root $name",
            "    if (Test-Path $target) { Remove-Item $target -Recurse -Force }",
            "  }",
            "  Copy-Item -Path (Join-Path $Stage '*') -Destination $Root -Recurse -Force",
            "} catch { }",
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
            WriteShortcut(Path.Combine(desktop, "Holocom.lnk"), "");
            WriteShortcut(Path.Combine(desktop, "Jouer a SWTOR.lnk"), "--play");
        }
        catch
        {
            // A missing desktop shortcut is recreated by the installer.
        }
    }

    private static void WriteShortcut(string path, string arguments)
    {
        var shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType is null) return;
        dynamic shell = Activator.CreateInstance(shellType)!;
        dynamic shortcut = shell.CreateShortcut(path);
        shortcut.TargetPath = Path.Combine(Program.Root, "Holocom.exe");
        shortcut.Arguments = arguments;
        shortcut.WorkingDirectory = Program.Root;
        shortcut.IconLocation = Path.Combine(Program.Root, "Holocom.exe") + ",0";
        shortcut.Description = arguments.Length == 0 ? "Ouvre Holocom" : "Lance SWTOR et Holocom";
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

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr FindWindow(string? className, string windowName);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr handle, int command);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr handle);
}
