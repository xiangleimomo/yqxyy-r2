package com.yqxyy.english;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.wifi.WifiManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.LinkProperties;
import android.net.LinkAddress;
import android.widget.EditText;
import android.text.InputType;
import android.util.Log;
import android.provider.Settings;
import android.widget.Toast;
import android.util.Xml;
import org.xmlpull.v1.XmlPullParser;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Callable;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

// Local-network DLNA only. No account credentials, WebView cookies, HTTP
// redirects, arbitrary hostnames, or remote network control endpoints.
final class DlnaCast {
    private final Activity activity;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Renderer active;
    private boolean busy;
    private volatile DatagramSocket searchingSocket;
    private volatile boolean closed;
    private static final String TAG="YQXYY-DLNA";
    private static final int LIMIT = 256 * 1024;
    private static final String SERVICE = "urn:schemas-upnp-org:service:AVTransport:";
    private static final class Renderer {
        final String name, type;
        final URI control;
        final Inet4Address address;
        final Network network;
        Renderer(String n, String t, URI c, Inet4Address a, Network network) {name=n;type=t;control=c;address=a;this.network=network;}
    }
    DlnaCast(Activity activity) {this.activity=activity;}
    static boolean validMedia(String raw) {
        try {
            URI u=new URI(raw);
            String path=u.getPath();
            return raw.length()<=4096 && "https".equalsIgnoreCase(u.getScheme()) &&
                u.getHost()!=null && u.getUserInfo()==null && u.getFragment()==null &&
                path!=null && path.toLowerCase(Locale.ROOT).matches(".*\\.(m3u8|mp4)$");
        }catch(Exception e){return false;}
    }
    private void toast(String text){Toast.makeText(activity,text,Toast.LENGTH_LONG).show();}
    void open(String url, int seconds, Runnable onPlay) {
        if(busy||activity.isFinishing())return;
        if(active!=null){controls();return;}
        if(!validMedia(url)){
            new AlertDialog.Builder(activity).setTitle("投屏到电视")
                .setMessage("当前播放格式不支持电视直接加载（例如音视频分离的 DASH、需要专用请求头的地址）。可尝试手机系统无线投屏，保留手机上的原播放画面。")
                .setPositiveButton("系统投屏",(dialog,which)->systemCast())
                .setNegativeButton("取消",null).show();return;
        }
        new AlertDialog.Builder(activity).setTitle("投屏到电视")
            .setMessage("请让手机与电视连接同一 Wi-Fi，并开启电视的媒体投屏功能。电视将直接加载当前视频地址。")
            .setPositiveButton("搜索电视",(d,w)->search(url,seconds,onPlay))
            .setNeutralButton("系统投屏",(d,w)->systemCast())
            .setNegativeButton("取消",null).show();
    }
    private void systemCast(){try{activity.startActivity(new Intent(Settings.ACTION_CAST_SETTINGS));}
        catch(Exception e){toast("请在手机系统设置中打开无线投屏。");}}
    private void search(String url,int seconds,Runnable onPlay){search(url,seconds,onPlay,null);}
    private void manualSearch(String url,int seconds,Runnable onPlay){
        EditText ip=new EditText(activity);
        ip.setSingleLine(true);ip.setInputType(InputType.TYPE_CLASS_PHONE);
        ip.setHint("例如 192.168.1.105");
        new AlertDialog.Builder(activity).setTitle("按电视 IP 搜索")
            .setMessage("在电视网络设置中查看 IPv4 地址。仅向该局域网地址发送标准 DLNA 搜索，不扫描端口。")
            .setView(ip).setPositiveButton("搜索",(d,w)->{
                Inet4Address target=DlnaDiscovery.ipv4(ip.getText().toString().trim());
                if(target==null||!DlnaDiscovery.local(target)){toast("请输入电视的局域网 IPv4 地址");return;}
                search(url,seconds,onPlay,target);
            }).setNegativeButton("取消",null).show();
    }
    private void search(String url,int seconds,Runnable onPlay,Inet4Address target){
        if(busy||closed||activity.isFinishing())return;
        busy=true;
        AlertDialog progress=new AlertDialog.Builder(activity).setTitle("正在搜索电视")
            .setMessage("通过 Wi-Fi 多轮搜索 DLNA 设备，并验证电视播放服务…")
            .setCancelable(false).setNegativeButton("取消",(d,w)->{
                DatagramSocket sock=searchingSocket;if(sock!=null)sock.close();
            }).create();
        progress.show();
        worker.execute(()->{
            DiscoveryResult result=discover(target);
            activity.runOnUiThread(()->{
                busy=false;
                boolean cancelled=!progress.isShowing();
                progress.dismiss();
                if(cancelled||closed||activity.isFinishing()||activity.isDestroyed())return;
                if(result.devices.isEmpty()){
                    new AlertDialog.Builder(activity).setTitle("未发现可投屏电视")
                        .setMessage(result.summary()+"\n确认电视开启 DLNA/媒体投屏。也可以按电视 IP 搜索或使用系统无线投屏。")
                        .setPositiveButton("重新搜索",(d,w)->search(url,seconds,onPlay))
                        .setNeutralButton("按 IP 搜索",(d,w)->manualSearch(url,seconds,onPlay))
                        .setNegativeButton("系统投屏",(d,w)->systemCast()).show();return;
                }
                String[] labels=new String[result.devices.size()];
                for(int i=0;i<labels.length;i++){Renderer r=result.devices.get(i);labels[i]=r.name+" · "+r.address.getHostAddress();}
                new AlertDialog.Builder(activity).setTitle("选择投屏设备")
                    .setItems(labels,(d,w)->start(result.devices.get(w),url,seconds,onPlay))
                    .setNeutralButton("按 IP 搜索",(d,w)->manualSearch(url,seconds,onPlay))
                    .setNegativeButton("取消",null).show();
            });
        });
    }
    private void start(Renderer r,String url,int seconds,Runnable onPlay){
        busy=true;
        worker.execute(()->{
            boolean success=false,seeked=seconds<=0;
            try{
                String args="<CurrentURI>"+xml(url)+"</CurrentURI>";
                try{
                    action(r,"SetAVTransportURI",args+"<CurrentURIMetaData>"+xml(DlnaDiscovery.metadata(url))+"</CurrentURIMetaData>");
                }catch(IOException rejected){
                    // Some older renderers accept only an empty metadata field.
                    action(r,"SetAVTransportURI",args+"<CurrentURIMetaData></CurrentURIMetaData>");
                }
                action(r,"Play","<Speed>1</Speed>");
                success=true;
                if(seconds>0)try{action(r,"Seek","<Unit>REL_TIME</Unit><Target>"+String.format(Locale.US,"%02d:%02d:%02d",seconds/3600,(seconds/60)%60,seconds%60)+"</Target>");seeked=true;}catch(Exception ignored){}
            }catch(Exception ignored){}
            final boolean ok=success,atPosition=seeked;
            activity.runOnUiThread(()->{busy=false;if(activity.isFinishing())return;
                if(!ok){
                    new AlertDialog.Builder(activity).setTitle("电视直投失败")
                        .setMessage("电视可能不支持该视频格式，或无法直接访问当前媒体地址。可尝试系统无线投屏。")
                        .setPositiveButton("系统投屏",(dialog,which)->systemCast())
                        .setNegativeButton("取消",null).show();return;
                }
                active=r;onPlay.run();if(!atPosition)toast("电视不支持跳转到当前时间，已尝试从头播放。");controls();
            });
        });
    }
    private void controls(){
        Renderer r=active;if(r==null||busy)return;
        new AlertDialog.Builder(activity).setTitle("电视投屏 · "+r.name)
            .setItems(new String[]{"继续播放","暂停电视","停止投屏"},(d,w)->{
                String cmd=w==0?"Play":w==1?"Pause":"Stop";
                busy=true;worker.execute(()->{boolean ok=false;try{action(r,cmd,w==0?"<Speed>1</Speed>":"");ok=true;}catch(Exception ignored){}
                    final boolean result=ok;activity.runOnUiThread(()->{busy=false;if(result&&w==2)active=null;toast(result?(w==2?"投屏已停止":"电视已接收指令"):"控制失败，请检查电视连接");});});
            }).setNegativeButton("关闭",null).show();
    }
    private static final class WifiRoute {
        final Network network;final Inet4Address ip;final int prefix;final NetworkInterface iface;
        WifiRoute(Network n,Inet4Address a,int p,NetworkInterface i){network=n;ip=a;prefix=p;iface=i;}
        boolean contains(InetAddress a){return DlnaDiscovery.local(a)&&DlnaDiscovery.sameSubnet(ip,a,prefix)&&!ip.equals(a);}
    }
    private WifiRoute wifiRoute()throws Exception{
        ConnectivityManager cm=(ConnectivityManager)activity.getSystemService(Activity.CONNECTIVITY_SERVICE);
        if(cm==null)return null;
        for(Network network:cm.getAllNetworks()){
            NetworkCapabilities caps=cm.getNetworkCapabilities(network);
            if(caps==null||!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)||caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN))continue;
            LinkProperties lp=cm.getLinkProperties(network);
            if(lp==null)continue;
            NetworkInterface iface=lp.getInterfaceName()==null?null:NetworkInterface.getByName(lp.getInterfaceName());
            if(iface==null)continue;
            for(LinkAddress link:lp.getLinkAddresses()){
                if(DlnaDiscovery.local(link.getAddress())&&link.getPrefixLength()>0&&link.getPrefixLength()<=32)
                    return new WifiRoute(network,(Inet4Address)link.getAddress(),link.getPrefixLength(),iface);
            }
        }
        return null;
    }
    private static final class DiscoveryResult {
        final List<Renderer> devices=new ArrayList<>();
        int replies,descriptions,invalid,failed;
        String network="未找到可用的 Wi-Fi IPv4 网络";
        String issue="";
        String summary(){
            return network+"\n收到 SSDP 响应："+replies+"；设备描述："+descriptions+
                "；可播放设备："+devices.size()+"；过滤："+invalid+"；读取失败："+failed+
                (issue.isEmpty()?"":"\n"+issue);
        }
    }
    private static final class Candidate {
        final URI uri;final Inet4Address address;
        Candidate(URI uri,Inet4Address address){this.uri=uri;this.address=address;}
    }
    private DiscoveryResult discover(Inet4Address manual){
        DiscoveryResult result=new DiscoveryResult();
        Map<String,Candidate> locations=new LinkedHashMap<>();
        WifiManager.MulticastLock lock=null;
        WifiRoute route;
        try{route=wifiRoute();}catch(Exception e){result.issue="Wi-Fi 网络读取失败："+e.getClass().getSimpleName();return result;}
        if(route==null)return result;
        result.network="已连接 Wi-Fi";
        if(manual!=null&&!route.contains(manual)){result.issue="电视 IP 不在手机当前 Wi-Fi 网段内";return result;}
        try{
            WifiManager wifi=(WifiManager)activity.getApplicationContext().getSystemService(Activity.WIFI_SERVICE);
            if(wifi!=null){
                try{lock=wifi.createMulticastLock("yqxxyy-dlna");lock.setReferenceCounted(false);lock.acquire();}
                catch(Exception e){result.issue="组播锁不可用："+e.getClass().getSimpleName();}
            }
            try(MulticastSocket socket=new MulticastSocket(null)){
                searchingSocket=socket;
                route.network.bindSocket(socket);
                socket.bind(new InetSocketAddress(route.ip,0));
                socket.setNetworkInterface(route.iface);
                socket.setTimeToLive(2);
                socket.setSoTimeout(250);
                InetAddress dest=manual==null?InetAddress.getByName("239.255.255.250"):manual;
                long start=android.os.SystemClock.elapsedRealtime();
                int round=0;
                while(!closed&&!socket.isClosed()&&android.os.SystemClock.elapsedRealtime()-start<8500){
                    long elapsed=android.os.SystemClock.elapsedRealtime()-start;
                    if(round<3&&elapsed>=round*2200L){
                        for(String target:DlnaDiscovery.TARGETS){
                            byte[] bytes=DlnaDiscovery.search(target);
                            socket.send(new DatagramPacket(bytes,bytes.length,dest,1900));
                        }
                        round++;
                    }
                    byte[] b=new byte[8192];DatagramPacket packet=new DatagramPacket(b,b.length);
                    try{socket.receive(packet);}catch(SocketTimeoutException ignored){continue;}
                    result.replies++;
                    if(!route.contains(packet.getAddress())||(manual!=null&&!manual.equals(packet.getAddress()))){
                        result.invalid++;continue;
                    }
                    String answer=new String(packet.getData(),0,packet.getLength(),StandardCharsets.US_ASCII);
                    String raw=DlnaDiscovery.location(answer);
                    if(raw==null){result.invalid++;continue;}
                    try{
                        Inet4Address sender=(Inet4Address)packet.getAddress();
                        URI uri=DlnaDiscovery.endpoint(null,raw,sender);
                        if(locations.size()<48){
                            String key=uri.toString();
                            // Bound descriptions per responder to prevent a noisy device crowding out all TVs.
                            int perHost=0;for(Candidate c:locations.values())if(c.address.equals(sender))perHost++;
                            if(perHost<6||locations.containsKey(key))locations.put(key,new Candidate(uri,sender));
                        }
                    }catch(Exception e){result.invalid++;}
                }
            }
        }catch(Exception e){
            if(!closed)result.issue="设备搜索："+e.getClass().getSimpleName();
            Log.d(TAG,"SSDP discovery ended: "+e.getClass().getSimpleName());
        }finally{
            searchingSocket=null;
            if(lock!=null&&lock.isHeld())lock.release();
        }
        result.descriptions=locations.size();
        if(closed||locations.isEmpty())return result;
        ExecutorService probes=Executors.newFixedThreadPool(4);
        try{
            List<Callable<Renderer>> tasks=new ArrayList<>();
            for(Candidate candidate:locations.values())tasks.add(()->readRenderer(candidate,route.network));
            List<Future<Renderer>> futures=probes.invokeAll(tasks,12,TimeUnit.SECONDS);
            Set<String> seen=new HashSet<>();
            for(Future<Renderer> f:futures){
                try{
                    Renderer r=f.get();
                    if(r!=null&&seen.add(r.control.toString()))result.devices.add(r);
                }catch(Exception e){result.failed++;}
            }
        }catch(InterruptedException e){Thread.currentThread().interrupt();}
        finally{probes.shutdownNow();}
        Log.i(TAG,"Discovery replies="+result.replies+" descriptions="+result.descriptions+" renderers="+result.devices.size()+" rejected="+result.invalid+" failed="+result.failed);
        return result;
    }
    private Renderer readRenderer(Candidate candidate,Network network)throws Exception{
        URI u=candidate.uri;Inet4Address address=candidate.address;
        byte[] body=http(u,address,network,"GET",null,null);
        XmlPullParser parser=Xml.newPullParser();
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);
        parser.setInput(new ByteArrayInputStream(body),null);
        String name="",type="",control="",base="";boolean service=false;
        for(int event=parser.getEventType();event!=XmlPullParser.END_DOCUMENT;event=parser.next()){
            if(event==XmlPullParser.START_TAG){
                String tag=parser.getName();
                if("friendlyName".equals(tag)&&name.isEmpty())name=parser.nextText();
                else if("URLBase".equals(tag))base=parser.nextText();
                else if("service".equals(tag)){service=true;type="";control="";}
                else if(service&&"serviceType".equals(tag))type=parser.nextText().trim();
                else if(service&&"controlURL".equals(tag))control=parser.nextText().trim();
            }else if(event==XmlPullParser.END_TAG&&"service".equals(parser.getName())){
                service=false;
                if(type.matches("urn:schemas-upnp-org:service:AVTransport:[1-9][0-9]*")&&!control.isEmpty()){
                    URI root=u;
                    if(!base.trim().isEmpty())try{root=DlnaDiscovery.endpoint(u,base.trim(),address);}catch(Exception ignored){}
                    URI target=DlnaDiscovery.endpoint(root,control,address);
                    String label=name.trim().isEmpty()?"电视":name.trim().substring(0,Math.min(name.trim().length(),100));
                    return new Renderer(label,type,target,address,network);
                }
            }
        }
        return null;
    }
    private static String xml(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");}
    private static void action(Renderer r,String name,String args)throws Exception{
        String body="<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:"+name+" xmlns:u=\""+r.type+"\"><InstanceID>0</InstanceID>"+args+"</u:"+name+"></s:Body></s:Envelope>";
        http(r.control,r.address,r.network,"POST","\""+r.type+"#"+name+"\"",body.getBytes(StandardCharsets.UTF_8));
    }
    // UPnP requires local HTTP even while WebView cleartext stays disabled.
    // Only SSDP sender's literal RFC1918 address is used; never resolve or
    // follow advertised remote URLs. Bounded reads and no cookies/credentials.
    private static byte[] http(URI u,Inet4Address address,Network network,String method,String soap,byte[] body)throws Exception{
        u=DlnaDiscovery.endpoint(null,u.toString(),address);
        if(!DlnaDiscovery.local(address))throw new IOException("Non-local device");
        int port=u.getPort()<0?80:u.getPort();
        String path=u.getRawPath();if(path==null||path.isEmpty())path="/";
        if(u.getRawQuery()!=null)path+="?"+u.getRawQuery();
        if(path.contains("\r")||path.contains("\n"))throw new IOException("Invalid path");
        try(Socket socket=network.getSocketFactory().createSocket()){
            socket.connect(new InetSocketAddress(address,port),1800);socket.setSoTimeout(2200);
            OutputStream out=socket.getOutputStream();
            String headers=method+" "+path+" HTTP/1.1\r\nHost: "+address.getHostAddress()+":"+port+"\r\nUser-Agent: YQXYY/1.0 UPnP/1.1 DLNADOC/1.50\r\nConnection: close\r\n";
            if(body!=null)headers+="Content-Type: text/xml; charset=utf-8\r\nSOAPAction: "+soap+"\r\nContent-Length: "+body.length+"\r\n";
            out.write((headers+"\r\n").getBytes(StandardCharsets.US_ASCII));if(body!=null)out.write(body);out.flush();
            BufferedInputStream in=new BufferedInputStream(socket.getInputStream());
            String status=line(in);if(!status.matches("HTTP/1\\.[01] 2[0-9]{2}( .*)?"))throw new IOException("Renderer rejected request");
            Map<String,String> fields=new HashMap<>();
            for(int i=0;i<80;i++){String l=line(in);if(l.isEmpty())break;int sep=l.indexOf(':');if(sep>0)fields.put(l.substring(0,sep).toLowerCase(Locale.ROOT),l.substring(sep+1).trim());}
            ByteArrayOutputStream result=new ByteArrayOutputStream();
            if("chunked".equalsIgnoreCase(fields.get("transfer-encoding"))){
                while(true){int n=Integer.parseInt(line(in).split(";",2)[0].trim(),16);if(n==0)break;copy(in,result,n);if(!line(in).isEmpty())throw new IOException("Bad chunk");}
            }else if(fields.containsKey("content-length"))copy(in,result,Integer.parseInt(fields.get("content-length")));
            else if(body==null){byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(result.size()+n>LIMIT)throw new IOException("Response too large");result.write(b,0,n);}}
            return result.toByteArray();
        }
    }
    private static String line(InputStream in)throws IOException{
        ByteArrayOutputStream b=new ByteArrayOutputStream();for(int i=0;i<8192;i++){int c=in.read();if(c<0)throw new EOFException();if(c=='\n')return new String(b.toByteArray(),StandardCharsets.US_ASCII).replace("\r","");b.write(c);}throw new IOException("Header too large");
    }
    private static void copy(InputStream in,ByteArrayOutputStream out,int count)throws IOException{
        if(count<0||count>LIMIT-out.size())throw new IOException("Response too large");byte[] b=new byte[4096];while(count>0){int n=in.read(b,0,Math.min(count,b.length));if(n<0)throw new EOFException();out.write(b,0,n);count-=n;}
    }
    void close(){closed=true;DatagramSocket sock=searchingSocket;if(sock!=null)sock.close();worker.shutdownNow();}
}
