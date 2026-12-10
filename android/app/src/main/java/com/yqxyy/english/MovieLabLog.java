package com.yqxyy.english;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** App-private, bounded diagnostic history. Callers supply redacted metadata only. */
final class MovieLabLog {
 private final File current,previous;
 private static final long LIMIT=1024*1024;
 MovieLabLog(File directory){current=new File(directory,"movie-lab-diagnostics.txt");previous=new File(directory,"movie-lab-diagnostics.previous.txt");}
 synchronized void add(String line){
  try{
   if(current.length()>=LIMIT){if(previous.exists())previous.delete();if(!current.renameTo(previous))return;}
   try(OutputStream out=new FileOutputStream(current,true)){
    String safe=line.replace('\n',' ').replace('\r',' ');
    String time=new SimpleDateFormat("yyyy-MM-dd HH:mm:ss.SSS",Locale.ROOT).format(new Date());
    out.write((time+" | "+safe+"\n").getBytes(StandardCharsets.UTF_8));
   }
  }catch(IOException ignored){}
 }
 synchronized void export(OutputStream out)throws IOException{
  for(File f:new File[]{previous,current})if(f.isFile())try(InputStream in=new FileInputStream(f)){
   byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1)out.write(b,0,n);
  }
 }
 synchronized String tail(){
  try(ByteArrayOutputStream out=new ByteArrayOutputStream()){export(out);String all=out.toString("UTF-8");return all.substring(Math.max(0,all.length()-24000));}
  catch(IOException e){return "读取日志失败";}
 }
 synchronized void clear(){previous.delete();current.delete();}
}
