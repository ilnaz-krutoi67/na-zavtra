package ru.nazavtra.study;
import javax.net.ssl.*;import java.net.*;
/** Run JVM-only pinning and pairing validation tests; no Android runtime or diary data. */
public class LocalAiTest {
 static String repeat(String s,int n){StringBuilder b=new StringBuilder();for(int i=0;i<n;i++)b.append(s);return b.toString();}
 static void check(boolean b,String m){if(!b)throw new AssertionError(m);}
 static void request(String port,String pin,boolean expect,String label)throws Exception{
  HttpsURLConnection c=(HttpsURLConnection)new URL("https://127.0.0.1:"+port+"/").openConnection(Proxy.NO_PROXY);
  c.setSSLSocketFactory(LocalAi.factory(LocalAi.hex(pin)));c.setConnectTimeout(2000);c.setReadTimeout(2000);c.setInstanceFollowRedirects(false);
  try{int status=c.getResponseCode();check(expect&&status==200,label+" unexpected acceptance");}
  catch(SSLException e){check(!expect,label+" unexpected rejection "+e.getClass().getName());}
  finally{c.disconnect();}
 }
 public static void main(String[] args)throws Exception{
  String p=repeat("a",64),t=repeat("a",43),good="NZ2|https://192.168.1.12:19476|"+p+"|"+t;
  check(LocalAi.parse(good)!=null,"valid");for(String x:new String[]{"https://127.0.0.1:19476","https://8.8.8.8:19476","http://192.168.1.2:19476","https://192.168.1.2:19475","https://192.168.001.2:19476","https://192.168.1.2:19476/","https://u@192.168.1.2:19476","https://192.168.1.2:19476?x=5","https://192.168.1.2:19476#x","https://example.com:19476","https://[::1]:19476"})check(LocalAi.parse("NZ2|"+x+"|"+p+"|"+t)==null,"invalid accepted "+x);
  check(LocalAi.parse(good+"x")==null,"length");check(LocalAi.parse(good.replace(p,repeat("z",64)))==null,"pin");check(LocalAi.privateIP("10.12.2.3")&&LocalAi.privateIP("172.16.0.1")&&!LocalAi.privateIP("172.32.0.1"),"private ranges");
  request(args[0],args[1],true,"correct pin+IP SAN");request(args[0],repeat("0",64),false,"wrong pin");request(args[2],args[3],false,"wrong IP SAN");
  if(args.length>4&&"chat".equals(args[4])){
   check(LocalAi.validChat("{\"messages\":[{\"role\":\"user\",\"content\":\"Привет\"}]}"),"valid single chat");
   check(LocalAi.validChat("{\"messages\":[{\"role\":\"user\",\"content\":\"Привет\"},{\"role\":\"assistant\",\"content\":\"Здравствуйте\"},{\"role\":\"user\",\"content\":\"Как дела?\"}]}"),"valid contextual chat");
   check(!LocalAi.validChat("{\"messages\":[{\"role\":\"assistant\",\"content\":\"Привет\"}]}"),"reject assistant first");
   check(!LocalAi.validChat("{\"messages\":[{\"role\":\"user\",\"content\":\""+repeat("a",1501)+"\"}]}"),"reject long prompt");
   check(!LocalAi.validChat("{\"messages\":[{\"role\":\"user\",\"content\":\" \"}]}"),"reject empty");
   check(LocalAi.send(good,"/api/mode","{}").contains("Недопустимый"),"LAN remote mode rejected before network");
   check(LocalAi.send(good,"/api/cancel","{}").contains("Недопустимый"),"LAN remote cancel rejected before network");
   System.out.println("PASS native request validation: bounded chat, alternating roles, explicit path-only ACL, no LAN global mode/cancel.");
  }
  System.out.println("PASS JVM-only LAN pairing: private IPv4/pin/token validation; matching SHA256 pin and IP SAN accepted; wrong pin and wrong IP SAN rejected.");
 }
}
