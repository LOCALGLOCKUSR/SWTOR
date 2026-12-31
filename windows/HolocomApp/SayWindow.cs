using System.Net.Http.Json;
using System.Runtime.InteropServices;

namespace Holocom;

/// <summary>Small always-on-top input box: what you type appears as a bubble on the stream.</summary>
internal sealed class SayWindow : Form
{
    private static readonly Color Navy = Color.FromArgb(8, 22, 38);
    private static readonly Color Cyan = Color.FromArgb(95, 216, 255);

    private readonly TextBox input = new()
    {
        BorderStyle = BorderStyle.None,
        BackColor = Navy,
        ForeColor = Color.White,
        Font = new Font("Segoe UI", 15f),
        MaxLength = 170,
        PlaceholderText = "Reply to chat…  (@name to answer someone)",
    };
    private readonly Label hint = new()
    {
        AutoSize = true,
        ForeColor = Cyan,
        Font = new Font("Segoe UI", 8.5f),
        Text = "Enter: send to stream    Esc: cancel",
    };
    private IntPtr previous;
    private bool sending;

    public SayWindow()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = Navy;
        ClientSize = new Size(620, 80);
        Text = "Holocom bubble";

        input.SetBounds(18, 16, 584, 32);
        hint.Location = new Point(18, 54);
        Controls.Add(input);
        Controls.Add(hint);

        input.KeyDown += async (_, args) =>
        {
            if (args.KeyCode == Keys.Escape)
            {
                args.SuppressKeyPress = true;
                Dismiss();
            }
            else if (args.KeyCode == Keys.Enter)
            {
                args.SuppressKeyPress = true;
                await Send();
            }
        };
        Deactivate += (_, _) => Hide();
    }

    protected override void OnPaint(PaintEventArgs args)
    {
        base.OnPaint(args);
        using var edge = new Pen(Cyan, 2);
        args.Graphics.DrawRectangle(edge, 1, 1, ClientSize.Width - 2, ClientSize.Height - 2);
    }

    public void Open()
    {
        if (!Visible) previous = GetForegroundWindow();
        var area = Screen.FromHandle(previous).Bounds;
        Location = new Point(area.Left + (area.Width - Width) / 2, area.Top + area.Height * 62 / 100);
        hint.Text = "Enter: send to stream    Esc: cancel";
        Show();
        Activate();
        SetForegroundWindow(Handle);
        input.Focus();
    }

    private void Dismiss()
    {
        input.Clear();
        Hide();
        if (previous != IntPtr.Zero) SetForegroundWindow(previous);
    }

    private async Task Send()
    {
        var text = input.Text.Trim();
        if (sending) return;
        if (text.Length == 0)
        {
            Dismiss();
            return;
        }

        sending = true;
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };
            using var response = await client.PostAsJsonAsync($"http://127.0.0.1:{Program.Port}/api/say", new { text });
            response.EnsureSuccessStatusCode();
            Dismiss();
        }
        catch (Exception error)
        {
            Log.Write(error);
            hint.Text = "Not sent. Is Holocom still running?";
        }
        finally
        {
            sending = false;
        }
    }

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr handle);
}
