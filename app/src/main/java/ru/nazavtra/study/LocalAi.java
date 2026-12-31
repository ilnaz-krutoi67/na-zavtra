package ru.nazavtra.study;
import android.content.*;import java.net.*;import java.nio.charset.StandardCharsets;import java.security.*;import java.security.cert.*;import java.util.concurrent.*;import javax.net.ssl.*;import java.io.*;import org.json.*;
/** Opt-in pairing to one private LAN HTTPS endpoint, pinned leaf DER and IP SAN.
 * Never changes the platform's global trust manager or accepts arbitrary certs. */
final class LocalAi {
 static final int TIMEOUT=280000, MAX=100000;
 static String[] parse(String code){if(code==null||code.length()>250)return null;String[] a=code.split("\\|",-1);if(a.length!=4||!a[0].equals("NZ2")||!a[2].matches("[0-9a-f]{64}")||!a[3].matches("[A-Za-z0-9_-]{43}"))return null;
  try {URI u=new URI(a[1]);String h=u.getHost();if(!"https".equals(u.getScheme())||u.getPort()!=19476||u.getUserInfo()!=null||u.getRawQuery()!=null||u.getRawFragment()!=null||!"".equals(u.getRawPath())||!privateIP(h)||!a[1].equals("https://"+h+":19476"))return null;return a;}catch(Exception e){return null;}}
 static boolean privateIP(String host){if(host==null||!host.matches("(0|[1-9][0-9]{0,2})(\\.(0|[1-9][0-9]{0,2})){3}"))return false;String[] s=host.split("\\.");int[] n=new int[4];for(int i=0;i<4;i++){n[i]=Integer.parseInt(s[i]);if(n[i]>255)return false;}return n[0]==10||(n[0]==172&&n[1]>=16&&n[1]<=31)||(n[0]==192&&n[1]==168);}
 static byte[] hex(String s){byte[] b=new byte[s.length()/2];for(int i=0;i<b.length;i++)b[i]=(byte)Integer.parseInt(s.substring(i*2,i*2+2),16);return b;}
 static SSLSocketFactory factory(final byte[] pin)throws Exception{
  X509TrustManager tm=new X509TrustManager(){public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}public void checkClientTrusted(X509Certificate[] c,String a)throws CertificateException{throw new CertificateException("Client cert not accepted");}
   public void checkServerTrusted(X509Certificate[] c,String a)throws CertificateException{try{if(c==null||c.length==0)throw new CertificateException("No leaf");c[0].checkValidity();byte[] fingerprint=MessageDigest.getInstance("SHA-256").digest(c[0].getEncoded());if(!MessageDigest.isEqual(pin,fingerprint))throw new CertificateException("Pairing pin mismatch");}catch(CertificateException e){throw e;}catch(Exception e){throw new CertificateException("Cannot verify pinned cert",e);}}};
  SSLContext ctx=SSLContext.getInstance("TLS");ctx.init(null,new TrustManager[]{tm},new SecureRandom());return ctx.getSocketFactory();}
 static String send(String code,String path,String body)throws Exception{String[] a=parse(code);if(a==null)return fail("ПК ещё не подключён. Введи код сопряжения в настройках.");
  boolean solve="/api/solve".equals(path),chat="/api/chat".equals(path),post=solve||chat;if(!post&&!"/api/status".equals(path)&&!"/api/textbooks".equals(path))return fail("Недопустимый запрос.");
  if(solve){JSONObject j=new JSONObject(body);String s=j.optString("subject"),h=j.optString("homework");if(s.trim().isEmpty()||h.trim().isEmpty()||s.length()>65||h.length()>1800)return fail("Проверь предмет и условие.");}else if(chat){if(!validChat(body))return fail("Некорректный диалог.");}else if(!body.isEmpty())return fail("Недопустимый запрос.");
  HttpsURLConnection c=(HttpsURLConnection)new URL(a[1]+path).openConnection(Proxy.NO_PROXY);
  try{c.setSSLSocketFactory(factory(hex(a[2]))); // Default platform hostname verifier remains in force: exact private IP SAN is required.
   c.setConnectTimeout(5000);c.setReadTimeout(TIMEOUT);c.setInstanceFollowRedirects(false);c.setUseCaches(false);
   c.setRequestMethod(post?"POST":"GET");c.setRequestProperty("Authorization","Bearer "+a[3]);c.setRequestProperty("Accept","application/json");
   if(post){byte[] data=body.getBytes(StandardCharsets.UTF_8);c.setRequestProperty("Content-Type","application/json");c.setDoOutput(true);c.setFixedLengthStreamingMode(data.length);try(OutputStream out=c.getOutputStream()){out.write(data);}}
   int status=c.getResponseCode();if(status>=300&&status<400)return fail("ПК попытался перенаправить запрос — соединение отклонено.");if(status==401||status==403)return fail("Код сопряжения устарел или доступ отключён. Введи новый код.");
   InputStream raw=status>=400?c.getErrorStream():c.getInputStream();if(raw==null)return fail("ПК недоступен.");
   ByteArrayOutputStream o=new ByteArrayOutputStream();try(InputStream in=raw){byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1){if(o.size()+n>MAX)return fail("Ответ слишком большой.");o.write(buf,0,n);}}JSONObject j=new JSONObject(new String(o.toByteArray(),StandardCharsets.UTF_8));if(!post)j.remove("pairing");if(status>=400&&!j.has("error"))return fail("ПК отклонил запрос.");return j.toString();
  }finally{c.disconnect();}}
 static boolean validChat(String body){
  try{if(body==null||body.getBytes(StandardCharsets.UTF_8).length>20000)return false;JSONObject root=new JSONObject(body);if(root.length()!=1)return false;JSONArray a=root.getJSONArray("messages");int n=a.length(),chars=0,bytes=0;if(n<1||n>13||n%2==0)return false;
   for(int i=0;i<n;i++){JSONObject m=a.getJSONObject(i);if(m.length()!=2||!((i%2==0?"user":"assistant").equals(m.opt("role")))||!(m.opt("content") instanceof String))return false;
    String c=m.getString("content").trim();if(c.isEmpty()||c.length()>(i%2==0?1500:2500))return false;chars+=c.length();bytes+=c.getBytes(StandardCharsets.UTF_8).length;
   }return chars<=4000&&bytes<=10000;
  }catch(Exception e){return false;}
 }
 static String fail(String s){return "{\"error\":"+JSONObject.quote(s)+"}";}
}
