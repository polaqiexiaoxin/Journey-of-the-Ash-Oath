using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace EmberOathDesktop
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr value);
        [DllImport("shcore.dll")]
        private static extern int SetProcessDpiAwareness(int awareness);
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        /// <summary>
        /// 让桌面壳声明 DPI 感知：否则 Windows 会把整个窗口按系统缩放（本机 125%）位图拉伸，
        /// WebView2 里的文字（尤其设置弹窗的 12–14px 细小文案、折叠条款）会发虚。
        /// </summary>
        private static void EnableHighDpiAwareness()
        {
            try { if (SetProcessDpiAwarenessContext(new IntPtr(-4))) return; } catch { /* 旧系统无此 API */ }
            try { if (SetProcessDpiAwareness(2) == 0) return; } catch { /* shcore 不可用 */ }
            try { SetProcessDPIAware(); } catch { /* 忽略 */ }
        }

        [STAThread]
        private static void Main(string[] args)
        {
            EnableHighDpiAwareness();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainForm(args));
        }
    }

    internal sealed class MainForm : Form
    {
        private readonly WebView2 webView;
        private readonly string exeDir;
        private readonly string gameDir;
        private readonly string indexHtml;
        private readonly string saveDir;
        private readonly string smokeOutDir;
        private readonly int smokePhase;
        private readonly List<string> smokeLog = new List<string>();
        private bool initialized;
        private bool closing;
        private bool fullscreen;
        private FormBorderStyle savedBorder;
        private FormWindowState savedState;
        private Rectangle savedBounds;

        public MainForm(string[] args)
        {
            exeDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\', '/');
            gameDir = Path.Combine(exeDir, "game");
            indexHtml = Path.Combine(gameDir, "index.html");
            saveDir = Path.Combine(exeDir, "save-data");
            smokeOutDir = null;
            smokePhase = 1;

            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i] == null ? "" : args[i];
                if (a == "--smoke-test" && i + 1 < args.Length)
                {
                    smokeOutDir = args[++i];
                }
                else if (a.StartsWith("--smoke-test=", StringComparison.OrdinalIgnoreCase))
                {
                    smokeOutDir = a.Substring("--smoke-test=".Length);
                }
                else if (a.StartsWith("--smoke-phase=", StringComparison.OrdinalIgnoreCase))
                {
                    int p;
                    if (int.TryParse(a.Substring("--smoke-phase=".Length), out p)) smokePhase = p;
                }
            }

            Text = "烬誓之旅";
            BackColor = Color.FromArgb(11, 9, 24);
            ForeColor = Color.FromArgb(236, 228, 210);
            AutoScaleMode = AutoScaleMode.None;
            StartPosition = FormStartPosition.CenterScreen;
            KeyPreview = true;

            // DPI 感知后按系统缩放换算初始窗口的物理像素尺寸，保持与旧版接近的可视大小且不拉伸发虚
            float dpiScale = 1f;
            try
            {
                using (Graphics sg = Graphics.FromHwnd(IntPtr.Zero)) dpiScale = Math.Max(1f, sg.DpiX / 96f);
            }
            catch { dpiScale = 1f; }
            MinimumSize = new Size((int)Math.Round(1000 * dpiScale), (int)Math.Round(640 * dpiScale));

            try
            {
                string ico = Path.Combine(exeDir, "app.ico");
                if (File.Exists(ico)) Icon = new Icon(ico);
            }
            catch { /* 图标缺失不影响运行 */ }

            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            int minW = (int)Math.Round(1000 * dpiScale), minH = (int)Math.Round(640 * dpiScale);
            int capW = (int)Math.Round(1600 * dpiScale), capH = (int)Math.Round(1000 * dpiScale);
            int w = Math.Min(capW, Math.Max(minW, wa.Width - 40));
            int h = Math.Min(capH, Math.Max(minH, wa.Height - 60));
            ClientSize = new Size(w, h);

            webView = new WebView2();
            webView.Dock = DockStyle.Fill;
            webView.DefaultBackgroundColor = Color.FromArgb(11, 9, 24);
            Controls.Add(webView);

            Shown += OnFormShown;
            KeyDown += OnFormKeyDown;
            FormClosing += OnFormClosing;
        }

        private async void OnFormShown(object sender, EventArgs e)
        {
            if (initialized) return;
            initialized = true;
            try
            {
                Directory.CreateDirectory(saveDir);
                if (!File.Exists(indexHtml))
                {
                    throw new FileNotFoundException("未找到游戏资源文件 game\\index.html，请保持本目录结构完整。", indexHtml);
                }
                if (string.IsNullOrEmpty(smokeOutDir) == false) Directory.CreateDirectory(smokeOutDir);

                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, saveDir, null);
                await webView.EnsureCoreWebView2Async(env);

                CoreWebView2Settings s = webView.CoreWebView2.Settings;
                s.AreDevToolsEnabled = false;
                s.AreDefaultContextMenusEnabled = false;
                s.IsStatusBarEnabled = false;
                s.AreBrowserAcceleratorKeysEnabled = false;
                s.IsZoomControlEnabled = false;
                s.IsBuiltInErrorPageEnabled = true;

                webView.CoreWebView2.NavigationStarting += OnNavigationStarting;
                webView.CoreWebView2.NewWindowRequested += OnNewWindowRequested;
                webView.CoreWebView2.NavigationCompleted += OnNavigationCompleted;
                webView.CoreWebView2.ProcessFailed += OnProcessFailed;

                if (string.IsNullOrEmpty(smokeOutDir) == false)
                {
                    await webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
                        "window.__smokeErrors=[];" +
                        "window.addEventListener('error',function(e){window.__smokeErrors.push(String(e.message||e.error||(e.target&&e.target.src)||e.target));},true);" +
                        "window.addEventListener('unhandledrejection',function(e){window.__smokeErrors.push('rejection:'+String(e.reason));});");
                }

                webView.CoreWebView2.Navigate(new Uri(indexHtml).AbsoluteUri);
            }
            catch (Exception ex)
            {
                HandleFatal("启动失败", ex.ToString());
            }
        }

        private void OnNavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            string uri = e.Uri == null ? "" : e.Uri;
            if (!uri.StartsWith("file:", StringComparison.OrdinalIgnoreCase))
            {
                e.Cancel = true;
                if (string.IsNullOrEmpty(smokeOutDir) == false) smokeLog.Add("blocked-navigation:" + uri);
            }
        }

        private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
        }

        private void OnProcessFailed(object sender, CoreWebView2ProcessFailedEventArgs e)
        {
            if (closing) return;
            if (string.IsNullOrEmpty(smokeOutDir) == false)
            {
                smokeLog.Add("process-failed:" + e.ProcessFailedKind.ToString());
            }
        }

        private async void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            if (string.IsNullOrEmpty(smokeOutDir) != false) return;

            if (!e.IsSuccess)
            {
                WriteResult("phase" + smokePhase + "-result.txt", "FAIL|navigation|" + e.WebErrorStatus.ToString());
                CloseSmoke(1);
                return;
            }

            try
            {
                await RunSmokeAsync();
            }
            catch (Exception ex)
            {
                WriteResult("phase" + smokePhase + "-result.txt", "FAIL|exception|" + ex.ToString());
                CloseSmoke(1);
            }
        }

        private async Task RunSmokeAsync()
        {
            // 等待 bootWithSave / 标题渲染 / 字体与图片首帧稳定
            await Task.Delay(1000);

            if (smokePhase == 2)
            {
                await CapturePreviewAsync(Path.Combine(smokeOutDir, "phase2-boot.png"));
                string js2 =
                    "(function(){try{" +
                    "var raw=localStorage.getItem('cb.save.v1');" +
                    "var prompt=document.getElementById('savePrompt');" +
                    "var okPrompt=!!raw&&!!prompt&&prompt.classList.contains('show');" +
                    "var cont=document.getElementById('saveContinue');" +
                    "window.__CB_NO_STORY__=true;" +
                    "if(cont)cont.click();" +
                    "var inBattle=document.querySelectorAll('#handArea .card').length>0;" +
                    "var mapShown=document.getElementById('mapView').classList.contains('show');" +
                    "var okResume=inBattle||mapShown;" +
                    "var st=null;try{st=JSON.parse(localStorage.getItem('cb.settings.v1')||'{}');}catch(e2){st={};}" +
                    "var errs=window.__smokeErrors||[];" +
                    "var ok=okPrompt&&okResume&&errs.length===0;" +
                    "return (ok?'PASS':'FAIL')+'|save='+(!!raw)+' prompt='+okPrompt+' resumed='+okResume+' battle='+inBattle+' map='+mapShown+' settingsLang='+st.lang+' errors='+errs.join(';');" +
                    "}catch(e){return 'FAIL|exception|'+(e&&e.stack||e);}})()";
                string res2 = await ExecAsync(js2);
                smokeLog.Add("phase2-js:" + res2);
                await Task.Delay(900);
                await CapturePreviewAsync(Path.Combine(smokeOutDir, "phase2-resumed.png"));
                WriteResult("phase2-result.txt", res2);
                await Task.Delay(700);
                CloseSmoke(res2.StartsWith("PASS", StringComparison.Ordinal) ? 0 : 1);
                return;
            }

            // ---------- phase 1：从标题进入地图 → 进入首战 → 出牌 → 设置与存档 ----------
            await CapturePreviewAsync(Path.Combine(smokeOutDir, "phase1-title.png"));

            string js1a =
                "(function(){try{" +
                "var b=window.__battle;" +
                "var title=document.getElementById('titleScreen');" +
                "var okTitle=!!title&&title.classList.contains('show');" +
                    "var nt=document.getElementById('v30Notice');" +
                    "if(nt&&nt.classList.contains('show')){var nc=document.getElementById('v30NoticeClose')||document.getElementById('v30NoticeOk');if(nc)nc.click();}" +
                    "window.__CB_NO_STORY__=true;" +
                    "var btn=document.getElementById('titleStart');" +
                "if(btn)btn.click();" +
                "var map=document.getElementById('mapView');" +
                "var okMap=!!map&&map.classList.contains('show');" +
                "var mm=b.getMap();" +
                "var start=mm&&mm.reachable&&mm.reachable[0];" +
                "return (okTitle&&okMap&&!!start?'PASS':'FAIL')+'|title='+okTitle+' map='+okMap+' reachable='+(mm&&mm.reachable?mm.reachable.join(','):'')+' mapPos='+(mm?mm.mapPos:'');" +
                "}catch(e){return 'FAIL|exception|'+(e&&e.stack||e);}})()";
            string res1a = await ExecAsync(js1a);
            smokeLog.Add("phase1a-js:" + res1a);
            await Task.Delay(500);
            await CapturePreviewAsync(Path.Combine(smokeOutDir, "phase1-map.png"));

            string js1b =
                "(function(){try{" +
                "var b=window.__battle;var mm=b.getMap();var id=mm&&mm.reachable&&mm.reachable[0];" +
                "var okNode=!!id&&b.selectMapNode(id);" +
                "var st=b.getState();" +
                "var hand=st&&st.hand?st.hand.length:0;" +
                "var cards=document.querySelectorAll('#handArea .card').length;" +
                "return (okNode&&hand>0&&cards>0?'PASS':'FAIL')+'|node='+id+' hand='+hand+' domCards='+cards+' energy='+(st?st.energy:-1)+' enemy='+(st&&st.enemy?st.enemy.name+':'+st.enemy.hp:'none');" +
                "}catch(e){return 'FAIL|exception|'+(e&&e.stack||e);}})()";
            string res1b = await ExecAsync(js1b);
            smokeLog.Add("phase1b-js:" + res1b);
            await Task.Delay(800);
            await CapturePreviewAsync(Path.Combine(smokeOutDir, "phase1-battle.png"));

            string js1c =
                "(function(){try{" +
                "var b=window.__battle;var st=b.getState();var cards=b.getCards();" +
                "var att=-1;" +
                "for(var i=0;i<st.hand.length;i++){var id=st.hand[i].id;if(cards[id]&&cards[id].type==='attack'&&cards[id].cost<=st.energy){att=i;break;}}" +
                "var hp0=st.enemy.hp;var en0=st.energy;var hand0=st.hand.length;" +
                "if(att>=0)b.select(att);" +
                "var selected=b.getSelected();" +
                "var playRes='none';" +
                "if(att>=0){b.playCard(att);playRes='played';}" +
                "b.setLang('en');var enOk=document.getElementById('endTurn').textContent==='End Turn';" +
                "b.setLang('zh');var zhOk=document.getElementById('endTurn').textContent==='结束回合';" +
                "var saved=window.CardSave&&window.CardSave.saveRun();" +
                "var raw=localStorage.getItem('cb.save.v1');" +
                "var errs=window.__smokeErrors||[];" +
                "var ok=att>=0&&!!selected&&enOk&&zhOk&&!!saved&&!!raw&&raw.length>20&&errs.length===0;" +
                "return (ok?'PASS':'FAIL')+'|play='+playRes+' idx='+att+' hp='+hp0+'->'+st.enemy.hp+' (read after) energy='+en0+' selected='+(!!selected)+' lang='+enOk+'/'+zhOk+' saved='+(!!raw)+' errs='+errs.length+(errs.length?'['+errs.join(';')+']':'');" +
                "}catch(e){return 'FAIL|exception|'+(e&&e.stack||e);}})()";
            string res1c = await ExecAsync(js1c);
            smokeLog.Add("phase1c-js:" + res1c);

            // 验证出牌后的异步动画/状态（稍等后读取当前血量）
            await Task.Delay(1200);
            await CapturePreviewAsync(Path.Combine(smokeOutDir, "phase1-played.png"));
            string js1d =
                "(function(){try{" +
                "var b=window.__battle;var st=b.getState();" +
                "var errs=window.__smokeErrors||[];" +
                "return 'INFO|energy='+st.energy+' enemyHp='+st.enemy.hp+' hand='+st.hand.length+' selected='+String(b.getSelected())+' errs='+errs.length;" +
                "}catch(e){return 'FAIL|exception|'+(e&&e.stack||e);}})()";
            string res1d = await ExecAsync(js1d);
            smokeLog.Add("phase1d-js:" + res1d);

            string combined = "phase1a:" + res1a + "\nphase1b:" + res1b + "\nphase1c:" + res1c + "\nphase1d:" + res1d;
            bool pass = res1a.StartsWith("PASS", StringComparison.Ordinal)
                && res1b.StartsWith("PASS", StringComparison.Ordinal)
                && res1c.StartsWith("PASS", StringComparison.Ordinal);
            WriteResult("phase1-result.txt", (pass ? "PASS" : "FAIL") + "|combined\n" + combined);
            // 留出时间让 WebView2 把 localStorage 落盘到 save-data
            await Task.Delay(1200);
            CloseSmoke(pass ? 0 : 1);
        }

        private async Task<string> ExecAsync(string script)
        {
            string raw = await webView.CoreWebView2.ExecuteScriptAsync(script);
            if (raw == null) return "";
            try
            {
                JavaScriptSerializer ser = new JavaScriptSerializer();
                string s = ser.Deserialize<string>(raw);
                return s == null ? raw : s;
            }
            catch
            {
                return raw;
            }
        }

        private async Task CapturePreviewAsync(string file)
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                using (FileStream fs = new FileStream(file, FileMode.Create, FileAccess.Write, FileShare.Read))
                {
                    await webView.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs);
                    fs.Flush();
                }
            }
            catch (Exception ex)
            {
                smokeLog.Add("capture-failed:" + ex.Message);
            }
        }

        private void WriteResult(string fileName, string content)
        {
            try
            {
                Environment.SetEnvironmentVariable("CARD_BATTLE_SMOKE_PHASE", smokePhase.ToString());
                List<string> lines = new List<string>();
                lines.Add(content);
                lines.Add("exeDir=" + exeDir);
                lines.Add("saveDir=" + saveDir);
                lines.Add("saveDirExists=" + Directory.Exists(saveDir));
                lines.Add("gameDir=" + gameDir);
                lines.Add("indexHtmlExists=" + File.Exists(indexHtml));
                foreach (string s in smokeLog) lines.Add("log:" + s);
                File.WriteAllLines(Path.Combine(smokeOutDir, fileName), lines.ToArray(), new UTF8Encoding(false));
            }
            catch { /* 测试结果写入失败时忽略 */ }
        }

        private void CloseSmoke(int exitCode)
        {
            closing = true;
            try { if (webView != null) webView.Dispose(); } catch { }
            Environment.ExitCode = exitCode;
            Close();
        }

        private void HandleFatal(string title, string detail)
        {
            closing = true;
            if (!string.IsNullOrEmpty(smokeOutDir))
            {
                try
                {
                    Directory.CreateDirectory(smokeOutDir);
                    File.WriteAllText(Path.Combine(smokeOutDir, "phase" + smokePhase + "-fatal.txt"), title + "\n" + detail, new UTF8Encoding(false));
                }
                catch { }
                Environment.ExitCode = 1;
                try { Close(); } catch { }
                return;
            }
            MessageBox.Show(this, detail, title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }

        private void OnFormKeyDown(object sender, KeyEventArgs e)
        {
            if (e.KeyCode == Keys.F11)
            {
                e.Handled = true;
                ToggleFullscreen();
            }
        }

        private void ToggleFullscreen()
        {
            if (!fullscreen)
            {
                savedBorder = FormBorderStyle;
                savedState = WindowState;
                savedBounds = Bounds;
                FormBorderStyle = FormBorderStyle.None;
                WindowState = FormWindowState.Normal;
                Bounds = Screen.FromControl(this).Bounds;
                fullscreen = true;
            }
            else
            {
                FormBorderStyle = savedBorder;
                WindowState = savedState;
                Bounds = savedBounds;
                fullscreen = false;
            }
        }

        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            closing = true;
            try { if (webView != null) webView.Dispose(); } catch { }
        }
    }
}