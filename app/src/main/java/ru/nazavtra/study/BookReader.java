package ru.nazavtra.study;
import android.app.*;
import android.content.*;
import android.os.*;
import android.graphics.*;
import android.graphics.pdf.PdfRenderer;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
/** Offline reader for the two verified books. PDF bytes stay in the app's private no-backup directory. */
public final class BookReader extends Activity {
 PdfRenderer doc; ParcelFileDescriptor fd; Bitmap shown; ImageView image; TextView status; Button back,next; ScrollView vertical; HorizontalScrollView horizontal;
 int pos,zoom=1,idx; LinearLayout top; String bookId;
 Button button(LinearLayout row,String label,String desc,View.OnClickListener fn){Button b=new Button(this);b.setText(label);b.setContentDescription(desc);b.setOnClickListener(fn);b.setMinWidth(0);b.setMinimumWidth(0);row.addView(b,new LinearLayout.LayoutParams(0,-2,1));return b;}
 @Override protected void onCreate(Bundle state){super.onCreate(state);bookId=getIntent().getStringExtra("book");idx=Books.idx(bookId);
  if(!Books.cached(this,idx)){finish();return;}
  try{fd=ParcelFileDescriptor.open(Books.file(this,idx),ParcelFileDescriptor.MODE_READ_ONLY);doc=new PdfRenderer(fd);pos=Math.max(0,Math.min(doc.getPageCount()-1,state!=null?state.getInt("page"):getPreferences(0).getInt(bookId,0)));}
  catch(Exception e){Toast.makeText(this,"Не удалось открыть PDF.",Toast.LENGTH_LONG).show();finish();return;}
  LinearLayout layout=new LinearLayout(this);layout.setOrientation(1);layout.setBackgroundColor(Color.rgb(22,25,30));setContentView(layout);
  if(Build.VERSION.SDK_INT>=35)layout.setOnApplyWindowInsetsListener((v,i)->{android.graphics.Insets in=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());v.setPadding(in.left,in.top,in.right,in.bottom);return i;});
  status=new TextView(this);status.setTextColor(Color.WHITE);status.setTextSize(15);status.setPadding(16,12,16,6);layout.addView(status);
  top=new LinearLayout(this);layout.addView(top);
  button(top,"×","Закрыть книгу",v->finish());back=button(top,"‹","Предыдущая страница",v->{if(pos>0){pos--;render();}});next=button(top,"›","Следующая страница",v->{if(pos<doc.getPageCount()-1){pos++;render();}});button(top,"№","Перейти к странице PDF",v->jump());button(top,"±","Изменить масштаб",v->{zoom=zoom%3+1;render();});
  vertical=new ScrollView(this);horizontal=new HorizontalScrollView(this);image=new ImageView(this);image.setScaleType(ImageView.ScaleType.FIT_XY);vertical.addView(horizontal);horizontal.addView(image);layout.addView(vertical,new LinearLayout.LayoutParams(-1,0,1));vertical.post(()->render());
 }
 void jump(){EditText input=new EditText(this);input.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);input.setSingleLine(true);input.setHint("1 … "+doc.getPageCount());input.setText(String.valueOf(pos+1));input.selectAll();new AlertDialog.Builder(this).setTitle("Номер страницы PDF").setMessage("Обложка тоже считается страницей. Печатный номер может отличаться.").setView(input).setNegativeButton("Отмена",null).setPositiveButton("Открыть",(d,w)->{try{pos=Math.max(0,Math.min(doc.getPageCount()-1,Integer.parseInt(input.getText().toString())-1));render();}catch(NumberFormatException ignored){}}).show();}
 void render(){if(doc==null||isFinishing()||isDestroyed())return;try(PdfRenderer.Page pg=doc.openPage(pos)){
  int width=Math.max(320,Math.min(2200,vertical.getWidth()*zoom)),height=Math.max(1,(int)Math.round((double)width*pg.getHeight()/pg.getWidth()));if(height>3400){width=Math.max(1,(int)((long)width*3400/height));height=3400;}
  image.setImageDrawable(null);if(shown!=null){shown.recycle();shown=null;} shown=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);shown.eraseColor(Color.WHITE);pg.render(shown,null,null,PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
  image.setImageBitmap(shown);image.setLayoutParams(new android.widget.FrameLayout.LayoutParams(width,height));image.setContentDescription("Страница PDF "+(pos+1));vertical.scrollTo(0,0);horizontal.scrollTo(0,0);
  status.setText((idx==0?"Обществознание":"История России")+"  ·  PDF "+(pos+1)+" / "+doc.getPageCount());back.setEnabled(pos>0);next.setEnabled(pos<doc.getPageCount()-1);getPreferences(0).edit().putInt(bookId,pos).apply();
 }catch(Exception|OutOfMemoryError e){Toast.makeText(this,"Не удалось показать страницу.",Toast.LENGTH_LONG).show();}}
 @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);b.putInt("page",pos);}
 @Override protected void onDestroy(){if(image!=null)image.setImageDrawable(null);if(shown!=null)shown.recycle();if(doc!=null)doc.close();else if(fd!=null)try{fd.close();}catch(Exception ignored){}doc=null;super.onDestroy();}
}
