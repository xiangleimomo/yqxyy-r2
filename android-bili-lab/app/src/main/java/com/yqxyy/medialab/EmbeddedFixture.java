package com.yqxyy.medialab;

/** Controlled, same-origin iframe; the open test stream is explicitly declared
 * by its cooperating player. Never inspect a foreign frame or copy credentials. */
public final class EmbeddedFixture {
    private EmbeddedFixture(){}
    public static final String HLS="https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";
    public static final String MP4="https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4";
    public static String html(String media){
        if(!HLS.equals(media) && !MP4.equals(media)) throw new IllegalArgumentException("Unknown public sample");
        String child="<html><meta name='viewport' content='width=device-width,initial-scale=1'><body style='margin:0;background:#111;color:white;font:16px sans-serif'><button id='play' style='padding:12px'>播放公开测试片</button><div id='state'>Big Buck Bunny</div><video id='v' controls playsinline style='width:100%;max-height:220px'></video><script>const v=document.getElementById('v'),b=document.getElementById('play'),s=document.getElementById('state');b.onclick=()=>{v.src='"+media+"';v.play().catch(()=>{s.textContent='浏览器未能启动，请尝试视频控件或 MP4 测试';});};v.onerror=()=>{s.textContent='浏览器不支持此媒体或网络失败，请测试 MP4';};</script></body></html>";
        // srcdoc inherits only the synthetic test origin. Escape the attribute.
        return "<!doctype html><html><meta name='viewport' content='width=device-width,initial-scale=1'><body style='margin:0;font:14px sans-serif'><p>独立嵌入播放器 · 公开测试片</p><iframe id='fixture' allow='autoplay; fullscreen' style='border:0;width:100%;height:320px' srcdoc=\""+child.replace("&","&amp;").replace("\"","&quot;").replace("<","&lt;").replace(">","&gt;")+"\"></iframe></body></html>";
    }
}
