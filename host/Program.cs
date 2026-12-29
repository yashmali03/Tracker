using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Text.Json;
using System.Text.Json.Nodes;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Contains("--benchmark")) return Benchmark.Run(); if (args.Contains("--test")) return Checks.Run();
        var smoke = args.Contains("--smoke"); ApplicationConfiguration.Initialize();
        using var mutex = new Mutex(true, smoke ? "ArkSmoke-" + Guid.NewGuid() : @"Local\ArkOS.Personal.v1", out var first);
        if (!first) { ArkNotice.Show("ARK OS is already open", "Switch to your existing workspace to continue."); return 0; }
        var root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ArkOS");
        try
        {
            if (smoke) root = Path.Combine(Path.GetTempPath(), "ArkSmoke-" + Guid.NewGuid()); using var access = new DailyAccess(root); var legacy = new StartupLock(root); if (!access.Configured && !legacy.Prompt()) return 0; using var store = new Store(root);
            using var form = new ArkWindow { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), Text = "ARK OS", BackColor = Color.Black, MinimumSize = new Size(650, 480), Size = new Size(1410, 900), StartPosition = FormStartPosition.CenterScreen };
            form.Size = new Size(Math.Min(form.Width, Screen.PrimaryScreen!.WorkingArea.Width), Math.Min(form.Height, Screen.PrimaryScreen.WorkingArea.Height));
            var view = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = form.BackColor };
            form.Controls.Add(view);
            using var tray = new NotifyIcon { Icon = form.Icon, Text = "ARK OS" };
            MobileSync? backgroundLink=null;
            bool closing = false, approved = false, discard = false;
            tray.DoubleClick += (_, _) => form.Reveal();
            tray.ContextMenuStrip = new ContextMenuStrip();
            tray.ContextMenuStrip.Items.Add("Open ARK OS", null, (_, _) => form.Reveal());
            tray.ContextMenuStrip.Items.Add("Quit", null, (_, _) => { form.Quit = true; form.Close(); }); var queue = new SemaphoreSlim(1);
            form.Shown += async (_, _) =>
            {
                try
                {
                    form.ScreenMode(true); var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(root, "View"));
                    await view.EnsureCoreWebView2Async(env);
                    var core = view.CoreWebView2;
                    core.Settings.AreDefaultScriptDialogsEnabled = false;
                    core.Settings.AreDefaultContextMenusEnabled = false;
                    core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                    core.Settings.AreDevToolsEnabled = false; core.Settings.AreHostObjectsAllowed = false;
                    core.Settings.IsPasswordAutosaveEnabled = false; core.Settings.IsGeneralAutofillEnabled = false;
                    core.Settings.IsReputationCheckingRequired = false;
                    core.SetVirtualHostNameToFolderMapping("ark.invalid", Path.Combine(AppContext.BaseDirectory, "www"), CoreWebView2HostResourceAccessKind.Deny);
                    core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
                    core.WebResourceRequested += (_, e) =>
                    {
                        var uri = e.Request.Uri;
                        if (!uri.StartsWith("https://ark.invalid/", StringComparison.OrdinalIgnoreCase) && !uri.StartsWith("data:") && !uri.StartsWith("blob:https://ark.invalid/"))
                            e.Response = env.CreateWebResourceResponse(null, 403, "Offline", "");
                    };
                    const string url = "https://ark.invalid/index.html";
                    bool activeSession = false;
                    var mobile=new MobileSync(root,()=>access.Open,message=>form.BeginInvoke(()=>{if(access.Open&&!form.IsDisposed)core.PostWebMessageAsJson(message);}),smoke);
                    backgroundLink=mobile;
                    form.FormClosed+=(_,_)=>mobile.Dispose();
                    void Relock() { activeSession = false; access.Lock(); mobile.Stop(); core.PostWebMessageAsJson("{\"id\":-2}"); }
                    var midnight = new System.Windows.Forms.Timer { Interval = 1000 };
                    midnight.Tick += (_, _) => { if (activeSession && !access.Open) Relock(); };
                    midnight.Start(); form.FormClosed += (_, _) => midnight.Dispose();
                    form.Activated += (_, _) => { if (activeSession && !access.Open) Relock(); };
                    form.OnQuickCapture = () => { if (access.Open) core.PostWebMessageAsJson("{\"id\":-1}"); else Relock(); };
                    core.NavigationStarting += (_, e) => e.Cancel = e.Uri != url;
                    core.NewWindowRequested += (_, e) => e.Handled = true;
                    core.PermissionRequested += (_, e) => e.State = CoreWebView2PermissionState.Deny;
                    core.WebMessageReceived += async (_, e) =>
                    {
                        if (e.Source != url) return;
                        int id = 0;
                        bool held=true;
                        await queue.WaitAsync();
                        try
                        {
                            var msg = JsonNode.Parse(e.WebMessageAsJson)!;
                            id = msg["id"]!.GetValue<int>(); var op = msg["op"]!.GetValue<string>();
                            object value;
                            if (op == "screenStatus") value = form.Full;
                            else if (op == "screen" || op == "toggleScreen") value = form.ScreenMode(op == "toggleScreen" ? !form.Full : msg["data"]!.GetValue<bool>());
                            else if (op == "configured") value = access.Configured;
                            else if (op == "lock") { Relock(); value = true; }
                            else if (op == "setupPin" || op == "unlock")
                            {
                                var pin = msg["data"]!.GetValue<string>();
                                value = await Task.Run(() => access.Unlock(pin, op == "setupPin")); activeSession = true; mobile.Resume();
                            }
                            else if (!access.Open) { Relock(); throw new UnauthorizedAccessException("Please unlock ARK OS."); }
                            else if (op == "changePin")
                            {
                                var old = msg["data"]!["old"]!.GetValue<string>(); var pin = msg["data"]!["pin"]!.GetValue<string>();
                                await Task.Run(() => access.Change(old, pin)); value = true;
                            }
                            else if(op=="syncInvite"){
                                held=false;queue.Release();
                                value=await Task.Run(mobile.Invite);
                            }
                            else if(op is "syncCloudOff" or "syncRevoke"){
                                held=false;queue.Release();
                                value=await Task.Run(()=>mobile.Disconnect(op));
                            }
                            else if(op is "syncCloudSetup" or "syncCloudTick"){
                                held=false;queue.Release();
                                value=await Task.Run(()=>mobile.Internet(op,msg["data"]));
                            }
                            else if(op.StartsWith("sync",StringComparison.Ordinal)) value=mobile.Command(op,msg["data"]);
                            else if (op == "logins") value = access.History();
                            else if (op == "hotkey") value = form.Hotkey(msg["data"]!.GetValue<string>());
                            else if (op == "activeApp") value = ArkWindow.ActiveApp();
                            else if (op == "idle") value = ArkWindow.IdleSeconds();
                            else if (op == "background") { form.BackgroundReminders = msg["data"]!.GetValue<bool>(); tray.Visible = form.BackgroundReminders||!form.Visible; value = true; }
                            else if (op == "quitApproved")
                            {
                                discard = true; form.Quit = true; form.BeginInvoke(form.Close); value = true;
                            }
                            else if (op == "folder") { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(root) { UseShellExecute = true }); value = true; }
                            else if (op is "attach" or "extract" or "detach") value = await DesktopFiles.Handle(form, store, op, msg["data"]!); else value = await Task.Run(() => store.Call(op, msg["data"]));
                            if (!form.IsDisposed) core.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, value }));
                        }
                        catch (Exception ex) { if (!form.IsDisposed) core.PostWebMessageAsJson(JsonSerializer.Serialize(new { id, error = ex.Message })); }
                        finally { if(held)queue.Release(); }
                    };
                    core.Navigate(url); if (smoke) await Smoke.Run(core, form,mobile);
                }
                catch (WebView2RuntimeNotFoundException ex) { if (smoke) File.WriteAllText("smoke.log", ex.ToString()); else ArkNotice.Show("WebView2 is required", "Install the Microsoft Edge WebView2 Runtime for Windows x64, then reopen ARK OS. For an offline PC use the Evergreen Standalone installer."); form.Close(); }
                catch (Exception ex) { if (smoke) File.WriteAllText("smoke.log", ex.ToString()); else ArkNotice.Show("Couldn’t start ARK OS", ex.Message); form.Close(); }
            };
            form.FormClosing += async (_, e) =>
            {
                if (approved || view.CoreWebView2 == null) return;
                if ((form.BackgroundReminders||backgroundLink?.PairedAndRunning==true) && !form.Quit && e.CloseReason == CloseReason.UserClosing) { e.Cancel = true;tray.Visible=true;form.Hide();return; }
                e.Cancel = true;
                if (closing) return;
                closing = true;
                try
                {
                    var dirty = await view.CoreWebView2.ExecuteScriptAsync("Boolean(document.body.dataset.dirty)");
                    if (dirty == "true" && !discard)
                    {
                        form.Quit = false; form.Reveal();
                        if (access.Open) view.CoreWebView2.PostWebMessageAsJson("{\"id\":-3}");
                        return;
                    }
                }
                catch (Exception) { /* Browser process has already exited. */ }
                finally { closing = false; }
                form.Enabled = false; await queue.WaitAsync(); queue.Release(); approved = true; form.BeginInvoke(form.Close);
            };
            Application.Run(form); return smoke ? Smoke.Result : 0;
        }
        catch (Exception ex) { ArkNotice.Show("Storage unavailable", ex.Message); return 1; }
    }
}






