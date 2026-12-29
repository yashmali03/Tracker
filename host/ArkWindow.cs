using System.Runtime.InteropServices;
sealed class ArkWindow : Form
{
    [DllImport("user32.dll", SetLastError = true)] static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr window, int id);
    [StructLayout(LayoutKind.Sequential)] struct InputInfo { public uint Size, Tick; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref InputInfo info);
    public static long IdleSeconds()
    {
        var info = new InputInfo { Size = (uint)Marshal.SizeOf<InputInfo>() };
        return GetLastInputInfo(ref info) ? unchecked((uint)Environment.TickCount - info.Tick) / 1000 : 0;
    }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr handle,out uint pid);
    public static string ActiveApp()
    {
        if (IdleSeconds()>=60) return "";
        var window=GetForegroundWindow();
        if(window==IntPtr.Zero||GetWindowThreadProcessId(window,out var pid)==0)return "";
        try { using var process=System.Diagnostics.Process.GetProcessById((int)pid); return process.ProcessName; }
        catch(Exception e) when(e is System.ComponentModel.Win32Exception or InvalidOperationException or ArgumentException){return "";}
    }
    bool registered;
    public bool BackgroundReminders;
    public bool Quit;
    public Action? OnQuickCapture;
    public bool Hotkey(string key)
    {
        if (registered) { UnregisterHotKey(Handle, 1); registered = false; }
        if (key == "") return false;
        uint code = key switch { "Space" => 32, "KeyJ" => 74, "KeyY" => 89, _ => throw new ArgumentException("Unsupported shortcut") };
        registered = RegisterHotKey(Handle, 1, 0x4006, code);
        if (!registered) throw new InvalidOperationException("Global shortcut unavailable. Choose another key. In-app capture is still enabled.");
        return true;
    }
    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x312 && m.WParam.ToInt32() == 1) { Reveal(); OnQuickCapture?.Invoke(); }
        base.WndProc(ref m);
    }
    public void Reveal() { Show(); if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal; Activate(); }
    protected override void OnHandleDestroyed(EventArgs e)
    {
        if (registered) { UnregisterHotKey(Handle, 1); registered = false; }
        base.OnHandleDestroyed(e);
    }
    Rectangle saved;
    FormWindowState previous;
    public bool Full => FormBorderStyle == FormBorderStyle.None;
    public bool ScreenMode(bool enabled)
    {
        if (enabled == Full) return Full;
        var display = Screen.FromControl(this);
        if (enabled)
        {
            previous = WindowState; saved = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal; FormBorderStyle = FormBorderStyle.None;
            Bounds = display.Bounds;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable; Bounds = saved; WindowState = previous;
        }
        return Full;
    }
}
