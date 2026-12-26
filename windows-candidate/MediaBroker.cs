using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Threading;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;

namespace YQXYY.Windows {
 internal static class MediaPolicy {
   internal const string Origin="https://yqxxyy.netlify.app";
   internal static bool Trusted(string raw){Uri u;return Uri.TryCreate(raw,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.Host=="yqxxyy.netlify.app"&&u.IsDefaultPort&&u.UserInfo=="";}
   internal static bool StudyFrame(string raw){Uri u;return Trusted(raw)&&Uri.TryCreate(raw,UriKind.Absolute,out u)&&(u.AbsolutePath=="/assets/video-study/"||u.AbsolutePath=="/assets/video-study/index.html");}
   internal static bool StudyRoute(string raw){Uri u;return Trusted(raw)&&Uri.TryCreate(raw,UriKind.Absolute,out u)&&Regex.IsMatch(u.Fragment,@"^#/(video-study/(lesson|series)/[A-Za-z0-9_.%/-]+|movie/[A-Za-z0-9_.%-]+(?:/vs-[a-z0-9_-]+)?|(?:series|lesson)/[a-zA-Z0-9_-]+(?:/[0-9]+)?)$");}
   internal static string RouteKey(string raw){if(!StudyRoute(raw))return "";var u=new Uri(raw);var m=Regex.Match(u.Fragment,@"^(#/movie/[A-Za-z0-9_.%-]+)/vs-[a-z0-9_-]+$");return m.Success?u.GetLeftPart(UriPartial.Path)+m.Groups[1].Value:u.GetLeftPart(UriPartial.Path)+u.Fragment;}
   internal static bool DirectUrl(string raw){Uri u;return PublicHttps(raw,out u)&&Regex.IsMatch(u.AbsolutePath,@"\.(m3u8|mp4)$",RegexOptions.IgnoreCase);}
   internal static bool PublicHttps(string raw,out Uri u){return Uri.TryCreate(raw,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.UserInfo==""&&u.IsDefaultPort&&u.HostNameType==UriHostNameType.Dns&&u.Host.Contains(".")&&!u.Host.EndsWith(".local",StringComparison.OrdinalIgnoreCase)&&!u.Host.EndsWith(".internal",StringComparison.OrdinalIgnoreCase)&&u.Host!="localhost";}
   internal static bool PublicIp(IPAddress ip){if(IPAddress.IsLoopback(ip))return false;if(ip.IsIPv4MappedToIPv6)ip=ip.MapToIPv4();byte[] b=ip.GetAddressBytes();if(b.Length==4)return b[0]!=0&&b[0]!=10&&b[0]!=127&&b[0]<224&&!(b[0]==169&&b[1]==254)&&!(b[0]==172&&b[1]>=16&&b[1]<=31)&&!(b[0]==192&&b[1]==168)&&!(b[0]==100&&b[1]>=64&&b[1]<=127)&&!(b[0]==198&&(b[1]==18||b[1]==19));return !ip.IsIPv6LinkLocal&&!ip.IsIPv6SiteLocal&&!ip.IsIPv6Multicast&&!ip.Equals(IPAddress.IPv6Any)&&(b[0]&0xfe)!=0xfc;}
   internal static bool ValidBili(string bv,int part){return Regex.IsMatch(bv??"","^BV[0-9A-Za-z]{10}$")&&part>=1&&part<=10000;}
   internal static string Suffix(Uri u){
     string ext=Path.GetExtension(u.AbsolutePath).ToLowerInvariant();
     return Regex.IsMatch(ext,@"^\.(?:m3u8|mp4|m4s|ts|aac|vtt|webvtt|webm|m4a|mp3|cmfv|cmfa)$")?ext:"";
   }
   internal static bool ManifestHeader(string text)=>text!=null&&text.TrimStart('\uFEFF',' ','\t','\r','\n').StartsWith("#EXTM3U",StringComparison.Ordinal);
   internal static async Task<byte[]> ReadBounded(Stream stream,int max,CancellationToken token){
     using(var result=new MemoryStream()){
       byte[] chunk=new byte[65536];int n;
       while((n=await stream.ReadAsync(chunk,0,chunk.Length,token).ConfigureAwait(false))>0){
         if(result.Length+n>max)throw new InvalidDataException("MEDIA_SIZE_LIMIT");
         result.Write(chunk,0,n);
       }
       return result.ToArray();
     }
   }
   internal static string RewriteManifest(string text,Uri source,Func<Uri,string> map){
     if(!ManifestHeader(text))throw new InvalidDataException("MANIFEST_INVALID");
     var lines=text.Replace("\r","").Split('\n');for(int i=0;i<lines.Length;i++){
       string line=lines[i].Trim();if(line.Length==0)continue;
       if((line.StartsWith("#EXT-X-KEY:")||line.StartsWith("#EXT-X-SESSION-KEY:"))&&!Regex.IsMatch(line,@"(?:^|[:,])METHOD=NONE(?:,|$)"))throw new InvalidDataException("MANIFEST_ENCRYPTED");
       if(!line.StartsWith("#"))lines[i]=map(new Uri(source,line));
       else if(line.Contains("URI=\""))lines[i]=Regex.Replace(line,@"URI=""([^""]+)""",m=>"URI=\""+map(new Uri(source,m.Groups[1].Value))+"\"");
     }
     return string.Join("\n",lines);
   }
 }
 internal sealed class MediaBroker:IDisposable {
   readonly CoreWebView2 core;readonly CoreWebView2Environment env;readonly MovieHandoff handoff;
   readonly HttpClient http=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false,UseCookies=false,AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate}){Timeout=TimeSpan.FromSeconds(30)};
   readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=2*1024*1024};
   sealed class Session { public string Id=Guid.NewGuid().ToString("N"); public string Route; public CoreWebView2Frame Frame; public bool Bili; public bool Hls; public Dictionary<string,Uri> Sources=new Dictionary<string,Uri>();public Dictionary<string,string> Reverse=new Dictionary<string,string>();}
   Session active; int epoch;
   public MediaBroker(CoreWebView2 core,CoreWebView2Environment env,MovieHandoff handoff){
     this.core=core;this.env=env;this.handoff=handoff;
     core.FrameCreated+=(s,e)=>{var frame=e.Frame;frame.WebMessageReceived+=async(sender,message)=>await Receive(frame,message);frame.Destroyed+=(a,b)=>{if(active?.Frame==frame)Clear();};};
     core.NavigationStarting+=(s,e)=>{if(!MediaPolicy.StudyRoute(e.Uri)||active?.Route!=MediaPolicy.RouteKey(e.Uri))Clear();};
     core.SourceChanged+=(s,e)=>{if(active!=null&&MediaPolicy.RouteKey(core.Source)!=active.Route)Clear();};
     core.AddWebResourceRequestedFilter(MediaPolicy.Origin+"/_windows-media/*",CoreWebView2WebResourceContext.All,CoreWebView2WebResourceRequestSourceKinds.All);
     core.WebResourceRequested+=async(s,e)=>{if(e.Request.Uri.StartsWith(MediaPolicy.Origin+"/_windows-media/",StringComparison.Ordinal))await Serve(e);};
   }
   void Clear(){epoch++;active=null;}
   static async Task CheckHost(Uri u){Uri checkedUri;if(!MediaPolicy.PublicHttps(u.AbsoluteUri,out checkedUri))throw new InvalidDataException("不支持该媒体地址");var ips=await Dns.GetHostAddressesAsync(u.DnsSafeHost);if(ips.Length==0||ips.Any(x=>!MediaPolicy.PublicIp(x)))throw new InvalidDataException("非公网媒体地址");}
   async Task<HttpResponseMessage> Fetch(Uri u,string range,bool bili,string method="GET"){
     for(int redirects=0;redirects<=3;redirects++){
       await CheckHost(u);
       using(var req=new HttpRequestMessage(method=="HEAD"?HttpMethod.Head:HttpMethod.Get,u)){
         req.Headers.UserAgent.ParseAdd("YQXYY-Windows/0.3");
         if(bili)req.Headers.Referrer=new Uri("https://www.bilibili.com/");
         if(!string.IsNullOrEmpty(range)){RangeHeaderValue rh;if(!RangeHeaderValue.TryParse(range,out rh)||rh.Ranges.Count!=1)throw new InvalidDataException("无效 Range");req.Headers.Range=rh;}
         var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead);
         int status=(int)res.StatusCode;
         if(status>=300&&status<400&&res.Headers.Location!=null){var next=new Uri(u,res.Headers.Location);res.Dispose();u=next;continue;}
         return res;
       }
     }throw new InvalidDataException("媒体重定向超限");
   }
   async Task<Dictionary<string,object>> Api(string endpoint,string query){
     using(var res=await Fetch(new Uri("https://api.bilibili.com/"+endpoint+"?"+query),null,true)){
       if(!res.IsSuccessStatusCode)throw new InvalidDataException("B站公开接口拒绝");
       var raw=await res.Content.ReadAsStringAsync();if(raw.Length>2*1024*1024)throw new InvalidDataException("公开视频元数据超限");
       var data=json.DeserializeObject(raw) as Dictionary<string,object>;
       if(data==null||Convert.ToInt32(data["code"])!=0||!(data["data"] is Dictionary<string,object>))throw new InvalidDataException("B站未允许游客播放");
       return (Dictionary<string,object>)data["data"];
     }
   }
   async Task<Tuple<Uri,int>> ResolveBili(string bv,int part){
     if(!MediaPolicy.ValidBili(bv,part))throw new InvalidDataException("BV/分P不合法");
     var info=await Api("x/web-interface/view","bvid="+Uri.EscapeDataString(bv));
     long cid=0;object pages;
     if(info.TryGetValue("pages",out pages)&&pages is object[])foreach(var item in (object[])pages){var page=item as Dictionary<string,object>;if(page!=null&&Convert.ToInt32(page["page"])==part){cid=Convert.ToInt64(page["cid"]);break;}}
     if(cid==0&&part==1&&(!(pages is object[])||((object[])pages).Length==0))cid=Convert.ToInt64(info["cid"]);
     if(cid<=0)throw new InvalidDataException("分P不存在");
     var play=await Api("x/player/playurl","bvid="+Uri.EscapeDataString(bv)+"&cid="+cid+"&qn=80&fnval=0&fnver=0&fourk=0&platform=html5");
     object durl;if(!play.TryGetValue("durl",out durl)||!(durl is object[])||((object[])durl).Length!=1)throw new InvalidDataException("未提供公开单段MP4");
     var data=(Dictionary<string,object>)((object[])durl)[0];Uri u;if(!MediaPolicy.PublicHttps(Convert.ToString(data["url"]),out u))throw new InvalidDataException("无有效公开媒体");
     return Tuple.Create(u,play.ContainsKey("quality")?Convert.ToInt32(play["quality"]):0);
   }
   static string Map(Session s,Uri u){
     Uri good;if(!MediaPolicy.PublicHttps(u.AbsoluteUri,out good))throw new InvalidDataException("清单含非公网 HTTPS 媒体");
     string key;if(!s.Reverse.TryGetValue(u.AbsoluteUri,out key)){if(s.Sources.Count>=16000)throw new InvalidDataException("媒体清单超限");key=s.Sources.Count.ToString("x");s.Reverse.Add(u.AbsoluteUri,key);s.Sources.Add(key,u);}
     return MediaPolicy.Origin+"/_windows-media/"+s.Id+"/"+key+MediaPolicy.Suffix(u);
   }
   async Task Receive(CoreWebView2Frame frame,CoreWebView2WebMessageReceivedEventArgs message){
     if(!MediaPolicy.StudyFrame(message.Source)||!MediaPolicy.StudyRoute(core.Source))return;
     var raw=message.WebMessageAsJson;if(raw.Length>8192)return;
     Dictionary<string,object> d;try{d=json.Deserialize<Dictionary<string,object>>(raw);}catch{return;}
     if(!d.ContainsKey("channel")||Convert.ToString(d["channel"])!="yqxyy-windows-media-v1"||!d.ContainsKey("action"))return;
     string action=Convert.ToString(d["action"]);
     if(action=="close"){if(active?.Frame==frame)Clear();return;}
     if(action!="load"&&action!="load_direct")return;
     object id;if(!d.TryGetValue("id",out id))return;
     Clear();int generation=epoch;var s=new Session{Route=MediaPolicy.RouteKey(core.Source),Frame=frame,Bili=action=="load"};
     try{
       Uri media;int quality=0;string kind;
       if(action=="load"){var source=await ResolveBili(Convert.ToString(d["bvid"]),Convert.ToInt32(d["part"]));media=source.Item1;quality=source.Item2;kind="mp4";}
       else{string url=Convert.ToString(d["url"]);if(handoff.IsOffer(url)){media=handoff.Claim(url);kind=media.AbsolutePath.EndsWith(".m3u8",StringComparison.OrdinalIgnoreCase)?"hls":"mp4";}else{if(!MediaPolicy.DirectUrl(url))throw new InvalidDataException("仅支持已配置的HTTPS M3U8/MP4");media=new Uri(url);kind=media.AbsolutePath.EndsWith(".m3u8",StringComparison.OrdinalIgnoreCase)?"hls":"mp4";}if(d.ContainsKey("englishDub")&&Convert.ToBoolean(d["englishDub"])&&kind!="hls")throw new InvalidDataException("无法确认英配音轨");}
       await CheckHost(media);if(generation!=epoch||MediaPolicy.RouteKey(core.Source)!=s.Route)return;
       s.Hls=kind=="hls";active=s;string mapped=Map(s,media);
       frame.PostWebMessageAsJson(json.Serialize(new{channel="yqxyy-windows-media-v1",id,url=mapped,kind,bili=s.Bili,quality}));
     }catch{if(generation==epoch){try{frame.PostWebMessageAsJson(json.Serialize(new{channel="yqxyy-windows-media-v1",id,error="原生媒体接口未返回可用的授权视频，请检查来源或平台访问限制。",code="HOST_MEDIA_REJECTED"}));}catch{}}}
   }
   // Fixed diagnostic codes only. Never expose media addresses, headers, tokens,
   // origin response bodies, or credentials to the course/UI.
   CoreWebView2WebResourceResponse Failure(int status,string code){
     return env.CreateWebResourceResponse(new MemoryStream(),status,"Media unavailable","Cache-Control: no-store\r\nX-YQX-Media-Error: "+code);
   }
   async Task Serve(CoreWebView2WebResourceRequestedEventArgs e){
     using(var def=e.GetDeferral()){
       HttpResponseMessage res=null;
       try{
         var s=active;var match=Regex.Match(e.Request.Uri,@"^https://yqxxyy\.netlify\.app/_windows-media/([a-f0-9]{32})/([a-z0-9]+)(?:\.[a-z0-9]+)?$");
         Uri media;if(s==null||s.Route!=MediaPolicy.RouteKey(core.Source)||!match.Success||s.Id!=match.Groups[1].Value||!s.Sources.TryGetValue(match.Groups[2].Value,out media)||(e.Request.Method!="GET"&&e.Request.Method!="HEAD")){e.Response=Failure(403,"SESSION_EXPIRED");return;}
         string range=e.Request.Headers.Contains("Range")?e.Request.Headers.GetHeader("Range"):null;
         res=await Fetch(media,range,s.Bili,e.Request.Method);
         if(active!=s){e.Response=Failure(403,"SESSION_EXPIRED");return;}
         int status=(int)res.StatusCode;
         if(!res.IsSuccessStatusCode){e.Response=Failure(status,"UPSTREAM_HTTP_"+status.ToString(System.Globalization.CultureInfo.InvariantCulture));return;}
         string mime=res.Content.Headers.ContentType?.MediaType??"application/octet-stream";
         bool manifest=media.AbsolutePath.EndsWith(".m3u8",StringComparison.OrdinalIgnoreCase)||mime.IndexOf("mpegurl",StringComparison.OrdinalIgnoreCase)>=0;
         if(manifest&&e.Request.Method=="GET"){
           byte[] original;
           using(var cts=new CancellationTokenSource(TimeSpan.FromSeconds(25)))
           using(var stream=await res.Content.ReadAsStreamAsync())original=await MediaPolicy.ReadBounded(stream,2*1024*1024,cts.Token);
           if(active!=s){e.Response=Failure(403,"SESSION_EXPIRED");return;}
           string mapped=MediaPolicy.RewriteManifest(Encoding.UTF8.GetString(original),res.RequestMessage.RequestUri,u=>Map(s,u));
           byte[] bytes=Encoding.UTF8.GetBytes(mapped);
           e.Response=env.CreateWebResourceResponse(new MemoryStream(bytes,false),200,"OK","Content-Type: application/vnd.apple.mpegurl\r\nContent-Length: "+bytes.Length+"\r\nCache-Control: no-store");return;
         }
         string headers="Content-Type: "+mime+"\r\nCache-Control: no-store";
         if(res.Content.Headers.ContentRange!=null)headers+="\r\nContent-Range: "+res.Content.Headers.ContentRange;
         if(res.Headers.AcceptRanges.Any())headers+="\r\nAccept-Ranges: "+string.Join(", ",res.Headers.AcceptRanges);
         if(e.Request.Method=="HEAD"){if(res.Content.Headers.ContentLength.HasValue)headers+="\r\nContent-Length: "+res.Content.Headers.ContentLength.Value;e.Response=env.CreateWebResourceResponse(new MemoryStream(),status,"OK",headers);return;}
         // HLS fragments must be complete by deferral completion. The old
         // forward-only network stream could be consumed late or truncated.
         const int MaxFragment=32*1024*1024;
         if(s.Hls||(res.Content.Headers.ContentLength.HasValue&&res.Content.Headers.ContentLength.Value<=MaxFragment)){
           if(res.Content.Headers.ContentLength>MaxFragment){e.Response=Failure(413,"MEDIA_SIZE_LIMIT");return;}
           byte[] bytes;
           using(var cts=new CancellationTokenSource(TimeSpan.FromSeconds(25)))
           using(var stream=await res.Content.ReadAsStreamAsync())bytes=await MediaPolicy.ReadBounded(stream,MaxFragment,cts.Token);
           if(active!=s){e.Response=Failure(403,"SESSION_EXPIRED");return;}
           if(res.Content.Headers.ContentLength.HasValue&&bytes.LongLength!=res.Content.Headers.ContentLength.Value){e.Response=Failure(502,"MEDIA_TRUNCATED");return;}
           headers+="\r\nContent-Length: "+bytes.Length;
           e.Response=env.CreateWebResourceResponse(new MemoryStream(bytes,false),status,status==206?"Partial Content":"OK",headers);return;
         }
         // Preserve the existing ordinary MP4 path for large responses.
         if(res.Content.Headers.ContentLength.HasValue)headers+="\r\nContent-Length: "+res.Content.Headers.ContentLength.Value;
         var network=await res.Content.ReadAsStreamAsync();var owned=new ResponseStream(network,res);res=null;
         e.Response=env.CreateWebResourceResponse(owned,status,status==206?"Partial Content":"OK",headers);
       }catch(OperationCanceledException){e.Response=Failure(504,"MEDIA_TIMEOUT");}
       catch(InvalidDataException ex){string code=ex.Message;bool known=code=="MANIFEST_ENCRYPTED"||code=="MANIFEST_INVALID"||code=="MEDIA_SIZE_LIMIT";e.Response=Failure(known&&code=="MEDIA_SIZE_LIMIT"?413:403,known?code:"MEDIA_POLICY_REJECTED");}
       catch(HttpRequestException){e.Response=Failure(502,"MEDIA_NETWORK_ERROR");}
       catch{e.Response=Failure(502,"MEDIA_TRANSPORT_ERROR");}
       finally{res?.Dispose();}
     }
   }
   public void Dispose(){Clear();http.Dispose();}
   sealed class ResponseStream:Stream {
     readonly Stream inner; readonly HttpResponseMessage response; long position;
     public ResponseStream(Stream inner,HttpResponseMessage response){this.inner=inner;this.response=response;}
     public HttpStatusCode Status=>response.StatusCode;
     public override bool CanRead=>inner.CanRead;public override bool CanSeek=>inner.CanSeek;public override bool CanWrite=>false;
     public override long Length=>response.Content.Headers.ContentLength??(inner.CanSeek?inner.Length:throw new NotSupportedException());public override long Position{get=>inner.CanSeek?inner.Position:position;set{if(inner.CanSeek)inner.Position=value;else if(value!=position)throw new NotSupportedException();}}
     public override int Read(byte[] b,int o,int n){int count=inner.Read(b,o,n);position+=count;return count;}
     public override long Seek(long o,SeekOrigin w)=>inner.Seek(o,w);public override void Flush(){}public override void SetLength(long v)=>throw new NotSupportedException();public override void Write(byte[] b,int o,int n)=>throw new NotSupportedException();
     protected override void Dispose(bool disposing){if(disposing){inner.Dispose();response.Dispose();}base.Dispose(disposing);}
   }
 }
}
