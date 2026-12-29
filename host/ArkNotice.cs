// ARK-owned fallback for messages before the web interface is available.
static class ArkNotice
{
    public static bool Show(string title, string message, Func<string, bool>? verify = null)
    {
        using var panel = new Form { Text = "ARK OS", FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.CenterScreen, ClientSize = new Size(460, 264), BackColor = Color.FromArgb(36, 40, 39), ForeColor = Color.White, Font = new Font("Segoe UI", 10), AutoScaleMode = AutoScaleMode.Dpi };
        var mint = Color.FromArgb(200, 251, 243);
        var brand = new Label { Text = "ARK OS", Left = 26, Top = 22, Width = 400, ForeColor = mint, Font = new Font("Segoe UI", 10, FontStyle.Bold) };
        var heading = new Label { Text = title, Left = 24, Top = 56, Width = 410, Height = 36, Font = new Font("Segoe UI", 15, FontStyle.Bold) };
        var body = new Label { Text = message, Left = 26, Top = 99, Width = 408, Height = 90, ForeColor = Color.FromArgb(198, 207, 204), AutoEllipsis = true };
        var action = new Button { Text = verify == null ? "Close" : "Unlock", Left = 314, Top = 201, Width = 118, Height = 39, FlatStyle = FlatStyle.Flat, BackColor = mint, ForeColor = Color.FromArgb(20, 29, 27) };
        action.FlatAppearance.BorderSize = 0;
        panel.Controls.AddRange([brand, heading, body, action]); panel.AcceptButton = action;
        if (verify == null) { action.DialogResult = DialogResult.OK; panel.CancelButton = action; }
        else
        {
            body.Height = 32;
            var entry = new TextBox { Left = 26, Top = 140, Width = 406, UseSystemPasswordChar = true, BackColor = Color.FromArgb(21, 23, 22), ForeColor = Color.White, Font = new Font("Segoe UI", 13) };
            var cancel = new Button { Text = "Cancel", Left = 192, Top = 201, Width = 108, Height = 39, FlatStyle = FlatStyle.Flat, DialogResult = DialogResult.Cancel };
            panel.Controls.AddRange([entry, cancel]); panel.CancelButton = cancel; panel.ActiveControl = entry;
            action.Click += (_, _) => { if (verify(entry.Text)) panel.DialogResult = DialogResult.OK; else { entry.Clear(); body.Text = "Incorrect passphrase. Try again."; entry.Focus(); } };
        }
        return panel.ShowDialog() == DialogResult.OK;
    }
}
