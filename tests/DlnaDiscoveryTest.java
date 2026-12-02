package com.yqxyy.english;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
public final class DlnaDiscoveryTest {
    static void check(boolean ok){if(!ok)throw new AssertionError();}
    static void reject(String raw,Inet4Address addr)throws Exception{
        try{DlnaDiscovery.endpoint(null,raw,addr);throw new AssertionError("Accepted "+raw);}catch(java.io.IOException expected){}
    }
    public static void main(String[] args)throws Exception{
        Inet4Address tv=DlnaDiscovery.ipv4("192.168.1.105"),phone=DlnaDiscovery.ipv4("192.168.1.8");
        check(DlnaDiscovery.sameSubnet(tv,phone,24));
        check(!DlnaDiscovery.sameSubnet(tv,DlnaDiscovery.ipv4("192.168.2.8"),24));
        check(DlnaDiscovery.sameSubnet(tv,DlnaDiscovery.ipv4("192.168.2.8"),16));
        check(DlnaDiscovery.ipv4("999.1.1.1")==null);
        check(DlnaDiscovery.ipv4("192.168.01.1")==null);
        check(!DlnaDiscovery.local(DlnaDiscovery.ipv4("8.8.8.8")));
        check(Arrays.asList(DlnaDiscovery.TARGETS).contains("ssdp:all"));
        check(new String(DlnaDiscovery.search("ssdp:all"),StandardCharsets.US_ASCII).endsWith("\r\n\r\n"));
        check("http://tv.local:8000/device.xml".equals(DlnaDiscovery.location("HTTP/1.1 200 OK\r\n location : http://tv.local:8000/device.xml\r\n\r\n")));
        check(DlnaDiscovery.location("NOTIFY * HTTP/1.1\r\nLOCATION: http://tv.local/\r\n\r\n")==null);
        check(DlnaDiscovery.location("HTTP/1.1 200 OK\r\nLOCATION: http://tv.local/a\r\nLOCATION: http://tv.local/b\r\n\r\n")==null);
        URI desc=DlnaDiscovery.endpoint(null,"http://tv.local:8000/device.xml",tv);
        check(desc.toString().equals("http://192.168.1.105:8000/device.xml"));
        check(DlnaDiscovery.endpoint(desc,"/upnp/control?x=a%20b",tv).toString().equals("http://192.168.1.105:8000/upnp/control?x=a%20b"));
        reject("http://192.168.1.106/control",tv);
        reject("http://example.com/control",tv);
        reject("http://127.0.0.1/control",tv);
        reject("http://user@192.168.1.105/control",tv);
        reject("https://192.168.1.105/control",tv);
        reject("http://192.168.1.105:0/control",tv);
        String hls=DlnaDiscovery.metadata("https://example.org/test.m3u8?a=1&b=2");
        check(hls.contains("application/vnd.apple.mpegurl")&&hls.contains("&amp;"));
        check(DlnaDiscovery.metadata("https://example.org/test.mp4").contains("video/mp4"));
        System.out.println("PASS: DLNA SSDP discovery, subnet validation, sender pinning and media metadata");
    }
}
