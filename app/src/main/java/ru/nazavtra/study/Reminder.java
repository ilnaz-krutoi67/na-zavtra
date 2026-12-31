package ru.nazavtra.study;
import android.app.*;import android.content.*;import android.os.Build;import java.time.*;import java.time.format.DateTimeFormatter;import java.util.Locale;import org.json.*;
public class Reminder extends BroadcastReceiver{
 static final String ACTION="ru.nazavtra.study.DAILY", CHANNEL="tomorrow-v1";
 static SharedPreferences p(Context c){return c.getSharedPreferences("school-v2",Context.MODE_PRIVATE);}
 static void channel(Context c){NotificationManager n=c.getSystemService(NotificationManager.class);n.createNotificationChannel(new NotificationChannel(CHANNEL,"Уроки на завтра",NotificationManager.IMPORTANCE_DEFAULT));}
 static boolean allowed(Context c){NotificationManager n=c.getSystemService(NotificationManager.class);NotificationChannel ch=n.getNotificationChannel(CHANNEL);return n.areNotificationsEnabled()&&(ch==null||ch.getImportance()!=NotificationManager.IMPORTANCE_NONE);}
 static PendingIntent pi(Context c){return PendingIntent.getBroadcast(c,1,new Intent(c,Reminder.class).setAction(ACTION),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);}
 static void cancel(Context c){c.getSystemService(AlarmManager.class).cancel(pi(c));}
 static void schedule(Context c){if(!p(c).getBoolean("on",false))return;LocalTime t=LocalTime.parse(p(c).getString("time","19:00"));ZonedDateTime now=ZonedDateTime.now();ZonedDateTime next=now.toLocalDate().atTime(t).atZone(now.getZone());if(!next.isAfter(now))next=now.toLocalDate().plusDays(1).atTime(t).atZone(now.getZone());
  c.getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.toInstant().toEpochMilli(),pi(c));}
 static String clip(String s,int max){s=s.replaceAll("\\s+"," ").trim();return s.length()>max?s.substring(0,max-1)+"…":s;}
 static void post(Context c,boolean test){channel(c);if(!allowed(c))return;
 LocalDate date=LocalDate.now().plusDays(1);String label=date.format(DateTimeFormatter.ofPattern("d MMMM",new Locale("ru")));String title=(test?"Проверка · ":"")+"На завтра · "+label;
 String body="Расписание ещё не добавлено.",summary=body;
 try{JSONObject db=new JSONObject(p(c).getString("days","{}"));JSONArray a=db.optJSONArray(date.toString());if(a!=null){if(a.length()==0){body="Уроков нет. Этот день отмечен как свободный.";summary="Свободный день";}else{StringBuilder lines=new StringBuilder();int hw=0;for(int i=0;i<a.length();i++){JSONObject x=a.getJSONObject(i);String task=x.optString("homework"),ans=x.optString("answer");JSONObject ai=x.optJSONObject("ai");if(ans.isEmpty()&&ai!=null&&"solved".equals(ai.optString("status")))ans=ai.optString("answer");if(!task.isEmpty())hw++;lines.append(x.optString("at")).append("  ").append(clip(x.optString("subject"),45));if(!task.isEmpty()){lines.append(": ").append(clip(task,66));if(!ans.isEmpty())lines.append(" → ").append(clip(ans,45));}lines.append("\n");}summary="Уроков: "+a.length()+" · Заданий: "+hw;body=clipLines(lines.toString(),1700);}}}catch(Exception ignored){}
 PendingIntent open=PendingIntent.getActivity(c,2,new Intent(c,Main.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
 int icon=c.getResources().getIdentifier("notice","drawable",c.getPackageName());
 Notification pub=new Notification.Builder(c,CHANNEL).setSmallIcon(icon).setContentTitle("На завтра").setContentText("Вечерняя сводка готова").build();
 Notification note=new Notification.Builder(c,CHANNEL).setSmallIcon(icon).setContentTitle(title).setContentText(summary).setStyle(new Notification.BigTextStyle().bigText(body)).setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(pub).setContentIntent(open).setAutoCancel(true).build();c.getSystemService(NotificationManager.class).notify(test?21:20,note);}
 static String clipLines(String s,int max){return s.length()>max?s.substring(0,max-1)+"…":s.trim();}
 @Override public void onReceive(Context c,Intent i){if(!p(c).getBoolean("on",false))return;if(ACTION.equals(i.getAction())){String today=LocalDate.now().toString();if(!today.equals(p(c).getString("last",""))){post(c,false);p(c).edit().putString("last",today).apply();}}schedule(c);}
}
