package com.yqxyy.tv;

import android.content.Context;
import android.util.AtomicFile;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Comparator;
import org.json.JSONTokener;

/** Public directory data and bounded cover cache, never account credentials or video. */
final class TvDiskCache {
  static final long REFRESH_MS=30L*60*1000;
  static final long POSTER_LIMIT=150L*1024*1024;
  private static final long EPISODE_LIMIT=40L*1024*1024;
  private static final int JSON_LIMIT=32*1024*1024;
  private TvDiskCache(){}
  private static File dir(Context c,String kind){File f=new File(c.getFilesDir(),"tv-cache-v1/"+kind);f.mkdirs();return f;}
  static String hash(String value)throws Exception{
    byte[] h=MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
    StringBuilder b=new StringBuilder();for(byte v:h)b.append(String.format(java.util.Locale.ROOT,"%02x",v&255));return b.toString();
  }
  private static File file(Context c,String kind,String key,String suffix)throws Exception{return new File(dir(c,kind),hash(key)+suffix);}
  static boolean fresh(long time,long now){return time>0&&now>=time&&now-time<REFRESH_MS;}
  static synchronized boolean fresh(Context c,String kind,String key){
    try{return fresh(file(c,kind,key,".json").lastModified(),System.currentTimeMillis());}catch(Exception e){return false;}
  }
  static synchronized Object read(Context c,String kind,String key){
    try{
      AtomicFile f=new AtomicFile(file(c,kind,key,".json"));
      byte[] bytes=f.readFully();if(bytes.length>JSON_LIMIT)return null;
      return new JSONTokener(new String(bytes,StandardCharsets.UTF_8)).nextValue();
    }catch(Exception e){return null;}
  }
  static synchronized void write(Context c,String kind,String key,Object value){
    FileOutputStream out=null;AtomicFile f=null;
    try{
      byte[] data=value.toString().getBytes(StandardCharsets.UTF_8);if(data.length>JSON_LIMIT)return;
      f=new AtomicFile(file(c,kind,key,".json"));out=f.startWrite();out.write(data);f.finishWrite(out);out=null;
      if("episodes".equals(kind))trim(dir(c,kind),EPISODE_LIMIT);
    }catch(Exception e){if(out!=null&&f!=null)f.failWrite(out);}
  }
  static synchronized Bitmap poster(Context c,String key){
    try{
      File f=file(c,"posters",key,".jpg");if(!f.isFile())return null;
      Bitmap b=BitmapFactory.decodeFile(f.getAbsolutePath());
      if(b!=null)f.setLastModified(System.currentTimeMillis());else f.delete();
      return b;
    }catch(Exception|OutOfMemoryError e){return null;}
  }
  static synchronized void poster(Context c,String key,Bitmap b){
    AtomicFile f=null;FileOutputStream out=null;
    try{
      f=new AtomicFile(file(c,"posters",key,".jpg"));out=f.startWrite();
      if(!b.compress(Bitmap.CompressFormat.JPEG,82,out))throw new IOException("JPEG encode failed");
      f.finishWrite(out);out=null;trim(dir(c,"posters"),POSTER_LIMIT);
    }catch(Exception|OutOfMemoryError e){if(f!=null&&out!=null)f.failWrite(out);}
  }
  private static void trim(File folder,long limit){
    File[] all=folder.listFiles();if(all==null)return;
    long total=0;for(File f:all)if(f.isFile())total+=f.length();
    Arrays.sort(all,Comparator.comparingLong(File::lastModified));
    for(File f:all){if(total<=limit)break;long n=f.length();if(f.isFile()&&f.delete())total-=n;}
  }
  static synchronized void clear(Context c){
    for(String kind:new String[]{"catalog","r2","episodes","posters"}){
      File[] all=dir(c,kind).listFiles();if(all!=null)for(File f:all)if(f.isFile())f.delete();
    }
  }
}
