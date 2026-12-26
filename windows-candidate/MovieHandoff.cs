using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;

namespace YQXYY.Windows {
 internal static class HandoffPolicy {
   internal static bool Provider(string raw,string route,string host,out Uri url){
     url=null;Uri u; if(!MediaPolicy.PublicHttps(raw,out u)||u.Host!=host)return false;
     var id=Regex.Match(route??"",@"^#/movie/(?:tmdb-movie-(\d+)|[A-Za-z0-9_.%-]+)/vs-film-tmdb(\d+)-ep\d+$");
     if(!id.Success)return false;
     string expected=id.Groups[2].Value;
     if(id.Groups[1].Success&&id.Groups[1].Value!=expected)return false;
     if(host=="vidrock.net"){if(!Regex.IsMatch(u.AbsolutePath,@"^/movie/"+expected+@"/?$"))return false;}
     else if(host=="embedbandit.com"){if(!Regex.IsMatch(u.AbsolutePath,@"^/embed/movie/?$")||HttpUtility.ParseQueryString(u.Query)["tmdb"]!=expected)return false;}
     else return false;
     url=u;return true;
   }
   internal static bool SameProvider(Uri provider,string raw,bool allowOriginOnly){
     Uri u;if(provider==null||!MediaPolicy.PublicHttps(raw,out u)||u.GetLeftPart(UriPartial.Authority)!=provider.GetLeftPart(UriPartial.Authority))return false;
     if(allowOriginOnly&&u.AbsolutePath=="/"&&u.Query=="")return true;
     return u.AbsolutePath.TrimEnd('/')==provider.AbsolutePath.TrimEnd('/')&&u.Query==provider.Query;
   }
   internal static string MediaKind(string raw,string contentType){
     Uri u;if(!MediaPolicy.PublicHttps(raw,out u))return null;
     string path=u.AbsolutePath,mime=contentType??"";
     if(path.EndsWith(".m3u8",StringComparison.OrdinalIgnoreCase)&&(mime.IndexOf("mpegurl",StringComparison.OrdinalIgnoreCase)>=0||mime.StartsWith("text/plain",StringComparison.OrdinalIgnoreCase)||mime.StartsWith("application/octet-stream",StringComparison.OrdinalIgnoreCase)))return "hls";
     if(path.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase)&&mime.IndexOf("video/mp4",StringComparison.OrdinalIgnoreCase)>=0)return "mp4";
     return null;
   }
   internal static bool ScopedResponse(Uri provider,string referer,string requestOrigin){
     if(SameProvider(provider,referer,true))return true;
     return String.IsNullOrEmpty(referer)&&provider!=null&&String.Equals(requestOrigin,provider.GetLeftPart(UriPartial.Authority),StringComparison.OrdinalIgnoreCase);
   }
   // Same selected provider, successful uncredentialed playback response can be
   // preflighted even if its wrapper does not expose an HTML5 playback clock.
   internal static bool CanPreflight(bool scoped,bool exactDirect,bool hasVideoState,double elapsed){
     return elapsed>=2.5&&(scoped||(exactDirect&&hasVideoState));
   }
   internal static bool MediaResponse(string raw,string method,int status,string contentType,string referer,bool hasCredentials,Uri provider){
     return !hasCredentials&&method=="GET"&&(status==200||status==206)&&MediaKind(raw,contentType)!=null&&SameProvider(provider,referer,true);
   }
   internal static bool ExactDirectResponse(string raw,string directSource,string method,int status,string contentType,bool hasCredentials){
     return !hasCredentials&&method=="GET"&&(status==200||status==206)&&MediaKind(raw,contentType)!=null&&MediaPolicy.DirectUrl(directSource)&&String.Equals(raw,directSource,StringComparison.Ordinal);
   }
   internal static bool ValidState(double duration,double position){return !double.IsNaN(duration)&&!double.IsInfinity(duration)&&!double.IsNaN(position)&&!double.IsInfinity(position)&&duration>=180&&duration<=43200&&position>0&&position<duration;}
 }
 internal sealed class MovieHandoff {
   readonly CoreWebView2 core;readonly System.Windows.Forms.Timer timer;readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=16000};
   Uri provider;string route,key;DateTime begun;double duration,position;string directSource="";bool offered,finished,reported;string lastStatus="",lastFailure="";long offerSerial;string token;Uri offeredUri;CoreWebView2Frame providerFrame;
   sealed class Observed { public Uri Url; public string Mime; public int Status; public string Method; public bool Scoped; }
   readonly List<Observed> candidates=new List<Observed>();readonly HashSet<string> attempted=new HashSet<string>();
   public MovieHandoff(CoreWebView2 core){
     this.core=core;
     core.WebMessageReceived+=async(s,e)=>await ParentMessage(e);
     core.FrameCreated+=(s,e)=>{var f=e.Frame;f.WebMessageReceived+=async(a,b)=>await PlayerState(f,b);f.Destroyed+=(a,b)=>{if(providerFrame==f&&!finished&&!offered){providerFrame=null;duration=position=0;directSource="";candidates.Clear();}};};
     core.WebResourceResponseReceived+=async(s,e)=>await Observe(e);
     core.SourceChanged+=(s,e)=>{if(provider!=null&&!Current())Clear();};
     timer=new System.Windows.Forms.Timer{Interval=1000};
     timer.Tick+=async(s,e)=>{if(core==null||provider==null||!Current()||reported||finished)return;
       if(DateTime.UtcNow-begun>=TimeSpan.FromSeconds(90)||attempted.Count>=3&&!offered){reported=true;await Diagnostic(candidates.Any(x=>x.Scoped)?(String.IsNullOrEmpty(lastFailure)?"PREFLIGHT_FAILED":"PREFLIGHT_FAILED:"+lastFailure):"NO_COMPATIBLE_MEDIA","failed");return;}
       if(!offered)await TryOffer();
       if(!offered&&candidates.Count==0&&DateTime.UtcNow-begun>=TimeSpan.FromSeconds(12))await Diagnostic("WAITING_MEDIA","waiting");
     };timer.Start();
   }
   void Clear(){provider=null;route=key=token=null;offered=false;finished=false;reported=false;lastStatus="";lastFailure="";offeredUri=null;providerFrame=null;duration=position=0;directSource="";candidates.Clear();attempted.Clear();}
   bool Current(){if(provider==null||!MediaPolicy.Trusted(core.Source))return false;try{return new Uri(core.Source).Fragment==route;}catch{return false;}}
   bool Active()=>Current()&&!finished&&DateTime.UtcNow-begun<TimeSpan.FromSeconds(90);
   Dictionary<string,object> Parse(string raw){if(raw==null||raw.Length>8192)return null;try{return json.Deserialize<Dictionary<string,object>>(raw);}catch{return null;}}
   static string Str(Dictionary<string,object>d,string k)=>d!=null&&d.ContainsKey(k)?Convert.ToString(d[k],CultureInfo.InvariantCulture):"";
   static double Num(Dictionary<string,object>d,string k)=>d!=null&&d.ContainsKey(k)&&double.TryParse(Str(d,k),NumberStyles.Float,CultureInfo.InvariantCulture,out double v)?v:double.NaN;
   async Task Diagnostic(string detail,string state="failed"){if(!Current()||lastStatus==state+"|"+detail)return;lastStatus=state+"|"+detail;try{await core.ExecuteScriptAsync("window.MovieClassroom?.onNativeHandoffStatus?.("+json.Serialize(key)+","+json.Serialize(state)+","+json.Serialize(detail)+")");}catch{}}
   async Task ParentMessage(CoreWebView2WebMessageReceivedEventArgs e){
     if(!MediaPolicy.Trusted(e.Source))return;var d=Parse(e.WebMessageAsJson);
     if(Str(d,"channel")!="yqxyy-windows-handoff-v1")return;
     string action=Str(d,"action");
     if(action=="clear"){Clear();return;}
     if(action=="begin"){
       Clear();string candidateRoute=Str(d,"route"),host=Str(d,"host");Uri approved;
       if(!MediaPolicy.Trusted(core.Source)||new Uri(core.Source).Fragment!=candidateRoute||Str(d,"englishDub")=="True"||!HandoffPolicy.Provider(Str(d,"providerUrl"),candidateRoute,host,out approved))return;
       double revision=Num(d,"revision");if(double.IsNaN(revision)||revision<0||revision>int.MaxValue||revision!=Math.Floor(revision))return;
       provider=approved;route=candidateRoute;key=route+"|"+((long)revision).ToString(CultureInfo.InvariantCulture)+"|"+host;begun=DateTime.UtcNow;try{await core.ExecuteScriptAsync("window.MovieClassroom?.onNativeHandoffArmed?.("+json.Serialize(key)+")");}catch{}await Diagnostic("ARMED","waiting");return;
     }
     if(!Active()||Str(d,"route")!=route||Str(d,"host")!=provider.Host||key!=route+"|"+Str(d,"revision")+"|"+provider.Host)return;
     if(action=="result"&&offered&&Num(d,"offer")==offerSerial){
       bool ok=Str(d,"ok")=="True";offered=false;token=null;offeredUri=null;
       if(ok){finished=true;candidates.Clear();await Diagnostic("HANDOFF_OK","ready");return;}
       string reason=Str(d,"reason");lastFailure=Regex.IsMatch(reason,@"^[A-Za-z0-9_]{1,80}$")?reason:"PLAYER_ERROR";await Diagnostic("REJECTED:"+lastFailure,"waiting");
       // Do not repeat a rejected address; allow a different observed candidate or the original embed.
       await TryOffer();
     }
     if(action=="progress"&&Str(d,"providerUrl")==provider.AbsoluteUri){
       double dur=Num(d,"duration"),pos=Num(d,"position");
       if(HandoffPolicy.ValidState(dur,pos)){duration=dur;position=pos;await TryOffer();}
     }
     // Only independently successful and scoped media responses can be
     // preflighted without a player clock. Progress is not a media authorization.
   }
   async Task PlayerState(CoreWebView2Frame frame,CoreWebView2WebMessageReceivedEventArgs e){
     if(!Active()||!HandoffPolicy.SameProvider(provider,e.Source,false))return;
     var d=Parse(e.WebMessageAsJson);if(Str(d,"channel")!="yqxyy-windows-provider-state-v1"||Str(d,"playing")!="True")return;
     double dur=Num(d,"duration"),pos=Num(d,"position");if(!HandoffPolicy.ValidState(dur,pos))return;
     if(providerFrame!=null&&providerFrame!=frame)return;
     providerFrame=frame;duration=dur;position=pos;var direct=Str(d,"directSource");directSource=MediaPolicy.DirectUrl(direct)?direct:"";await TryOffer();
   }
   async Task Observe(CoreWebView2WebResourceResponseReceivedEventArgs e){
     if(!Active()||offered)return;
     try{
       var req=e.Request;var res=e.Response;string referrer=req.Headers.Contains("Referer")?req.Headers.GetHeader("Referer"):"";
       string mime=res.Headers.Contains("Content-Type")?res.Headers.GetHeader("Content-Type"):"";
       string origin=req.Headers.Contains("Origin")?req.Headers.GetHeader("Origin"):"";
       // Successful normal playback only. Do not read or retain Cookie or Authorization values,
       // intercept a license exchange, change source headers, or extract protected media.
       bool credentials=req.Headers.Contains("Cookie")||req.Headers.Contains("Authorization");
       // Retain only successful media responses without credentials. If Referer is absent,
       // an exact currentSrc from the already-validated selected video must match before use.
       if(credentials||req.Method!="GET"||(res.StatusCode!=200&&res.StatusCode!=206)||HandoffPolicy.MediaKind(req.Uri,mime)==null)return;
       bool scoped=HandoffPolicy.ScopedResponse(provider,referrer,origin);
       if(!scoped&&(!String.IsNullOrEmpty(referrer)||!String.IsNullOrEmpty(origin)))return;
       var u=new Uri(req.Uri);if(!candidates.Any(x=>x.Url.AbsoluteUri==u.AbsoluteUri)){if(candidates.Count>=12){int index=candidates.FindIndex(x=>!x.Scoped&&x.Url.AbsoluteUri!=directSource);if(index<0)return;candidates.RemoveAt(index);}candidates.Add(new Observed{Url=u,Mime=mime,Status=res.StatusCode,Method=req.Method,Scoped=scoped});}
       if(scoped)await Diagnostic("MEDIA_SEEN","waiting");
       await TryOffer();
     }catch{}
   }
   async Task TryOffer(){
     if(!Active()||offered)return;
     double elapsed=(DateTime.UtcNow-begun).TotalSeconds;bool hasState=providerFrame!=null&&HandoffPolicy.ValidState(duration,position);
     var match=candidates.Where(x=>!attempted.Contains(x.Url.AbsoluteUri)&&HandoffPolicy.CanPreflight(x.Scoped,HandoffPolicy.ExactDirectResponse(x.Url.AbsoluteUri,directSource,x.Method,x.Status,x.Mime,false),hasState,elapsed)).OrderBy(x=>x.Url.AbsoluteUri==directSource?0:x.Url.AbsolutePath.IndexOf("master",StringComparison.OrdinalIgnoreCase)>=0?1:2).FirstOrDefault();
     if(match==null||attempted.Count>=3)return;
     var u=match.Url;
     attempted.Add(u.AbsoluteUri);offered=true;offeredUri=u;token=Guid.NewGuid().ToString("N");long offer=++offerSerial;string currentKey=key;
     await Diagnostic("CHECKING_MEDIA","preflight");
     if(!Active()||!offered||key!=currentKey||offer!=offerSerial||token==null||offeredUri==null)return;
     // Only an opaque in-process offer enters course JS, never a signed CDN address.
     string synthetic=MediaPolicy.Origin+"/_windows-offer/"+token+(u.AbsolutePath.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase)?".mp4":".m3u8");
     string script="(function(){return !!window.MovieClassroom?.acceptWebHandoff?.("+json.Serialize(key)+","+json.Serialize(synthetic)+","+offer.ToString(CultureInfo.InvariantCulture)+","+(HandoffPolicy.ValidState(duration,position)?duration.ToString(CultureInfo.InvariantCulture):"null")+","+position.ToString(CultureInfo.InvariantCulture)+");})()";
     string reply=await core.ExecuteScriptAsync(script);
     if(reply!="true"&&offered&&key==currentKey&&offer==offerSerial){offered=false;offeredUri=null;token=null;await Diagnostic("OFFER_REJECTED","waiting");}
   }
   internal bool IsOffer(string raw)=>raw!=null&&raw.StartsWith(MediaPolicy.Origin+"/_windows-offer/",StringComparison.Ordinal);
   internal Uri Claim(string raw){
     if(!Active()||!offered||token==null||offeredUri==null||raw!=MediaPolicy.Origin+"/_windows-offer/"+token+(offeredUri.AbsolutePath.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase)?".mp4":".m3u8"))throw new InvalidOperationException("无有效媒体交接");
     Uri u=offeredUri;offeredUri=null;return u;
   }
 }
}
