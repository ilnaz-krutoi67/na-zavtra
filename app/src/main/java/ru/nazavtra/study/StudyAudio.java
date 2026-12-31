package ru.nazavtra.study;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.util.*;
import org.json.JSONObject;

/** Plays only a bundled track or one local audio document explicitly selected in the system picker.
 * No general storage access, no permanent URI grant, directory permission, or network fallback. */
final class StudyAudio {
 static final int PICK=1807;
 final Main host;
 private volatile Choice selected=null;
 private boolean picking=false;
 static final class Choice{
  final Uri uri;final String token,mime;
  Choice(Uri u,String m){uri=u;mime=m;token=UUID.randomUUID().toString().replace("-","");}
 }
 StudyAudio(Main owner){host=owner;}
 void pick(){
  if(picking)return;
  Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*")
    .putExtra(Intent.EXTRA_LOCAL_ONLY,true).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
  try{picking=true;host.startActivityForResult(i,PICK);}catch(RuntimeException e){picking=false;notifyJs("","",true);}
 }
 void accept(int result,Intent data){
  picking=false;
  final Uri uri=data==null?null:data.getData();
  if(result!=Activity.RESULT_OK||uri==null){notifyJs("","",false);return;}
  if(!"content".equals(uri.getScheme())||uri.getAuthority()==null){notifyJs("","",true);return;}
  host.workers.execute(()->{try{
   String mime=host.getContentResolver().getType(uri);
   if(mime==null||!mime.matches("audio/[A-Za-z0-9.+-]{1,60}"))throw new IOException();
   String name="Мой трек";try(Cursor c=host.getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst()&&!c.isNull(0)){name=c.getString(0);if(name.length()>160)name=name.substring(0,160);}}
   Choice next=new Choice(uri,mime);selected=next;notifyJs(next.token,name,false);
  }catch(RuntimeException|IOException e){notifyJs("","",true);}});
 }
 private void notifyJs(String token,String name,boolean error){
  final String code="window.nzStudyPicked&&window.nzStudyPicked("+JSONObject.quote(token)+","+JSONObject.quote(name)+","+error+")";
  host.runOnUiThread(()->{if(!host.isFinishing()&&!host.isDestroyed()&&host.ready)host.page.evaluateJavascript(code,null);});
 }
 WebResourceResponse resource(String path,String range)throws IOException{
  if("/focus-study.mp3".equals(path)){return response(host.getAssets().openFd("focus-study.mp3"),"audio/mpeg",range);}
  Choice c=selected;
  if(c==null||!("/focus-local/"+c.token).equals(path))throw new FileNotFoundException();
  AssetFileDescriptor fd=host.getContentResolver().openAssetFileDescriptor(c.uri,"r");
  if(fd==null)throw new FileNotFoundException();
  return response(fd,c.mime,range);
 }
 private WebResourceResponse response(AssetFileDescriptor fd,String mime,String range)throws IOException{
  boolean handed=false;InputStream in=null;
  try{
   long n=fd.getLength();Map<String,String> hs=new HashMap<>();hs.put("Cache-Control","no-store");hs.put("X-Content-Type-Options","nosniff");
   if(n<0){ // A local provider can return a pipe of unknown length. Whole-stream playback is supported.
    in=fd.createInputStream();WebResourceResponse r=new WebResourceResponse(mime,null,200,"OK",hs,in);handed=true;return r;
   }
   long[] b=LocalMovie.range(range,n);hs.put("Accept-Ranges","bytes");
   if(b==null){hs.put("Content-Range","bytes */"+n);return new WebResourceResponse(mime,null,416,"Range Not Satisfiable",hs,new ByteArrayInputStream(new byte[0]));}
   in=fd.createInputStream();long remaining=b[0];while(remaining>0){long step=in.skip(remaining);if(step<=0)throw new EOFException();remaining-=step;}
   long count=b[1]-b[0]+1;hs.put("Content-Length",String.valueOf(count));
   if(range!=null)hs.put("Content-Range","bytes "+b[0]+"-"+b[1]+"/"+n);
   InputStream part=new FilterInputStream(in){long left=count;
    public int read()throws IOException{if(left<=0)return -1;int v=super.read();if(v>=0)--left;return v;}
    public int read(byte[] b,int off,int len)throws IOException{if(len==0)return 0;if(left<=0)return -1;int k=super.read(b,off,(int)Math.min(left,len));if(k>0)left-=k;return k;}
    public long skip(long n)throws IOException{long k=super.skip(Math.min(left,n));left-=k;return k;}
    public int available()throws IOException{return (int)Math.min(left,super.available());}
   };
   WebResourceResponse r=new WebResourceResponse(mime,null,range==null?200:206,range==null?"OK":"Partial Content",hs,part);handed=true;return r;
  }finally{if(!handed){if(in!=null)in.close();else fd.close();}}
 }
}
