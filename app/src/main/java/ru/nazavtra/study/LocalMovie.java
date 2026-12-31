package ru.nazavtra.study;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.util.*;
import java.util.regex.*;

/** Same-origin, packaged, silent films. Serve only the bytes the media decoder asks for. */
final class LocalMovie {
 static long[] range(String header,long n) {
  if(n<=0)return null;if(header==null)return new long[]{0,n-1};
  Matcher m=Pattern.compile("bytes=([0-9]{0,16})-([0-9]{0,16})").matcher(header.trim());
  if(!m.matches()||m.group(1).isEmpty()&&m.group(2).isEmpty())return null;
  try {
   if(m.group(1).isEmpty()){long length=Long.parseLong(m.group(2));return length<=0?null:new long[]{Math.max(0,n-length),n-1};}
   long start=Long.parseLong(m.group(1));long end=m.group(2).isEmpty()?n-1:Math.min(n-1,Long.parseLong(m.group(2)));
   return start>=n||start>end?null:new long[]{start,end};
  }catch(NumberFormatException e){return null;}
 }
 static WebResourceResponse open(AssetManager assets,String file,String query)throws IOException{
  final AssetFileDescriptor fd=assets.openFd(file);
  try{
   long n=fd.getLength();long[] r=range(query,n);Map<String,String> h=new HashMap<>();h.put("Accept-Ranges","bytes");
   if(r==null){fd.close();h.put("Content-Range","bytes */"+n);return new WebResourceResponse("video/mp4",null,416,"Range Not Satisfiable",h,new ByteArrayInputStream(new byte[0]));}
   final InputStream in=fd.createInputStream();long remaining=r[0];while(remaining>0){long j=in.skip(remaining);if(j<=0)throw new EOFException();remaining-=j;}
   final long count=r[1]-r[0]+1;h.put("Content-Length",String.valueOf(count));
   if(query!=null)h.put("Content-Range","bytes "+r[0]+"-"+r[1]+"/"+n);
   InputStream limited=new FilterInputStream(in){long left=count;
    public int read()throws IOException{if(left<=0)return -1;int v=super.read();if(v>=0)left--;return v;}
    public int read(byte[] b,int off,int len)throws IOException{if(len==0)return 0;if(left<=0)return -1;int k=super.read(b,off,(int)Math.min(left,len));if(k>0)left-=k;return k;}
    public long skip(long n)throws IOException{long k=super.skip(Math.min(left,n));left-=k;return k;}
    public int available()throws IOException{return (int)Math.min(left,super.available());}
   };
   return new WebResourceResponse("video/mp4",null,query==null?200:206,query==null?"OK":"Partial Content",h,limited);
  }catch(IOException|RuntimeException e){fd.close();throw e;}
 }
}
