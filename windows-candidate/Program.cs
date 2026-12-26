using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly: AssemblyTitle("一起学英语")]
[assembly: AssemblyProduct("一起学英语 Windows")]
[assembly: AssemblyVersion("0.15.0.0")]
[assembly: AssemblyFileVersion("0.15.0.0")]
namespace YQXYY.Windows {
 static class Program {
  [STAThread] static void Main(string[] args){
    bool validate=args.Contains("--validate");
    using(var m=new Mutex(true,@"Local\YQXYY.Windows.0.14",out bool first)){
      if(!first&&!validate){MessageBox.Show("一起学英语已运行。");return;}
      Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
      using(var form=new StudyWindow(validate))Application.Run(form);
    }
  }
 }
 sealed class StudyWindow:Form {
   const string Origin=MediaPolicy.Origin,Version="0.15.0",Release="https://github.com/xiangleimomo/yqxyy-r2/releases/tag/windows-app-latest";
   readonly WebView2 web=new WebView2();readonly bool validate;
   readonly Dictionary<string,byte[]> assets=new Dictionary<string,byte[]>(StringComparer.Ordinal);
   MediaBroker broker;MenuStrip bar;bool initialized,immersive,pageFullscreen,browserFullscreen,manualFullscreen;FormWindowState oldState;FormBorderStyle oldBorder;Rectangle oldBounds;Size oldMinimum;bool oldTopMost,oldMenuVisible;
   static readonly HashSet<string> Roots=new HashSet<string>(new[]{"js","css","assets","arcade","source-lab","shiguang"},StringComparer.Ordinal);
   string AssetPath(string raw,string method){
      if(!MediaPolicy.Trusted(raw)||(method!="GET"&&method!="HEAD"))return null;
      string p=Uri.UnescapeDataString(new Uri(raw).AbsolutePath).TrimStart('/');
      if(p.IndexOf('\\')>=0||p.IndexOf('\0')>=0||p.Split('/').Any(x=>x==".."||x=="."))return null;
      if(p==""||p=="index.html")return "index.html";
      if(!Roots.Contains(p.Split('/')[0]))return null;
      if(p.EndsWith("/")||p=="shiguang"||p=="source-lab")p=p.TrimEnd('/')+"/index.html";
      return p;
   }
   static string Mime(string name){switch(Path.GetExtension(name).ToLowerInvariant()){
     case ".html":return "text/html; charset=utf-8";case ".js":case ".mjs":return "text/javascript; charset=utf-8";case ".css":return "text/css; charset=utf-8";case ".json":return "application/json";case ".svg":return "image/svg+xml";case ".png":return "image/png";case ".jpeg":case ".jpg":return "image/jpeg";case ".webp":return "image/webp";case ".gif":return "image/gif";case ".woff":return "font/woff";case ".woff2":return "font/woff2";case ".ttf":return "font/ttf";case ".vtt":return "text/vtt; charset=utf-8";case ".wasm":return "application/wasm";case ".pdf":return "application/pdf";case ".mp3":return "audio/mpeg";case ".mp4":return "video/mp4";default:return "application/octet-stream";}}
   void LoadAssets(){using(var raw=Assembly.GetExecutingAssembly().GetManifestResourceStream("YQXYY.site.zip"))using(var archive=new ZipArchive(raw,ZipArchiveMode.Read))foreach(var entry in archive.Entries)if(entry.Name!="")using(var b=new MemoryStream()){using(var s=entry.Open())s.CopyTo(b);assets.Add(entry.FullName,b.ToArray());}}
   public StudyWindow(bool validate){
      this.validate=validate;Text="一起学英语 · Windows";Width=1440;Height=920;MinimumSize=new Size(800,600);StartPosition=FormStartPosition.CenterScreen;Icon=Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
      bar=new MenuStrip();var study=new ToolStripMenuItem("学习");
      foreach(var pair in new[]{new[]{"首页","home"},new[]{"动画故事","home/all"},new[]{"光影课堂","movies"},new[]{"视频精学","video-study"},new[]{"阅读","reading"},new[]{"我的","mobile-me"}}){string route=pair[1];study.DropDownItems.Add(pair[0],null,(s,e)=>Navigate(route));}
      study.DropDownItems.Add("退出",null,(s,e)=>Close());var view=new ToolStripMenuItem("窗口");view.DropDownItems.Add("返回",null,(s,e)=>{if(web.CanGoBack)web.GoBack();});view.DropDownItems.Add("前进",null,(s,e)=>{if(web.CanGoForward)web.GoForward();});view.DropDownItems.Add("刷新",null,(s,e)=>{if(initialized)web.Reload();});
      view.DropDownItems.Add("放大",null,(s,e)=>web.ZoomFactor=Math.Min(2.5,web.ZoomFactor+.1));view.DropDownItems.Add("缩小",null,(s,e)=>web.ZoomFactor=Math.Max(.5,web.ZoomFactor-.1));view.DropDownItems.Add("全屏 / 退出",null,(s,e)=>ToggleFullscreen());
      var help=new ToolStripMenuItem("帮助");help.DropDownItems.Add("关于",null,(s,e)=>MessageBox.Show(this,"Windows 轻量精学测试版 "+Version+"\n动画故事和光影课堂直接观看；视频精学保留独立媒体会话、逐句播放与字幕时钟。\nB站仅公开游客视频；仅嵌入线路需要提供官方控制接口或授权直链。"));
      bar.Items.AddRange(new ToolStripItem[]{study,view,help});MainMenuStrip=bar;web.Dock=DockStyle.Fill;Controls.Add(web);Controls.Add(bar);bar.Dock=DockStyle.Top;
      KeyPreview=true;Activated+=(s,e)=>{if(immersive){TopMost=true;Bounds=Screen.FromControl(this).Bounds;}};Deactivate+=(s,e)=>{if(immersive)TopMost=oldTopMost;};
      if(validate){Opacity=0;ShowInTaskbar=false;}
      Shown+=async(s,e)=>await Init();FormClosed+=(s,e)=>broker?.Dispose();
   }
   void Navigate(string route){if(initialized)web.CoreWebView2.Navigate(Origin+"/#/"+route);}
   // Maximize occupies the monitor working area, which excludes the system taskbar.
   // Use a borderless, normal-state window over the monitor *bounds*, not WorkingArea.
   // Never change Explorer or system taskbar settings; release topmost on deactivation.
   void SyncFullscreen(){Fullscreen(pageFullscreen||browserFullscreen||manualFullscreen);}
   void ToggleFullscreen(){if(immersive)ExitAllFullscreen();else{manualFullscreen=true;SyncFullscreen();}}
   void ExitAllFullscreen(){pageFullscreen=browserFullscreen=manualFullscreen=false;SyncFullscreen();
     if(initialized)_=web.CoreWebView2.ExecuteScriptAsync("window.dispatchEvent(new Event('sf-windows-exit-fullscreen'));if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});");
   }
   protected override bool ProcessCmdKey(ref Message msg,Keys keyData){
     if(keyData==Keys.F11){ToggleFullscreen();return true;}
     if(keyData==Keys.Escape&&immersive){ExitAllFullscreen();return true;}
     return base.ProcessCmdKey(ref msg,keyData);
   }
   void Fullscreen(bool on){
     if(on==immersive)return;
     if(on){Rectangle monitor=Screen.FromControl(this).Bounds;oldState=WindowState;oldBounds=oldState==FormWindowState.Normal?Bounds:RestoreBounds;oldBorder=FormBorderStyle;oldTopMost=TopMost;oldMinimum=MinimumSize;oldMenuVisible=bar.Visible;
       immersive=true;SuspendLayout();try{WindowState=FormWindowState.Normal;bar.Visible=false;MinimumSize=Size.Empty;FormBorderStyle=FormBorderStyle.None;Bounds=monitor;TopMost=true;Bounds=monitor;}finally{ResumeLayout(true);}
     }else{immersive=false;SuspendLayout();try{TopMost=oldTopMost;WindowState=FormWindowState.Normal;FormBorderStyle=oldBorder;MinimumSize=oldMinimum;Bounds=oldBounds;bar.Visible=oldMenuVisible;WindowState=oldState==FormWindowState.Minimized?FormWindowState.Normal:oldState;}finally{ResumeLayout(true);}}
   }
   void WindowMessage(CoreWebView2WebMessageReceivedEventArgs e){
     // Accept only trusted top-level app messages. External frames cannot reach this API.
     if(!MediaPolicy.Trusted(e.Source))return;
     try{var d=new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
       object channel,action,on;if(d==null||!d.TryGetValue("channel",out channel)||!Object.Equals(channel,"yqxyy-windows-window-v1")||!d.TryGetValue("action",out action))return;
       if(Object.Equals(action,"fullscreen")&&d.TryGetValue("on",out on)&&on is bool){pageFullscreen=(bool)on;SyncFullscreen();}
       else if(Object.Equals(action,"toggle"))ToggleFullscreen();
       else if(Object.Equals(action,"exit")&&immersive)ExitAllFullscreen();
     }catch{}
   }
   async System.Threading.Tasks.Task Init(){
     try{
       LoadAssets();var folder=validate?Path.Combine(Path.GetTempPath(),"YQXYY-Validate-"+Guid.NewGuid().ToString("N")):Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"YQXYY","WebView2");
       var env=await CoreWebView2Environment.CreateAsync(null,folder);await web.EnsureCoreWebView2Async(env);var core=web.CoreWebView2;
       core.Settings.AreDevToolsEnabled=false;core.Settings.AreHostObjectsAllowed=false;core.Settings.IsWebMessageEnabled=true;core.Settings.UserAgent=core.Settings.UserAgent+" YQXYYWindows/"+Version;
       await core.AddScriptToExecuteOnDocumentCreatedAsync("if(location.origin==='https://yqxxyy.netlify.app'){Object.defineProperty(window,'YQXYYWindows',{value:Object.freeze({getVersion:()=>Promise.resolve({version:'0.15.0'}),requestVideoFullscreen:on=>{if(window===window.top)window.chrome.webview.postMessage({channel:'yqxyy-windows-window-v1',action:'fullscreen',on:!!on});else try{window.top.YQXYYWindows.requestVideoFullscreen(!!on)}catch{}},openRelease:()=>window.open('"+Release+"','_blank','noopener')})});}");
       core.AddWebResourceRequestedFilter(Origin+"/*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
       core.WebResourceRequested+=(s,e)=>{string key=AssetPath(e.Request.Uri,e.Request.Method);byte[] data;if(key==null||!assets.TryGetValue(key,out data))return;string headers="Content-Type: "+Mime(key)+"\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store";if(key.StartsWith("shiguang/"))headers+="\r\nX-Frame-Options: DENY\r\nReferrer-Policy: no-referrer\r\nPermissions-Policy: camera=(), microphone=(), geolocation=()\r\nContent-Security-Policy: default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; connect-src 'self' https://*.supabase.co https://cdn.jsdelivr.net; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";e.Response=env.CreateWebResourceResponse(new MemoryStream(e.Request.Method=="HEAD"?new byte[0]:data,false),200,"OK",headers);};
       var handoff=new MovieHandoff(core);
       broker=new MediaBroker(core,env,handoff);
       // Same Android embedded-player control adapter, allowed exact origins and paths.
       string FrameAsset(string name)=>System.Text.Encoding.UTF8.GetString(assets["assets/video-study/"+name]);
       await core.AddScriptToExecuteOnDocumentCreatedAsync(FrameAsset("embed-control-policy.js")+"\n"+FrameAsset("flixcloud-control.js").Replace("__YQX_APP_ORIGIN__",Origin));
       await core.AddScriptToExecuteOnDocumentCreatedAsync(FrameAsset("windows-provider-state.js"));
       await core.AddScriptToExecuteOnDocumentCreatedAsync("if(window.parent===window&&location.origin==='https://yqxxyy.netlify.app'){Object.defineProperty(window,'YQXMovieHandoff',{value:Object.freeze({postMessage:raw=>{try{let d=JSON.parse(raw);window.chrome.webview.postMessage({...d,channel:'yqxyy-windows-handoff-v1'});}catch{}}})});}");
       
       core.NavigationStarting+=(s,e)=>{if(!MediaPolicy.Trusted(e.Uri))e.Cancel=true;};
       core.NewWindowRequested+=(s,e)=>{e.Handled=true;if(e.IsUserInitiated&&e.Uri==Release)Process.Start(new ProcessStartInfo(Release){UseShellExecute=true});};
       core.PermissionRequested+=(s,e)=>{e.State=MediaPolicy.Trusted(e.Uri)&&e.PermissionKind==CoreWebView2PermissionKind.Microphone&&e.IsUserInitiated&&MessageBox.Show(this,"允许本次英语跟读使用麦克风？","跟读权限",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;};
       core.DownloadStarting+=(s,e)=>{string u=e.DownloadOperation.Uri;if(!MediaPolicy.Trusted(u)&&!u.StartsWith("blob:"+Origin+"/",StringComparison.Ordinal))e.Cancel=true;};
       core.WebMessageReceived+=(s,e)=>WindowMessage(e);
       await core.AddScriptToExecuteOnDocumentCreatedAsync("if(location.origin==='https://yqxxyy.netlify.app'){window.addEventListener('keydown',e=>{if(e.key==='F11'){e.preventDefault();e.stopPropagation();try{window.top.chrome.webview.postMessage({channel:'yqxyy-windows-window-v1',action:'toggle'})}catch{}}else if(e.key==='Escape'&&!document.querySelector('dialog[open]')){try{window.top.chrome.webview.postMessage({channel:'yqxyy-windows-window-v1',action:'exit'})}catch{}}},true);}");
       core.ContainsFullScreenElementChanged+=(s,e)=>{browserFullscreen=core.ContainsFullScreenElement;SyncFullscreen();};
       core.SourceChanged+=(s,e)=>{if(e.IsNewDocument){pageFullscreen=browserFullscreen=false;SyncFullscreen();}};
       core.NavigationCompleted+=async(s,e)=>{Text=e.IsSuccess?"一起学英语 · Windows":"一起学英语 · 网络连接失败，请刷新";if(validate){string v=await core.ExecuteScriptAsync("JSON.stringify({origin:location.origin,app:typeof App!=='undefined',account:!!window.SFCloud,study:!!window.VideoStudyCatalog,bridge:!!window.YQXYYWindows,root:!!document.querySelector('#app')})");File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"validation-result.json"),v);Close();}};
       initialized=true;core.Navigate(Origin+"/?windows_build="+Version+"#/home");
     }catch(Exception ex){if(validate){File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"validation-error.txt"),ex.ToString());Close();}else{MessageBox.Show(this,"无法启动 Windows WebView2。请确认系统运行时已安装。\n"+ex.Message,"启动失败");Close();}}
   }
 }
}
