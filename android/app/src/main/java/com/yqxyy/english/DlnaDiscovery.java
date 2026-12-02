package com.yqxyy.english;

import java.net.*;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Pure Java protocol helpers. Never resolve or contact hostnames advertised by a renderer. */
final class DlnaDiscovery {
    static final String[] TARGETS={
        "urn:schemas-upnp-org:device:MediaRenderer:1",
        "urn:schemas-upnp-org:device:MediaRenderer:2",
        "urn:schemas-upnp-org:service:AVTransport:1",
        "urn:schemas-upnp-org:service:AVTransport:2",
        "upnp:rootdevice","ssdp:all"
    };
    private DlnaDiscovery(){}
    static byte[] search(String target){
        return ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: "+target+"\r\nUSER-AGENT: YQXYY/1.0 UPnP/1.1\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
    }
    static String location(String response){
        if(response==null||response.length()>8192)return null;
        String[] lines=response.split("\\r?\\n");
        if(lines.length==0||!lines[0].trim().matches("(?i)HTTP/1\\.[01]\\s+200(?:\\s+.*)?"))return null;
        String found=null;
        for(int i=1;i<lines.length;i++){
            String line=lines[i];if(line.trim().isEmpty())break;
            int colon=line.indexOf(':');if(colon<0)continue;
            if(!line.substring(0,colon).trim().equalsIgnoreCase("location"))continue;
            String value=line.substring(colon+1).trim();
            if(value.isEmpty()||value.length()>2048||(found!=null&&!found.equals(value)))return null;
            found=value;
        }
        return found;
    }
    static Inet4Address ipv4(String raw){
        if(raw==null||!raw.matches("(?:0|[1-9][0-9]{0,2})(?:\\.(?:0|[1-9][0-9]{0,2})){3}"))return null;
        try{
            String[] parts=raw.split("\\.");byte[] bytes=new byte[4];
            for(int i=0;i<4;i++){int n=Integer.parseInt(parts[i]);if(n>255)return null;bytes[i]=(byte)n;}
            return (Inet4Address)InetAddress.getByAddress(bytes);
        }catch(Exception e){return null;}
    }
    static boolean local(InetAddress a){
        return a instanceof Inet4Address&&a.isSiteLocalAddress()&&!a.isLoopbackAddress()&&!a.isAnyLocalAddress();
    }
    static boolean sameSubnet(InetAddress a,InetAddress b,int prefix){
        if(!(a instanceof Inet4Address)||!(b instanceof Inet4Address)||prefix<1||prefix>32)return false;
        byte[] x=a.getAddress(),y=b.getAddress();
        for(int i=0;i<4;i++){
            int n=Math.min(8,Math.max(0,prefix-i*8));
            int mask=n==0?0:(0xff<<(8-n))&0xff;
            if(((x[i]^y[i])&mask)!=0)return false;
        }
        return true;
    }
    static URI endpoint(URI base,String raw,Inet4Address sender)throws Exception{
        if(!local(sender)||raw==null||raw.length()>4096||raw.indexOf('\r')>=0||raw.indexOf('\n')>=0)
            throw new IOException("Invalid local endpoint");
        URI u=base==null?new URI(raw.trim()):base.resolve(raw.trim());
        String host=u.getHost();
        if(!"http".equalsIgnoreCase(u.getScheme())||host==null||u.getUserInfo()!=null||u.getFragment()!=null||u.getPort()>65535||u.getPort()==0)
            throw new IOException("Invalid renderer URL");
        String senderIp=sender.getHostAddress();
        if(!senderIp.equals(host)){
            // Some receivers advertise a local device name, not an IP. Pin
            // the HTTP connection to the SSDP sender rather than resolving DNS.
            String h=host.toLowerCase(Locale.ROOT);
            if(!h.matches("[a-z][a-z0-9-]{0,62}(?:\\.local)?"))
                throw new IOException("Renderer URL not tied to responder");
        }
        String path=u.getRawPath();if(path==null||path.isEmpty())path="/";
        if(!path.startsWith("/")||path.startsWith("//"))throw new IOException("Invalid path");
        return new URI("http://"+senderIp+(u.getPort()<0?"":":"+u.getPort())+path+(u.getRawQuery()==null?"":"?"+u.getRawQuery()));
    }
    private static String escape(String v){
        return v.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;").replace("'","&apos;");
    }
    static String metadata(String url){
        String path=URI.create(url).getPath().toLowerCase(Locale.ROOT);
        String mime=path.endsWith(".m3u8")?"application/vnd.apple.mpegurl":"video/mp4";
        return "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\">"+
            "<item id=\"0\" parentID=\"-1\" restricted=\"1\"><dc:title>一起学英语</dc:title><upnp:class>object.item.videoItem</upnp:class>"+
            "<res protocolInfo=\"http-get:*:"+mime+":*\">"+escape(url)+"</res></item></DIDL-Lite>";
    }
}
