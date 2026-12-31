package ru.nazavtra.study;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.io.*;
import java.util.*;
import java.net.*;
import javax.net.ssl.HttpsURLConnection;
import java.security.*;
import org.json.*;
/** Client-side catalogue and two owner-selected official PDFs. Never expose a filesystem path or URL to the web bridge. */
final class Books {
 private static final String PREFIX="window.NaZavtraTextbooks=";
 static final String[] IDS={"social-9-medvedev","history-russia-9-medinsky"};
 static final long[] SIZES={41415729L,22955243L};
 static final String[] HASHES={"164886f7bb7a85751f50b497e9b5d43d264565c2f9160c1b5862065aae85d9b2","f970cfc3e209822ed4d7a0619fc15bb1dac9f463c403ce24fa304832c07d617e"};
 static int idx(String id){return Arrays.asList(IDS).indexOf(id);}
 static File dir(Context c){return new File(c.getNoBackupFilesDir(),"school-books-v1");}
 static File file(Context c,int i){return new File(dir(c),IDS[i]+".pdf");}
 static boolean cached(Context c,int i){return i>=0&&i<IDS.length&&file(c,i).isFile()&&file(c,i).length()==SIZES[i];}
 static String cachedJson(Context c){JSONArray a=new JSONArray();for(int i=0;i<IDS.length;i++)if(cached(c,i))a.put(IDS[i]);return a.toString();}
 static JSONObject catalog(Context c)throws Exception {
  try(InputStream in=c.getAssets().open("textbooks-catalog.js");ByteArrayOutputStream o=new ByteArrayOutputStream()){
   byte[] b=new byte[4096];int n;while((n=in.read(b))!=-1){if(o.size()+n>100000)throw new IOException();o.write(b,0,n);}String raw=o.toString("UTF-8").trim();
   if(!raw.startsWith(PREFIX)||!raw.endsWith(";"))throw new IOException();
   return new JSONObject(raw.substring(PREFIX.length(),raw.length()-1));
  }
 }
 static Uri link(Context c,String id,String kind){
  String key="solution".equals(kind)?"solutionUrl":"official".equals(kind)?"officialUrl":"alternative".equals(kind)?"alternativeUrl":null;
  if(key==null||id==null||id.length()>95)return null;
  try {JSONArray a=catalog(c).getJSONArray("books");for(int i=0;i<a.length();i++){JSONObject b=a.getJSONObject(i);if(!id.equals(b.getString("id")))continue;
    Uri u=Uri.parse(b.optString(key,""));if(!"https".equals(u.getScheme())||u.getUserInfo()!=null||u.getPort()!=-1||u.getHost()==null)return null;return u;
  }}catch(Exception ignored){}return null;
 }
 static void acquire(Context ctx,int i,String code)throws Exception{
  if(cached(ctx,i))return;if(i<0||i>=IDS.length)throw new IOException("Unknown book");
  if(!dir(ctx).mkdirs()&&!dir(ctx).isDirectory())throw new IOException("No storage");String[] a=LocalAi.parse(code);if(a==null)throw new IOException("No pair");
  HttpsURLConnection c=(HttpsURLConnection)new URL(a[1]+"/api/textbooks/"+IDS[i]+"/pdf").openConnection(Proxy.NO_PROXY);
  File tmp=null;
  try{
   c.setSSLSocketFactory(LocalAi.factory(LocalAi.hex(a[2])));c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setConnectTimeout(5000);c.setReadTimeout(30000);c.setRequestProperty("Authorization","Bearer "+a[3]);c.setRequestProperty("Accept","application/pdf");c.setRequestProperty("Accept-Encoding","identity");
   if(c.getResponseCode()!=200||!"application/pdf".equalsIgnoreCase(c.getContentType())||c.getContentLengthLong()!=SIZES[i])throw new IOException("Unexpected file");
   if(dir(ctx).getUsableSpace()<SIZES[i]+2*1024*1024L)throw new IOException("No storage");
   tmp=File.createTempFile("downloading-",".part",dir(ctx));MessageDigest digest=MessageDigest.getInstance("SHA-256");int n;long size=0;
   try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){
    byte[] buf=new byte[65536];while((n=in.read(buf))!=-1){size+=n;if(n==0||size>SIZES[i]||Thread.currentThread().isInterrupted())throw new IOException("Interrupted");
    digest.update(buf,0,n);out.write(buf,0,n);}out.getFD().sync();
   }
   if(size!=SIZES[i]||!MessageDigest.isEqual(digest.digest(),LocalAi.hex(HASHES[i])))throw new IOException("File mismatch");
   if(!code.equals(ctx.getSharedPreferences("school-v2",Context.MODE_PRIVATE).getString("pair","")))throw new IOException("Pairing changed");
   if(!tmp.renameTo(file(ctx,i)))throw new IOException("Save failed");tmp=null;
  }finally{c.disconnect();if(tmp!=null)tmp.delete();}
 }
}
