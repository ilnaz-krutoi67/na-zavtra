package ru.nazavtra.study;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Native boundary: accept only canonical safe HTTPS link forms; no URL resolution. */
final class PlaylistLinks {
 private static final String UUID="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
 private static final String YID="(?:lk[.]|ch[.]|ik[.])?"+UUID;
 private static final String LOGIN="[A-Za-z0-9][A-Za-z0-9._-]{0,95}",NUM="[0-9]{1,15}",SLUG="[A-Za-z0-9][A-Za-z0-9_-]{0,254}",SECRET="s-[A-Za-z0-9_-]{3,254}";
 private static final Pattern HTTPS=Pattern.compile("https://([A-Za-z0-9.-]+)(/[^?#]*)(?:\\?([^#]*))?");
 private static final Pattern SPOTIFY=Pattern.compile("/playlist/([A-Za-z0-9]{22})");
 private static final Pattern YANDEX_OLD=Pattern.compile("/users/("+LOGIN+")/playlists/("+NUM+"|"+YID+")");
 private static final Pattern YANDEX_UUID=Pattern.compile("/playlists/("+YID+")");
 private static final Pattern YANDEX_NAMED=Pattern.compile("/playlists/("+LOGIN+")[.]("+NUM+")");
 private static final Pattern SOUND=Pattern.compile("/("+SLUG+")/sets/("+SLUG+")(?:/("+SECRET+"))?");
 private static final Pattern SHORT=Pattern.compile("/[A-Za-z0-9]{4,64}");
 static final class Link {
  final String provider, url, key;
  final boolean shortLink;
  Link(String provider,String url,String key,boolean shortLink){this.provider=provider;this.url=url;this.key=key;this.shortLink=shortLink;}
 }
 private static String lower(String s){return s.toLowerCase(Locale.ROOT);}
 private static String trimZeros(String s){return s.replaceFirst("^0+(?=[0-9])","");}
 private static boolean yandex(String host){return "music.yandex.ru".equals(host)||"music.yandex.com".equals(host)||"music.yandex.by".equals(host)||"music.yandex.kz".equals(host);}
 static Link parse(String raw){
  if(raw==null||raw.length()>2048||!raw.matches("[\\x21-\\x7e]+")||raw.indexOf(92)>=0)return null;
  Matcher uri=HTTPS.matcher(raw);if(!uri.matches())return null;
  String host=uri.group(1),path=uri.group(2),query=uri.group(3),provider,key;
  if(path.contains("%")||path.contains("//"))return null;
  boolean shortLink=false,secretPath=false;Matcher m;
  if("music.youtube.com".equals(host)&&"/playlist".equals(path)&&query!=null&&query.matches("list=[A-Za-z0-9_-]{10,100}"))
   return new Link("youtube",raw,"youtube:"+query.substring(5),false);
  if("open.spotify.com".equals(host)){
   m=SPOTIFY.matcher(path);if(!m.matches())return null;
   provider="spotify";key="spotify:"+m.group(1);
  }else if(yandex(host)){
   provider="yandex";
   if((m=YANDEX_OLD.matcher(path)).matches()){
    String id=m.group(2);key="yandex:"+(id.matches(NUM)?lower(m.group(1))+"."+trimZeros(id):lower(id));
   }else if((m=YANDEX_UUID.matcher(path)).matches()){
    if(!m.group(1).equals(lower(m.group(1))))return null;
    key="yandex:"+lower(m.group(1));
   }else if((m=YANDEX_NAMED.matcher(path)).matches()){
    key="yandex:"+lower(m.group(1))+"."+trimZeros(m.group(2));
   }else return null;
  }else if("soundcloud.com".equals(host)){
   m=SOUND.matcher(path);if(!m.matches())return null;
   provider="soundcloud";key="soundcloud:/"+m.group(1)+"/sets/"+m.group(2);secretPath=m.group(3)!=null;
  }else if("on.soundcloud.com".equals(host)&&SHORT.matcher(path).matches()){
   provider="soundcloud";key="soundcloud:short:"+path;shortLink=true;
  }else return null;
  // Browser canonicalization already removed tracking/unknown params. Allow only
  // narrowly scoped copied access data. Never accept redirects, credentials or URLs.
  if(query!=null){
   if("spotify".equals(provider)){
    if(!query.matches("(?:pt=[A-Za-z0-9_-]{1,256}(?:&si=[A-Za-z0-9_-]{1,256})?|si=[A-Za-z0-9_-]{1,256})"))return null;
   }else if("soundcloud".equals(provider)&&!secretPath&&!shortLink){
    if(!query.matches("secret_token="+SECRET))return null;
   }else return null;
  }
  return new Link(provider,raw,key,shortLink);
 }
 private PlaylistLinks(){}
}
