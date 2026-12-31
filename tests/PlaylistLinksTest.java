package ru.nazavtra.study;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

/** Run with synthetic canonical/rejection fixtures emitted by playlist-links.test.cjs. */
public final class PlaylistLinksTest {
 public static void main(String[] args)throws Exception{
  BufferedReader stdin=new BufferedReader(new InputStreamReader(System.in,StandardCharsets.UTF_8));String row;int n=0,ok=0,rejected=0;
  while((row=stdin.readLine())!=null){
   String[] fields=row.split("\\t",-1);
   if(fields.length!=4)throw new AssertionError("Invalid fixture row "+n);
   ++n;String raw=new String(Base64.getDecoder().decode(fields[0]),StandardCharsets.UTF_8);PlaylistLinks.Link link=PlaylistLinks.parse(raw);
   if("-".equals(fields[1])){if(link!=null)throw new AssertionError("Native parser accepted rejected row "+n);++rejected;}
   else{if(link==null||!link.provider.equals(fields[1])||!link.key.equals(fields[2])||!link.url.equals(raw)||link.shortLink!="1".equals(fields[3]))throw new AssertionError("JS/native mismatch at row "+n);++ok;}
  }
  if(n<50||PlaylistLinks.parse(null)!=null)throw new AssertionError("Missing tests");
  System.out.println("Native playlist fixtures: "+ok+" canonical accepted, "+rejected+" bypass/invalid rejected.");
 }
}
