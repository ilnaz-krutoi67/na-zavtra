package ru.nazavtra.study;

import android.app.*;
import android.widget.LinearLayout;
import android.widget.Button;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.net.Uri;
import android.graphics.Color;
import android.Manifest;
import java.io.*;
import java.util.*;
import org.json.*;
import java.util.concurrent.*;

public class Main extends Activity {
 final ExecutorService workers=Executors.newFixedThreadPool(2);
 final java.util.concurrent.atomic.AtomicBoolean bookBusy=new java.util.concurrent.atomic.AtomicBoolean(false);
 StudyAudio studyAudio;
 WebView page; String incoming=""; boolean ready=false; volatile boolean playlistOriginTrusted=false; static final String ORIGIN="https://appassets.androidplatform.net";
 android.content.SharedPreferences prefs(){return getSharedPreferences("school-v2",MODE_PRIVATE);}
 @Override public void onCreate(Bundle b){super.onCreate(b);
   studyAudio=new StudyAudio(this); consume(getIntent()); getWindow().setStatusBarColor(Color.rgb(5,5,6));getWindow().setNavigationBarColor(Color.rgb(5,5,6));
   getWindow().getDecorView().setSystemUiVisibility(0);
   page=new WebView(this); page.setBackgroundColor(Color.rgb(5,5,6));layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);
   layout.addView(page,new LinearLayout.LayoutParams(-1,0,1));setContentView(layout);
   if(Build.VERSION.SDK_INT>=35)page.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets in=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());v.setPadding(in.left,in.top,in.right,in.bottom);return i;});
   WebSettings s=page.getSettings();s.setGeolocationEnabled(false);s.setJavaScriptEnabled(true);s.setMediaPlaybackRequiresUserGesture(false);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSupportMultipleWindows(false);
   page.setWebChromeClient(new WebChromeClient()); if(prefs().getBoolean("on",false))Reminder.schedule(this);
   page.addJavascriptInterface(new Bridge(),"DiaryBridge");
   page.setWebViewClient(new WebViewClient(){
    @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest q){return true;}
    @Override public void onPageStarted(WebView w,String u,android.graphics.Bitmap icon){playlistOriginTrusted=(ORIGIN+"/index.html").equals(u);}
    @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest q){
     Uri u=q.getUrl(); String p=u.getPath();
     if("https".equals(u.getScheme())&&"appassets.androidplatform.net".equals(u.getHost())&&u.getPort()==-1&&u.getQuery()==null&&"GET".equals(q.getMethod())&&p!=null&&(p.equals("/focus-study.mp3")||p.matches("/focus-local/[a-f0-9]{32}"))){
      String range=null;for(Map.Entry<String,String> h:q.getRequestHeaders().entrySet())if("Range".equalsIgnoreCase(h.getKey()))range=h.getValue();
      try{return studyAudio.resource(p,range);}catch(IOException|RuntimeException ex){return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
     }
     if("https".equals(u.getScheme())&&"appassets.androidplatform.net".equals(u.getHost())&&u.getPort()==-1&&Arrays.asList("/playlist-links.js","/playlists.js","/playlists.css","/focus.js","/focus.css","/library-ui.js","/library.css","/textbooks-catalog.js","/index.html","/ui.js","/core.js","/style.css","/blackhole.webp","/intro.css","/intro.js","/chat.css","/chat.js","/disk.css","/disk.js","/atlas.css","/orbit-uhd.webp","/orbit-mobile.webp","/orbit-loop.webp","/orbit-mobile.mp4").contains(p)){
      if("/orbit-uhd.webp".equals(p)||"/blackhole.webp".equals(p))p="/orbit-mobile.webp";
      String mime=p.endsWith(".webp")?"image/webp":p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":"text/html";try{if(p.endsWith(".mp4")){String range=null;for(Map.Entry<String,String> h:q.getRequestHeaders().entrySet())if("Range".equalsIgnoreCase(h.getKey()))range=h.getValue();return LocalMovie.open(getAssets(),p.substring(1),range);}return new WebResourceResponse(mime,p.endsWith(".webp")?null:"UTF-8",getAssets().open(p.substring(1)));}catch(IOException ignored){}
     }return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
    }
    @Override public void onPageFinished(WebView w,String u){playlistOriginTrusted=(ORIGIN+"/index.html").equals(u);if(playlistOriginTrusted){ready=true;refresh();}}
   });page.loadUrl(ORIGIN+"/index.html");
 }
 void consume(Intent i){if(i!=null&&Intent.ACTION_SEND.equals(i.getAction())&&"text/plain".equals(i.getType())){CharSequence t=i.getCharSequenceExtra(Intent.EXTRA_TEXT);if(t!=null)incoming=t.subSequence(0,Math.min(t.length(),12000)).toString();}}
 void refresh(){if(ready)page.evaluateJavascript("window.refreshNative&&window.refreshNative()",null);}
 @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
  super.onActivityResult(requestCode,resultCode,data);if(requestCode==StudyAudio.PICK)studyAudio.accept(resultCode,data);
 }
 private LinearLayout layout,musicPanel;
 private WebView musicView;
 private void closeMusic(){
  if(musicView==null)return;
  musicView.stopLoading();musicView.onPause();
  musicPanel.removeView(musicView);layout.removeView(musicPanel);
  musicView.destroy();musicView=null;musicPanel=null;
 }
 private void showPlayer(PlaylistLinks.Link link){
  closeMusic();
  String src;
  switch(link.provider){
   case "youtube":src="https://www.youtube.com/embed?listType=playlist&list="+link.key.substring(8);break;
   case "spotify":src="https://open.spotify.com/embed/playlist/"+link.key.substring(8);break;
   case "yandex":src="https://music.yandex.ru/iframe/playlist/"+link.key.substring(7);break;
   case "soundcloud":src="https://w.soundcloud.com/player/?url="+Uri.encode(link.url);break;
   default:return;
  }
  // No DiaryBridge, local files, popup windows or external navigation here.
  WebView player=new WebView(this);
  WebSettings settings=player.getSettings();
  settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
  CookieManager.getInstance().setAcceptThirdPartyCookies(player,false);
  settings.setGeolocationEnabled(false);
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);
  player.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest q){
    return q.isForMainFrame()||!"https".equals(q.getUrl().getScheme());
   }
  });
  musicView=player;
  musicPanel=new LinearLayout(this);musicPanel.setOrientation(LinearLayout.VERTICAL);
  LinearLayout bar=new LinearLayout(this);
  Button resize=new Button(this),close=new Button(this);
  resize.setText("Развернуть");close.setText("Закрыть");
  bar.addView(resize,new LinearLayout.LayoutParams(0,-2,1));
  bar.addView(close,new LinearLayout.LayoutParams(0,-2,1));
  musicPanel.addView(bar);
  int compact=Math.round(getResources().getDisplayMetrics().density*200);
  musicPanel.addView(player,new LinearLayout.LayoutParams(-1,compact));
  layout.addView(musicPanel,new LinearLayout.LayoutParams(-1,-2));
  resize.setOnClickListener(v->{
   boolean expand=player.getLayoutParams().height==compact;
   player.setLayoutParams(new LinearLayout.LayoutParams(-1,expand?Math.max(compact,layout.getHeight()/2):compact));
   resize.setText(expand?"Свернуть":"Развернуть");
  });
  close.setOnClickListener(v->closeMusic());
  player.loadDataWithBaseURL("https://"+getPackageName()+"/","<meta name=viewport content='width=device-width,initial-scale=1'><body style='margin:0;background:#111'><iframe title='Музыка' sandbox='allow-scripts allow-same-origin' allow='encrypted-media; autoplay' referrerpolicy='strict-origin' style='width:100%;height:100vh;border:0' src='"+src+"'></iframe></body>","text/html","UTF-8",null);
 }
 @Override protected void onPause(){closeMusic();if(page!=null){page.evaluateJavascript("window.nzStudyPause&&window.nzStudyPause()",null);page.onPause();}super.onPause();}
 @Override protected void onDestroy(){workers.shutdownNow();super.onDestroy();}
 @Override protected void onResume(){super.onResume();if(page!=null)page.onResume();refresh();}
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);if(r==14){boolean yes=g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED; prefs().edit().putBoolean("on",yes).putBoolean("denied",!yes).apply();if(yes)Reminder.schedule(this);refresh();}}
 @Override public void onBackPressed(){if(ready)page.evaluateJavascript("window.backInApp&&window.backInApp()",v->{if(!"true".equals(v))finish();});else super.onBackPressed();}
 class Bridge{
  @JavascriptInterface public void chooseStudyMusic(){runOnUiThread(()->{if(ready&&(ORIGIN+"/index.html").equals(page.getUrl()))studyAudio.pick();});}
  @JavascriptInterface public String studyMix(){JSONObject o=new JSONObject();try{o.put("volume",prefs().getInt("focus-volume",28));o.put("repeat",prefs().getBoolean("focus-repeat",true));}catch(Exception ignored){}return o.toString();}
  @JavascriptInterface public void setStudyMix(int volume,boolean repeat){if(volume>=0&&volume<=100)prefs().edit().putInt("focus-volume",volume).putBoolean("focus-repeat",repeat).apply();}
  // Playlist links stay in a private local preference, separate from diary backups
  // and connection/AI data. Never load a provider in this WebView.
  @JavascriptInterface public String playlistRead(){return playlistOriginTrusted?prefs().getString("focus-playlists-local-v1","[]"):"[]";}
  @JavascriptInterface public boolean playlistWrite(String raw){
   if(!playlistOriginTrusted||raw==null||raw.length()>100000)return false;
   try{
    JSONTokener tok=new JSONTokener(raw);Object parsed=tok.nextValue();if(!(parsed instanceof JSONArray)||tok.nextClean()!=0)return false;
    JSONArray list=(JSONArray)parsed;if(list.length()>60)return false;
    Set<String> keys=new HashSet<>();Map<String,Integer> counts=new HashMap<>();JSONArray output=new JSONArray();
    for(int i=0;i<list.length();i++){
     Object value=list.get(i);if(!(value instanceof JSONObject))return false;
     JSONObject row=(JSONObject)value;
     if(row.length()!=(row.has("name")?3:2)||!(row.opt("provider") instanceof String)||!(row.opt("url") instanceof String))return false;
     PlaylistLinks.Link link=PlaylistLinks.parse(row.getString("url"));if(link==null||!link.provider.equals(row.getString("provider"))||!keys.add(link.key))return false;
     Integer prior=counts.get(link.provider);int n=prior==null?1:prior+1;if(n>15)return false;counts.put(link.provider,n);
     Object title=row.has("name")?row.opt("name"):"";
     if(!(title instanceof String)||((String)title).length()>80||((String)title).matches("(?s).*[\\p{Cc}\\u202a-\\u202e\\u2066-\\u2069].*"))return false;
     JSONObject keep=new JSONObject();keep.put("provider",link.provider);keep.put("url",link.url);keep.put("name",(String)title);output.put(keep);
    }
    return prefs().edit().putString("focus-playlists-local-v1",output.toString()).commit();
   }catch(Exception ignored){return false;}
  }
  @JavascriptInterface public boolean openPlaylist(final String url){
   final PlaylistLinks.Link link=PlaylistLinks.parse(url);if(!playlistOriginTrusted||link==null||link.shortLink)return false;
   runOnUiThread(()->{
    if(!ready||isFinishing()||isDestroyed()||!hasWindowFocus()||page==null||!(ORIGIN+"/index.html").equals(page.getUrl()))return;
    showPlayer(link);
   });return true;
  }
  @JavascriptInterface public String cachedBookPdfs(){return Books.cachedJson(Main.this);}
  @JavascriptInterface public boolean openBookLink(final String id,final String kind){
   final Uri uri=Books.link(Main.this,id,kind);if(uri==null)return false;
   runOnUiThread(()->{try{Main.this.startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));}catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(Main.this,"Не найден браузер для этой ссылки.",android.widget.Toast.LENGTH_LONG).show();}});return true;
  }
  @JavascriptInterface public boolean openBookPdf(final String id){
   final int i=Books.idx(id);if(i<0||!bookBusy.compareAndSet(false,true))return false;
   final String code=prefs().getString("pair","");
   final boolean has=Books.cached(Main.this,i);
   if(!has&&LocalAi.parse(code)==null){bookBusy.set(false);runOnUiThread(()->android.widget.Toast.makeText(Main.this,"Для первой загрузки подключи телефон к ПК.",android.widget.Toast.LENGTH_LONG).show());return false;}
   if(!has)runOnUiThread(()->android.widget.Toast.makeText(Main.this,"Загружаю PDF с твоего ПК. Потом его можно читать без сети.",android.widget.Toast.LENGTH_LONG).show());
   workers.execute(()->{try{
    Books.acquire(Main.this,i,code);
    runOnUiThread(()->{if(isFinishing()||isDestroyed())return;if(ready)page.evaluateJavascript("window.onBookPdfCached&&window.onBookPdfCached("+JSONObject.quote(id)+")",null);
     Main.this.startActivity(new Intent(Main.this,BookReader.class).putExtra("book",id));});
   }catch(Exception e){runOnUiThread(()->{if(!isFinishing()&&!isDestroyed())android.widget.Toast.makeText(Main.this,"Не удалось открыть PDF. Проверь место на телефоне, файл на ПК и подключение по Wi-Fi.",android.widget.Toast.LENGTH_LONG).show();});}
    finally{bookBusy.set(false);}
   });return true;
  }

  @JavascriptInterface public String visualPrefs(){JSONObject o=new JSONObject();try{o.put("space",prefs().getBoolean("space",true));o.put("motion",prefs().getBoolean("motion",true));o.put("phoneAi",prefs().getBoolean("phoneAi",true));}catch(Exception ignored){}return o.toString();}
  @JavascriptInterface public boolean setVisualPref(String key,boolean value){if(!"space".equals(key)&&!"motion".equals(key)&&!"phoneAi".equals(key))return false;return prefs().edit().putBoolean(key,value).commit();}
  @JavascriptInterface public boolean autoEnabled(){return prefs().getBoolean("auto",false);}
  @JavascriptInterface public void setAuto(boolean enabled){prefs().edit().putBoolean("auto",enabled).apply();}
  @JavascriptInterface public boolean setPair(String code){if(LocalAi.parse(code)==null)return false;return prefs().edit().putString("pair",code).commit();}
  @JavascriptInterface public void clearPair(){prefs().edit().remove("pair").commit();}
  @JavascriptInterface public void aiRequest(final String id,final String path,final String body){
   if(id==null||!id.matches("n[0-9]{1,10}")||path==null||body==null||body.length()>20000)return;
   final String code=prefs().getString("pair","");
   workers.execute(()->{String reply;try{reply=("/api/solve".equals(path)||"/api/chat".equals(path))&&!prefs().getBoolean("phoneAi",true)?LocalAi.fail("ИИ на этом телефоне отключён."):LocalAi.send(code,path,body);}catch(javax.net.ssl.SSLException e){reply=LocalAi.fail("Сертификат ПК не прошёл проверку. Введи свежий код сопряжения.");}catch(Exception e){reply=LocalAi.fail("ПК недоступен. Проверь Wi-Fi, запуск приложения и код сопряжения.");}
    if(!code.equals(prefs().getString("pair","")))reply=LocalAi.fail("Подключение ПК изменилось.");
    final String result=reply;runOnUiThread(()->{if(ready)page.evaluateJavascript("window.aiReply("+JSONObject.quote(id)+","+JSONObject.quote(result)+")",null);});});
  }
  @JavascriptInterface public String chatRead(){return prefs().getString("chat-v1","");}
  @JavascriptInterface public boolean chatWrite(String raw){
   if(raw==null||raw.length()>500000)return false;
   try{JSONObject j=new JSONObject(raw);org.json.JSONArray a=j.optJSONArray("threads");if(j.optInt("version")!=1||a==null||a.length()<1||a.length()>16||!j.has("active"))return false;return prefs().edit().putString("chat-v1",j.toString()).commit();}catch(Exception e){return false;}
  }
  @JavascriptInterface public String read(){return prefs().getString("days","{}");}
  @JavascriptInterface public boolean write(String raw){if(raw==null||raw.length()>600000)return false;try{JSONObject j=new JSONObject(raw);if(j.length()>400)return false;return prefs().edit().putString("days",j.toString()).commit();}catch(Exception e){return false;}}
  @JavascriptInterface public synchronized String shared(){String t=incoming;incoming="";return t;}
  @JavascriptInterface public String settings(){JSONObject o=new JSONObject();try{o.put("time",prefs().getString("time","19:00"));o.put("on",prefs().getBoolean("on",false)&&Reminder.allowed(Main.this));o.put("blocked",(prefs().getBoolean("on",false)||prefs().getBoolean("denied",false))&&!Reminder.allowed(Main.this));}catch(Exception ignored){}return o.toString();}
  @JavascriptInterface public void configure(boolean enable,String time){if(time==null||!time.matches("([01][0-9]|2[0-3]):[0-5][0-9]"))return;runOnUiThread(()->{
   prefs().edit().putString("time",time).apply();
   if(!enable){prefs().edit().putBoolean("on",false).putBoolean("denied",false).apply();Reminder.cancel(Main.this);refresh();return;}
   Reminder.channel(Main.this);
   if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},14);return;}
   prefs().edit().putBoolean("on",true).apply();Reminder.schedule(Main.this);refresh();});}
  @JavascriptInterface public void testNotice(){runOnUiThread(()->{if(Reminder.allowed(Main.this))Reminder.post(Main.this,true);else new AlertDialog.Builder(Main.this).setMessage("Разреши уведомления в настройках приложения Android.").setPositiveButton("ОК",null).show();});}
 }
}
