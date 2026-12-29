package com.yashmali.arkos;
import android.app.Activity;
import android.content.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.json.*;

public final class MainActivity extends Activity {
 private static final String HOME="https://ark.invalid/index.html";
 private final ExecutorService queue=Executors.newSingleThreadExecutor(),network=Executors.newSingleThreadExecutor();
 private SQLiteDatabase db;
 private WebView view;
 private SharedPreferences access;
 private Link link;
 private PermissionRequest pendingCamera;
 private volatile String session="";
 private volatile boolean background;
 private static String today(){return LocalDate.now().toString();}
 private boolean open(){return !background&&session.equals(today());}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  access=getSharedPreferences("access",0);link=new Link(getSharedPreferences("link",0));
  db=openOrCreateDatabase("planner.db",0,null);
  db.execSQL("CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,data TEXT NOT NULL)");
  db.execSQL("CREATE TABLE IF NOT EXISTS revisions(seq INTEGER PRIMARY KEY,id TEXT,data TEXT)");
  db.execSQL("CREATE INDEX IF NOT EXISTS revisions_id ON revisions(id,seq)");
  db.execSQL("CREATE TABLE IF NOT EXISTS baseline(id TEXT PRIMARY KEY,data TEXT NOT NULL)");
  db.execSQL("CREATE TABLE IF NOT EXISTS logins(day TEXT PRIMARY KEY,first TEXT,last TEXT,count INTEGER)");
  view=new WebView(this);view.setBackgroundColor(0xff000000);
  WebSettings settings=view.getSettings();settings.setJavaScriptEnabled(true);settings.setAllowFileAccess(false);settings.setAllowContentAccess(false);
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);settings.setGeolocationEnabled(false);
  view.setWebChromeClient(new WebChromeClient(){
   @Override public void onPermissionRequest(PermissionRequest request){
    if(!open()||!HOME.equals(view.getUrl())||!"https://ark.invalid".equals(request.getOrigin().toString().replaceFirst("/$",""))||
       request.getResources().length!=1||!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(request.getResources()[0])||pendingCamera!=null){
      request.deny();return;
    }
    if(checkSelfPermission(android.Manifest.permission.CAMERA)==android.content.pm.PackageManager.PERMISSION_GRANTED)
      request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    else{pendingCamera=request;requestPermissions(new String[]{android.Manifest.permission.CAMERA},101);}
   }
   @Override public void onPermissionRequestCanceled(PermissionRequest request){if(pendingCamera==request)pendingCamera=null;}
  });
  view.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest req){return !HOME.equals(req.getUrl().toString());}
   @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest req){
    Uri u=req.getUrl();String path=u.getPath();
    if("https".equals(u.getScheme())&&"ark.invalid".equals(u.getAuthority())&&path!=null&&path.matches("/(index\\.html|assets/[a-zA-Z0-9_.-]+)")){
     String mime=path.endsWith(".js")?"application/javascript":path.endsWith(".css")?"text/css":path.endsWith(".woff2")?"font/woff2":path.endsWith(".svg")?"image/svg+xml":"text/html";
     try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(path.substring(1)));}catch(IOException ignored){}
    }
    return new WebResourceResponse("text/plain","UTF-8",403,"Offline",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
   }
  });
  view.addJavascriptInterface(new Bridge(),"ArkNative");
  // WebView renders its own viewport. Constrain the view itself, including
  // fixed elements and dialogs, instead of applying padding inside Chromium.
  FrameLayout safeArea=new FrameLayout(this);
  safeArea.setBackgroundColor(0xff000000);
  safeArea.addView(view,new FrameLayout.LayoutParams(
    ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.MATCH_PARENT));
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   WindowInsetsController controller=getWindow().getInsetsController();
   if(controller!=null)controller.setSystemBarsAppearance(0,
    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
   safeArea.setOnApplyWindowInsetsListener((parent,insets)->{
    android.graphics.Insets bars=insets.getInsetsIgnoringVisibility(
     WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
    android.graphics.Insets keyboard=insets.getInsets(WindowInsets.Type.ime());
    parent.setPadding(Math.max(bars.left,keyboard.left),Math.max(bars.top,keyboard.top),
      Math.max(bars.right,keyboard.right),Math.max(bars.bottom,keyboard.bottom));
    return WindowInsets.CONSUMED;
   });
  }
  setContentView(safeArea);
  if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::back);
  safeArea.post(safeArea::requestApplyInsets);
  view.loadUrl(HOME);
  view.postDelayed(new Runnable(){public void run(){
   if(isDestroyed())return;if(!session.isEmpty()&&!open())lock();view.postDelayed(this,1000);
  }},1000);
 }
 private void deliver(String message){
  view.post(()->{if(!isDestroyed()&&HOME.equals(view.getUrl()))view.evaluateJavascript("window.arkReceive&&window.arkReceive(JSON.parse("+JSONObject.quote(message)+"))",null);});
 }
 private void lock(){session="";deliver("{\"id\":-2}");}
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] grants){
  super.onRequestPermissionsResult(code,permissions,grants);
  if(code==101&&pendingCamera!=null){
   PermissionRequest r=pendingCamera;pendingCamera=null;
   if(open()&&grants.length==1&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED)r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
   else r.deny();
  }
 }
 @Override protected void onStop(){
  background=true;lock();
  SyncJob.editing=true;SyncJob.visible=false;
  final long epoch=++SyncJob.generation;
  view.evaluateJavascript("Boolean(document.body.dataset.dirty||window.arkDraft?.())",state->{
   if(!background||SyncJob.generation!=epoch)return;
   SyncJob.editing=!"false".equals(state);
   if(!SyncJob.editing)SyncJob.schedule(this,true);
  });
  super.onStop();
 }
 @Override protected void onStart(){
  super.onStart();background=false;SyncJob.visible=true;SyncJob.generation++;
  SyncJob.schedule(this,false);
  queue.execute(()->{
   synchronized(SyncJob.gate){
    SharedPreferences prefs=getSharedPreferences("link",0);
    if(prefs.getBoolean("refresh",false)){
     prefs.edit().remove("refresh").apply();
     view.post(()->{if(!isDestroyed()&&HOME.equals(view.getUrl())){session="";view.reload();}});
    }
   }
  });
 }
 @Override protected void onDestroy(){network.shutdownNow();queue.execute(()->db.close());queue.shutdown();view.destroy();super.onDestroy();}
 @Override public void onBackPressed(){back();}
 private void back(){if(!open())moveTaskToBack(true);else deliver("{\"id\":-5}");}
 private final class Bridge{
  @JavascriptInterface public void send(String s){
   try{
    JSONObject msg=new JSONObject(s);String op=msg.getString("op");
    (op.startsWith("sync")&&!op.equals("syncApply")&&!op.equals("syncBase")&&!op.equals("syncReset")?network:queue).execute(()->{
     JSONObject reply=new JSONObject();
     try{
      reply.put("id",msg.getInt("id"));
      Object result=handle(op,msg.opt("data"));
      if(!open()&&!op.equals("configured")&&!op.equals("lock"))throw new IOException("Unlock the app to continue.");
      reply.put("value",result);
     }catch(Exception ex){try{reply.put("error",ex.getMessage()==null?"Operation failed":ex.getMessage());}catch(Exception ignored){}}
     deliver(reply.toString());
    });
   }catch(Exception ignored){}
  }
 }
 private byte[] derive(String pin,byte[] salt)throws Exception{
  if(!pin.matches("[0-9]{4}"))throw new IOException("Enter four digits.");
  PBEKeySpec spec=new PBEKeySpec(pin.toCharArray(),salt,210000,256);
  try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}finally{spec.clearPassword();}
 }
 private void setPin(String pin)throws Exception{
  byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
  if(!access.edit().putString("salt",Base64.getEncoder().encodeToString(salt)).putString("hash",Base64.getEncoder().encodeToString(derive(pin,salt))).commit())throw new IOException("PIN could not be saved.");
 }
 private void verify(String pin)throws Exception{
  long wait=access.getLong("retry",0)-System.currentTimeMillis();
  if(wait>0)throw new IOException("Try again in "+(wait/1000+1)+" seconds.");
  if(!MessageDigest.isEqual(derive(pin,Base64.getDecoder().decode(access.getString("salt",""))),Base64.getDecoder().decode(access.getString("hash","")))){
   int n=access.getInt("tries",0)+1;access.edit().putInt("tries",n).putLong("retry",System.currentTimeMillis()+(n<5?0:Math.min(900000,30000L<<Math.min(5,n-5)))).commit();throw new IOException("Incorrect PIN.");
  }
  access.edit().remove("tries").remove("retry").commit();
 }
 private JSONArray rows(String sql,String...params)throws Exception{
  JSONArray rows=new JSONArray();try(Cursor c=db.rawQuery(sql,params)){while(c.moveToNext())rows.put(c.getString(0));}return rows;
 }
 private static void put(SQLiteDatabase db,String table,JSONObject obj)throws Exception{
  String value=obj.toString(),id=obj.getString("id");
  if(value.getBytes(StandardCharsets.UTF_8).length>1500000)throw new IOException("Individual records must fit within 1.5 MB on Android.");
  db.execSQL("INSERT OR REPLACE INTO "+table+" VALUES(?,?)",new Object[]{id,value});
 }
 static void persist(SQLiteDatabase db,JSONArray changes,JSONArray baseline)throws Exception{
  db.beginTransaction();
  try{
   for(int j=0;j<changes.length();j++){
    JSONObject item=changes.getJSONObject(j);String id=item.getString("id");
    if("delete".equals(item.getString("kind"))){
     db.delete("items","id=?",new String[]{id});db.delete("revisions","id=?",new String[]{id});continue;
    }
    if(!id.equals("timer")&&!id.equals("prefs")){
     db.execSQL("INSERT INTO revisions(id,data) SELECT id,data FROM items WHERE id=?",new Object[]{id});
     db.execSQL("DELETE FROM revisions WHERE id=? AND seq NOT IN (SELECT seq FROM revisions WHERE id=? ORDER BY seq DESC LIMIT 25)",new Object[]{id,id});
    }
    put(db,"items",item);
   }
   if(baseline!=null){
    db.delete("baseline",null,null);
    for(int j=0;j<baseline.length();j++)put(db,"baseline",baseline.getJSONObject(j));
   }
   db.setTransactionSuccessful();
  }finally{db.endTransaction();}
 }
 private Object handle(String op,Object data)throws Exception{
  if(op.equals("configured"))return access.contains("hash");
  if(op.equals("lock")){lock();return true;}
  if(op.equals("setupPin")||op.equals("unlock")){
   if(op.equals("setupPin")){if(access.contains("hash"))throw new IOException("PIN already exists.");setPin((String)data);}else verify((String)data);
   if(background)throw new IOException("Please reopen ARK OS.");
   String day=today(),stamp=Instant.now().toString();
   db.execSQL("INSERT OR IGNORE INTO logins VALUES(?,?,?,0)",new Object[]{day,stamp,stamp});
   db.execSQL("UPDATE logins SET last=?,count=count+1 WHERE day=?",new Object[]{stamp,day});session=day;return day;
  }
  if(!open()){lock();throw new IOException("Unlock ARK OS.");}
  switch(op){
   case "minimize":runOnUiThread(()->moveTaskToBack(true));return true;
   case "changePin":JSONObject pin=(JSONObject)data;verify(pin.getString("old"));setPin(pin.getString("pin"));return true;
   case "logins":JSONArray a=new JSONArray();try(Cursor c=db.rawQuery("SELECT * FROM logins ORDER BY day DESC",null)){while(c.moveToNext())a.put(new JSONObject().put("day",c.getString(0)).put("first",c.getString(1)).put("last",c.getString(2)).put("count",c.getInt(3)));}return a;
   case "all":return rows("SELECT data FROM items ORDER BY rowid DESC");
   case "export":return rows("SELECT data FROM items WHERE id NOT IN ('prefs','timer')");
   case "document":return rows("SELECT data FROM items WHERE id=?",(String)data);
   case "history":return rows("SELECT data FROM revisions WHERE id=? ORDER BY seq DESC LIMIT 25",(String)data);
   case "search":return rows("SELECT id FROM items WHERE instr(lower(data),lower(?))>0 LIMIT 150",(String)data);
   case "save":persist(db,(JSONArray)data,null);return true;
   case "syncReset":db.delete("baseline",null,null);return true;
   case "syncBase":return rows("SELECT data FROM baseline");
   case "syncApply":JSONObject apply=(JSONObject)data;persist(db,apply.getJSONArray("rows"),apply.getJSONArray("base"));if(apply.has("cloud"))CloudFolder.applied(getSharedPreferences("link",0),apply.optString("etag",null),apply.optBoolean("conflicts"));getSharedPreferences("link",0).edit().remove("syncError").putString("last",Instant.now().toString()).apply();return true;
   default:if(op.startsWith("sync")){JSONObject result=link.run(op,(JSONObject)data);if(op.startsWith("syncCloud")||op.equals("syncPair")||op.equals("syncRevoke")||op.equals("syncBackground"))SyncJob.reset(this);return result;}throw new IOException("This tool is available on Windows.");
  }
 }
}
