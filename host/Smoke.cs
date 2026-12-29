using Microsoft.Web.WebView2.Core;
static class Smoke
{
    public static int Result = 1;
    public static async Task Run(CoreWebView2 core, Form window,MobileSync mobile)
    {
        var log = Path.Combine(Environment.CurrentDirectory, "smoke.log");
        File.WriteAllText(log, "Starting WebView2 test\n");
        async Task Wait(string js)
        {
            for (int i = 0; i < 80; i++)
            {
                if (await core.ExecuteScriptAsync("Boolean(" + js + ")") == "true") return;
                await Task.Delay(125);
            }
            throw new Exception("Timeout: " + js + " " + await core.ExecuteScriptAsync("document.body.innerText"));
        }
        async Task Click(string label)
        {
            var js = $"Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()==='{label}'||b.getAttribute('aria-label')==='{label}')";
            if (await core.ExecuteScriptAsync("Boolean(" + js + ")") != "true")
            {
                if (new[] { "Projects","Today","Calendar","Daily brief","Habits", "Goals", "Journal", "Knowledge Vault", "Life Tracker", "Time Tracker", "Analytics", "Review Center", "Archive", "Focus" }.Contains(label)) await Click("More modules");
                else if (new[] { "Completed", "Timeline", "Risk" }.Contains(label)) await Click("More views");
            }
            await Wait(js); await core.ExecuteScriptAsync("(" + js + ").click()"); await Task.Delay(200);
        }
        async Task Title(string s)
        {
            await Wait("document.querySelector('[aria-label=Title]')");
            await core.ExecuteScriptAsync("(()=>{let t=document.querySelector('[aria-label=Title]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(t,'" + s + "');t.dispatchEvent(new Event('input',{bubbles:true}))})()");
        }
        async Task Fill(string label, string value)
        {
            var query = "Array.from(document.querySelectorAll('[role=dialog] input')).find(t=>t.getAttribute('aria-label')==='" + label + "'||t.closest('label')?.innerText.trim()==='" + label + "')";
            await Wait(query);
            await core.ExecuteScriptAsync("(()=>{const t=" + query + ";Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(t,'" + value + "');t.dispatchEvent(new Event('input',{bubbles:true}))})()");
        }
        async Task Pin(string value, string label)
        {
            await Wait("document.querySelector('.pinCells input')");
            await core.ExecuteScriptAsync("(()=>{let t=document.querySelector('.pinCells input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(t,'" + value + "');t.dispatchEvent(new Event('input',{bubbles:true}))})()");
            await Task.Delay(90); await Click(label);
        }
        try
        {
            await Wait("document.querySelector('.pinCells input')");
            await core.ExecuteScriptAsync("window.isolated=false;addEventListener('securitypolicyviolation',e=>{if(e.blockedURI.startsWith('https://offline-probe.invalid'))window.isolated=true});fetch('https://offline-probe.invalid').catch(()=>{})");
            await Wait("window.isolated");
            await Pin("0731", "Continue"); await Pin("0731", "Save PIN");
            await Wait("document.querySelector('.hero')");
            if (window.FormBorderStyle != FormBorderStyle.None || window.Bounds != Screen.FromControl(window).Bounds) throw new Exception("Not full screen on launch");
            await Click("Exit full screen (F11)");
            if (window.FormBorderStyle == FormBorderStyle.None) throw new Exception("Exit full screen failed");
            await core.ExecuteScriptAsync("window.dispatchEvent(new KeyboardEvent('keydown',{key:'F11'}))");
            await Task.Delay(300);
            if (window.FormBorderStyle != FormBorderStyle.None) throw new Exception("F11 failed");
            await core.ExecuteScriptAsync("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
            await Task.Delay(300);
            if (window.FormBorderStyle == FormBorderStyle.None) throw new Exception("Escape failed");
            window.ClientSize = new Size(1366, 768);
            await Task.Delay(400);
            using (var output = File.Create("dashboard.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, output);
            window.ClientSize = new Size(1720, 960);
            await Task.Delay(400);
            using (var output = File.Create("wide.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, output);
            window.ClientSize = new Size(880, 640);
            await Task.Delay(300);
            await Wait("document.querySelector('.compact')");
            window.ClientSize = new Size(1366, 768);
            await Task.Delay(300);
            await Click("Lock workspace");
            await Wait("document.querySelector('button[aria-label=Unlock]')");
            using (var shot = File.Create("pin.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
            await Pin("2222", "Unlock"); await Wait("document.querySelector('.unlock [role=alert]')");
            await Pin("0731", "Unlock"); await Wait("!document.querySelector('.pinWall')");
            await Wait("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()==='#e32929' && document.querySelector('.landscape stop')?.getAttribute('stop-color')==='#fafafa'");
            await Click("Add task"); await Title("First task"); await Click("Save");
            await Wait("document.querySelector('.hero').innerText.includes('First task')");
            await Click("Complete"); await Wait("document.querySelector('.hero').innerText.includes('Set your focus')");
            await Click("Notes"); await Click("New note"); await Title("Persisted note");
            await Task.Delay(1300); await Click("Close");
            await Wait("document.body.textContent.includes('Persisted note')");
            core.Reload(); await Task.Delay(500); await Pin("0731", "Unlock"); await Wait("document.querySelector('.hero')");
            await Click("Notes"); await Wait("document.body.textContent.includes('Persisted note')");
            await Click("Tasks"); await Click("Completed"); await Wait("document.body.textContent.includes('First task')");
            await Click("Focus"); await Click("Stopwatch"); await Click("Start");
            await Task.Delay(1100); await Click("Pause"); await Click("Save session");
            await Wait("document.querySelector('h1')?.innerText==='Time Tracker' && document.body.textContent.includes('Stopwatch')");
            await Click("Calendar"); await Click("New event"); await Title("Planning block"); await Click("Save");
            await Wait("document.body.textContent.includes('Planning block')");
            await Click("Timeline"); await Wait("document.querySelector('.blocktime')");
            await core.ExecuteScriptAsync("window.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true}))");
            await Wait("document.querySelector('[aria-label=Search]')"); await Click("Close");
            await core.ExecuteScriptAsync("window.samples=[];window.frames=[];let mark=0;document.addEventListener('click',()=>{let t=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>samples.push(performance.now()-t)))},true);function frame(t){if(mark)frames.push(t-mark);mark=t;if(frames.length<500)requestAnimationFrame(frame)}requestAnimationFrame(frame)");
            foreach (var page in new[] { "Daily brief","Calendar", "Today", "Habits", "Goals", "Projects", "Journal", "Knowledge Vault", "Life Tracker", "Time Tracker", "Analytics", "Review Center", "Archive", "CEO Office", "Budget", "Settings" })
            {
                if(page=="Today"){await Click("More modules"); await core.ExecuteScriptAsync("Array.from(document.querySelectorAll('.moduleList button')).find(b=>b.innerText.trim()==='Today').click()");} else await Click(page); await Wait($"document.querySelector('h1')?.innerText==='{page}'");
                await Task.Delay(150);
                var width = await core.ExecuteScriptAsync("document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth");
                if (width != "0") throw new Exception("Unexpected overflow on " + page + " " + width);
                if (page == "Daily brief") {
 await Wait("document.querySelector('.rhythm')");
 using(var brief=File.Create("brief.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,brief);
 await Click("Ask ARK"); await Click("Waiting on"); await Wait("document.body.textContent.includes('Waiting on others')");
 await Click("Rewind"); await Wait("document.querySelectorAll('.reel button').length>=365");
 await Click("Library"); await Wait("document.body.textContent.includes('Sleep')");
 await Click("Connections"); await Wait("document.body.textContent.includes('Explore records')");
 }
 if (page == "Analytics")
                {
                    await core.ExecuteScriptAsync("document.querySelector('[aria-label=\\\"Chart name\\\"]').closest('details').open=true");
                    await core.ExecuteScriptAsync("(()=>{const el=document.querySelector('[aria-label=\\\"Chart name\\\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'Weekly hours');el.dispatchEvent(new Event('input',{bubbles:true}))})()");
                    await Click("Save chart"); await Wait("document.body.textContent.includes('Weekly hours')");
                }
            }
            var timing = await core.ExecuteScriptAsync("({clicks:samples.length,meanTwoFramesMs:Math.round(samples.reduce((x,y)=>x+y,0)/samples.length),frameCount:frames.length,meanFrameMs:Math.round(frames.reduce((x,y)=>x+y,0)/frames.length)})");
            File.AppendAllText(log, "Navigation sample " + timing + Environment.NewLine);
            await Click("Devices"); await Wait("document.querySelector('.syncPanel')"); await Click("Pair phone");await Wait("document.querySelector('.pairQR svg')");await Click("Cancel pairing"); await Click("Alerts & shortcuts"); await Wait("document.body.textContent.includes('Capture key')");
            await Click("Automation"); await Wait("document.body.textContent.includes('Task rules')");
            await Click("Privacy & data"); await Wait("document.body.textContent.includes('Back up now')");
            await Wait("document.body.textContent.includes('3 unlocks')");
            await core.ExecuteScriptAsync("document.querySelectorAll('main input[type=password]').forEach((t,i)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(t,['0731','8064','8064'][i]);t.dispatchEvent(new Event('input',{bubbles:true}))})");
            await Click("Change PIN"); await Wait("document.body.textContent.includes('PIN changed')");
            await Click("Back up now"); await Wait("document.querySelector('.snapshots')?.textContent.includes('manual-')");
            await Click("Protected backup"); await Fill("Backup password", "temporary test phrase"); await Fill("Confirm backup password", "temporary test phrase"); await Click("Create backup"); await Wait("document.querySelector('.snapshots')?.textContent.includes('.ark')");
            await Wait("!document.querySelector('[role=dialog]')");
            await Click("General");
            foreach (var scale in new[] { "150", "200", "100" })
            {
                await core.ExecuteScriptAsync("(()=>{const el=Array.from(document.querySelectorAll('select')).find(x=>x.parentElement.innerText.includes('Text scale'));el.value='" + scale + "';el.dispatchEvent(new Event('change',{bubbles:true}))})()");
                await Wait($"document.documentElement.style.fontSize==='{scale}%'");
                await Click("Command Center"); await Task.Delay(300);
                var overflow = await core.ExecuteScriptAsync("document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth");
                var square=await core.ExecuteScriptAsync("(()=>{const b=document.querySelector('.compact aside button[aria-label=Settings]');if(!b)return false;const r=b.getBoundingClientRect(),a=b.closest('aside').getBoundingClientRect();return r.width>=34&&Math.abs(r.width-r.height)<1&&r.bottom<=a.bottom&&r.left>=a.left})()");
                if(square!="true")throw new Exception("Settings target clipped at "+scale+"%");
                if (overflow != "0") throw new Exception("Horizontal overflow at " + scale + "%");
                File.AppendAllText(log, "Scale " + scale + "% horizontal overflow: " + overflow + " px\n");
                if (scale == "200") { using var shot = File.Create("scale.png"); await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot); }
                await Click("Settings"); await Wait("document.querySelector('main select')?.querySelector('option[value=Dark]')");
            }
            await core.ExecuteScriptAsync("(()=>{const theme=document.querySelector('main select');theme.value='Light';theme.dispatchEvent(new Event('change',{bubbles:true}))})()");
            await Wait("document.documentElement.dataset.theme==='Light'");
            await Task.Delay(400); core.Reload(); await Task.Delay(500); await Pin("8064", "Unlock"); await Wait("document.querySelector('.hero') && document.documentElement.dataset.theme==='Light'");
            using (var shot = File.Create("light.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
            await Click("Settings"); await Wait("document.querySelector('main select')?.querySelector('option[value=Dark]')");
            await core.ExecuteScriptAsync("(()=>{const theme=document.querySelector('main select');theme.value='Dark';theme.dispatchEvent(new Event('change',{bubbles:true}))})()");
            await Wait("document.documentElement.dataset.theme==='Dark'");
            await Click("Life Tracker"); await Click("Ledger"); await Wait("document.body.textContent.includes('Record transaction')");
            await Click("Projects"); await Click("New project"); await Title("Desktop QA"); await Click("Save"); await Wait("document.body.textContent.includes('Desktop QA')");
            await Click("Habits"); await Click("New habit"); await Title("Read"); await Click("Save"); await Click("Check in"); await Wait("document.body.textContent.includes('1 day streak')");
            await Click("Journal"); await Click("New journal"); await Click("Gratitude"); await Title("Journal QA"); await Click("Save");
            await Click("Notes"); await Click("New note"); await Title("Table QA"); await Click("Table"); await Wait("document.querySelector('.tiptap table')"); await Task.Delay(900); await Click("Close");
            await Click("Command Center"); await Click("Quick capture"); await Wait("document.querySelector('[aria-label=\\\"Quick entry\\\"]')"); await Click("More details"); await Title("Weekly plan");
            using (var shot = File.Create("editor.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
            await Click("Steps"); await Wait("document.querySelector('.steps')"); await Click("Schedule"); await Click("Links"); await Click("Details");
            await Click("Save");
            await Click("Tasks"); await Click("Completed");
            await Wait("Array.from(document.querySelectorAll('button.name')).some(b=>b.innerText.includes('First task'))");
            await core.ExecuteScriptAsync("Array.from(document.querySelectorAll('button.name')).find(b=>b.innerText.includes('First task')).click()");
            await Click("Move to bin");
            await Wait("document.querySelector('[role=alertdialog]') && document.activeElement.innerText==='Cancel'");
            using (var shot = File.Create("confirm.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
            await Click("Cancel");
            await Wait("!document.querySelector('[role=alertdialog]') && document.querySelector('[aria-label=Title]').value==='First task'");
            await Title("Keep this draft"); window.Close();
            await Wait("document.querySelector('[role=alertdialog]')?.innerText.includes('Discard and quit')");
            await Click("Cancel"); await Wait("document.querySelector('[aria-label=Title]').value==='Keep this draft'");
            await Click("Move to bin");
            await Wait("document.querySelector('[role=alertdialog] .primary')");
            await core.ExecuteScriptAsync("document.querySelector('[role=alertdialog] .primary').click()");
            await Wait("document.querySelector('.arkToast')?.innerText.includes('Task moved to bin') && !document.querySelector('[role=dialog]')");
            await Click("Dismiss message"); await Wait("!document.querySelector('.arkToast')");
 await Click("Archive"); await Wait("document.body.textContent.includes('Recycle bin') && document.body.textContent.includes('Keep this draft')");
 await Click("Restore");await Wait("document.querySelector('.arkToast')?.innerText.includes('Restored')");
            await Click("CEO Office"); await Click("New objective"); await Title("Expand distribution");
            await Fill("Current result", "6"); await Fill("Target", "10"); await Fill("Owner", "Operations"); await Click("Save");
            await Wait("document.querySelector('main').textContent.includes('Expand distribution')");
            await Click("Risk"); await Click("New risk"); await Title("Supplier delays"); await Fill("Likelihood (1–5)", "4"); await Fill("Impact (1–5)", "5"); await Click("Save");
            await Wait("document.body.textContent.includes('20 / 25')");
            await Click("Briefing"); await Task.Delay(2800); using (var shot = File.Create("office.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
            await Click("Budget"); await Click("Company"); await Click("Outlook"); await Click("Add record"); await Title("Reserve asset"); await Fill("Amount","145"); await Click("Save"); await Wait("document.body.textContent.includes('Reserve asset')"); await Click("Overview"); await Click("Set limit"); await Title("Operations"); await Fill("Amount", "25000"); await Click("Save");
            await Wait("document.querySelector('main').textContent.includes('Operations')");
            await Click("Add expense"); await Title("Supplies"); await Fill("Amount", "1250"); await Fill("Category", "Operations"); await Click("Save");
            await Wait("document.querySelector('main').textContent.includes('5% used')");
            await Click("Personal"); await Wait("!document.querySelector('main').textContent.includes('Supplies')"); await Click("Company");
            await Task.Delay(2600); using (var shot = File.Create("budget.png")) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, shot);
            await Click("Monthly plan"); await Click("Transactions"); await Click("Bills & savings"); await Click("Year & forecast");
            await Wait("document.body.textContent.includes('Estimated closing balance')");
            await Click("CEO Office"); await Wait("document.body.textContent.includes('Supplier delays')");
            await Click("Save board brief"); await Wait("document.querySelector('.tiptap')?.innerText.includes('Expand distribution')");
            await Click("Close");
            await SyncChecks.Run(mobile,()=>{window.Close();if(window.Visible)throw new Exception("Paired window did not minimize to tray");});
            window.Show();
            File.AppendAllText(log,"PASS encrypted folder catch-up, tamper rejection, TLS pairing, token checks, reconnect, push, pull and revocation\n");
            File.AppendAllText(log, "PASS native desktop smoke test"); Result = 0;
        }
        catch (Exception ex) { mobile.Stop(); File.AppendAllText(log, ex.ToString()); await core.ExecuteScriptAsync("delete document.body.dataset.dirty"); }
        window.Close();
    }
}

