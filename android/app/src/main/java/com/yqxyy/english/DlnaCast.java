package com.yqxyy.english;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.wifi.WifiManager;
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

// Local-network DLNA only. No account credentials, WebView cookies, HTTP
// redirects, arbitrary hostnames, or remote network control endpoints.
final class DlnaCast {
    private final Activity activity;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private Renderer active;
    private boolean busy;
    private static final int LIMIT = 256 * 1024;
    private static final String SERVICE = "urn:schemas-upnp-org:service:AVTransport:";
    private static final class Renderer {
        final String name, type;
        final URI control;
        final Inet4Address address;
        Renderer(String n, String t, URI c, Inet4Address a) {name=n;type=t;control=c;address=a;}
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
        if(!validMedia(url)){toast("当前视频不支持直投，请使用系统无线投屏。");return;}
        new AlertDialog.Builder(activity).setTitle("投屏到电视")
            .setMessage("请让手机与电视连接同一 Wi-Fi，并开启电视的 DLNA / 媒体投屏功能。电视将直接加载当前视频地址。")
            .setPositiveButton("搜索电视",(d,w)->search(url,seconds,onPlay))
            .setNeutralButton("系统投屏",(d,w)->systemCast())
            .setNegativeButton("取消",null).show();
    }
    private void systemCast(){try{activity.startActivity(new Intent(Settings.ACTION_CAST_SETTINGS));}
        catch(Exception e){toast("请在手机系统设置中打开无线投屏。");}}
    private void search(String url,int seconds,Runnable onPlay){
        busy=true;
        AlertDialog progress=new AlertDialog.Builder(activity).setTitle("正在搜索电视").setMessage("搜索同一局域网的 DLNA 设备…").setCancelable(false).create();progress.show();
        worker.execute(()->{
            List<Renderer> devices=discover();
            activity.runOnUiThread(()->{busy=false;progress.dismiss();if(activity.isFinishing())return;
                if(devices.isEmpty()){new AlertDialog.Builder(activity).setTitle("未发现电视").setMessage("确认电视已开启 DLNA，手机和电视在同一 Wi-Fi。部分电视只支持系统无线投屏。")
                    .setPositiveButton("重新搜索",(d,w)->search(url,seconds,onPlay)).setNeutralButton("系统投屏",(d,w)->systemCast()).setNegativeButton("关闭",null).show();return;}
                String[] labels=devices.stream().map(x->x.name).toArray(String[]::new);
                new AlertDialog.Builder(activity).setTitle("选择投屏设备").setItems(labels,(d,w)->start(devices.get(w),url,seconds,onPlay)).setNegativeButton("取消",null).show();
            });
        });
    }
    private void start(Renderer r,String url,int seconds,Runnable onPlay){
        busy=true;
        worker.execute(()->{
            boolean success=false,seeked=seconds<=0;
            try{
                action(r,"SetAVTransportURI","<CurrentURI>"+xml(url)+"</CurrentURI><CurrentURIMetaData></CurrentURIMetaData>");
                action(r,"Play","<Speed>1</Speed>");
                success=true;
                if(seconds>0)try{action(r,"Seek","<Unit>REL_TIME</Unit><Target>"+String.format(Locale.US,"%02d:%02d:%02d",seconds/3600,(seconds/60)%60,seconds%60)+"</Target>");seeked=true;}catch(Exception ignored){}
            }catch(Exception ignored){}
            final boolean ok=success,atPosition=seeked;
            activity.runOnUiThread(()->{busy=false;if(activity.isFinishing())return;
                if(!ok){toast("电视拒绝播放，可能不支持当前视频格式或网络地址。");return;}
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
    private static boolean local(InetAddress addr){
        return addr instanceof Inet4Address && addr.isSiteLocalAddress()&&!addr.isLoopbackAddress()&&!addr.isAnyLocalAddress();
    }
    private static URI endpoint(URI base,String raw,Inet4Address address)throws Exception{
        URI u=(base==null?new URI(raw):base.resolve(raw));
        if(!"http".equalsIgnoreCase(u.getScheme())||!address.getHostAddress().equals(u.getHost())||u.getUserInfo()!=null||u.getFragment()!=null||u.getPort()>65535||u.getPort()==0)throw new IOException("Not a local renderer endpoint");
        return u;
    }
    private List<Renderer> discover(){
        Map<String,Inet4Address> locations=new LinkedHashMap<>();
        WifiManager.MulticastLock lock=null;
        try{
            WifiManager wifi=(WifiManager)activity.getApplicationContext().getSystemService(Activity.WIFI_SERVICE);
            if(wifi!=null){lock=wifi.createMulticastLock("yqxxyy-dlna");lock.setReferenceCounted(false);lock.acquire();}
            try(DatagramSocket socket=new DatagramSocket()){
                socket.setSoTimeout(350);
                for(String target:new String[]{"urn:schemas-upnp-org:device:MediaRenderer:1",SERVICE+"1"}){
                    byte[] bytes=("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: "+target+"\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
                    socket.send(new DatagramPacket(bytes,bytes.length,InetAddress.getByName("239.255.255.250"),1900));
                }
                long until=android.os.SystemClock.elapsedRealtime()+3200;
                while(android.os.SystemClock.elapsedRealtime()<until&&locations.size()<16){
                    byte[] b=new byte[8192];DatagramPacket p=new DatagramPacket(b,b.length);
                    try{socket.receive(p);}catch(SocketTimeoutException ignored){continue;}
                    if(!local(p.getAddress()))continue;
                    String answer=new String(p.getData(),0,p.getLength(),StandardCharsets.US_ASCII);
                    for(String line:answer.split("\r?\n"))if(line.regionMatches(true,0,"LOCATION:",0,9)){
                        try{URI u=endpoint(null,line.substring(9).trim(),(Inet4Address)p.getAddress());locations.put(u.toString(),(Inet4Address)p.getAddress());}catch(Exception ignored){}
                    }
                }
            }
        }catch(Exception ignored){}finally{if(lock!=null&&lock.isHeld())lock.release();}
        List<Renderer> list=new ArrayList<>();Set<String> seen=new HashSet<>();
        for(Map.Entry<String,Inet4Address> entry:locations.entrySet()){
            try{
                URI u=endpoint(null,entry.getKey(),entry.getValue());
                byte[] body=http(u,entry.getValue(),"GET",null,null);
                XmlPullParser parser=Xml.newPullParser();parser.setFeature(XmlPullParser.FEATURE_PROCESS_DOCDECL,false);
                parser.setInput(new ByteArrayInputStream(body),null);
                String name="",type="",control="",base="";boolean service=false;
                for(int event=parser.getEventType();event!=XmlPullParser.END_DOCUMENT;event=parser.next()){
                    if(event==XmlPullParser.START_TAG){
                        String tag=parser.getName();
                        if("friendlyName".equals(tag)&&name.isEmpty())name=parser.nextText();
                        else if("URLBase".equals(tag))base=parser.nextText();
                        else if("service".equals(tag)){service=true;type="";control="";}
                        else if(service&&"serviceType".equals(tag))type=parser.nextText();
                        else if(service&&"controlURL".equals(tag))control=parser.nextText();
                    }else if(event==XmlPullParser.END_TAG&&"service".equals(parser.getName())){
                        service=false;
                        if(type.matches("urn:schemas-upnp-org:service:AVTransport:[1-9][0-9]*")&&!control.isEmpty()){
                            URI root=base.isEmpty()?u:endpoint(u,base,entry.getValue());
                            URI target=endpoint(root,control,entry.getValue());
                            if(seen.add(target.toString()))list.add(new Renderer(name.isEmpty()?"电视 "+entry.getValue().getHostAddress():name.substring(0,Math.min(name.length(),100)),type,target,entry.getValue()));
                            break;
                        }
                    }
                }
            }catch(Exception ignored){}
        }
        return list;
    }
    private static String xml(String s){return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");}
    private static void action(Renderer r,String name,String args)throws Exception{
        String body="<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:"+name+" xmlns:u=\""+r.type+"\"><InstanceID>0</InstanceID>"+args+"</u:"+name+"></s:Body></s:Envelope>";
        http(r.control,r.address,"POST","\""+r.type+"#"+name+"\"",body.getBytes(StandardCharsets.UTF_8));
    }
    // UPnP requires local HTTP even while WebView cleartext stays disabled.
    // Only SSDP sender's literal RFC1918 address is used; never resolve or
    // follow advertised remote URLs. Bounded reads and no cookies/credentials.
    private static byte[] http(URI u,Inet4Address address,String method,String soap,byte[] body)throws Exception{
        endpoint(null,u.toString(),address);
        if(!local(address))throw new IOException("Non-local device");
        int port=u.getPort()<0?80:u.getPort();
        String path=u.getRawPath();if(path==null||path.isEmpty())path="/";
        if(u.getRawQuery()!=null)path+="?"+u.getRawQuery();
        if(path.contains("\r")||path.contains("\n"))throw new IOException("Invalid path");
        try(Socket socket=new Socket()){
            socket.connect(new InetSocketAddress(address,port),1800);socket.setSoTimeout(2200);
            OutputStream out=socket.getOutputStream();
            String headers=method+" "+path+" HTTP/1.1\r\nHost: "+address.getHostAddress()+":"+port+"\r\nConnection: close\r\n";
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
    void close(){worker.shutdownNow();}
}
