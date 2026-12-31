# Builds a window with the login fields of the SWTOR launcher, for core/tests/login.rs. Needs Windows PowerShell.
param([Parameter(Mandatory = $true)][string]$Out)

$ErrorActionPreference = 'Stop'
$source = @'
using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

static class Launcher {
    [STAThread]
    static void Main(string[] args) {
        string report = args.Length > 0 ? args[0] : Path.Combine(Application.StartupPath, "report.txt");
        string mode = args.Length > 1 ? args[1] : "login";
        int enters = 0;
        var form = new Form { Text = "SWTOR launcher stand-in", ClientSize = new Size(1000, 640), StartPosition = FormStartPosition.CenterScreen };
        var name = new TextBox { Left = 40, Top = 250, Width = 220 };
        // Centred on the point used for the known layout.
        var password = new TextBox { Left = 20, Top = 335, Width = 220, UseSystemPasswordChar = mode != "clear" };
        if (mode == "filled") password.Text = "old text";
        form.Controls.Add(name);
        form.Controls.Add(password);
        if (mode == "two") form.Controls.Add(new TextBox { Left = 40, Top = 450, Width = 220, UseSystemPasswordChar = true });
        Action write = () => File.WriteAllText(report, "name=" + name.Text + "\npassword=" + password.Text + "\nenter=" + enters + "\n");
        name.TextChanged += (s, e) => write();
        password.TextChanged += (s, e) => write();
        password.KeyDown += (s, e) => { if (e.KeyCode == Keys.Enter) { enters++; e.SuppressKeyPress = true; write(); } };
        form.Shown += (s, e) => { name.Focus(); write(); };
        Application.Run(form);
    }
}
'@
New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
Add-Type -TypeDefinition $source -OutputAssembly $Out -OutputType WindowsApplication -ReferencedAssemblies System.Windows.Forms, System.Drawing
