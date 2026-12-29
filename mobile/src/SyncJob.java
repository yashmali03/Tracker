package com.yashmali.arkos;

import android.app.job.*;
import android.content.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.*;
import android.os.*;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

// Only saved planner rows cross the network. The normal foreground resolver
// handles conflicts when the user next opens Devices.
public final class SyncJob extends JobService {
 static final int RECURRING=48721, EXIT=48722;
 static final Object gate=new Object();
 static volatile boolean visible=false;
 static volatile boolean editing=false;
 static volatile long generation=0;
 static final ExecutorService worker=Executors.newSingleThreadExecutor();
 private final Map<Integer,Future<?>> jobs=new HashMap<>();

 static boolean enabled(SharedPreferences p){return p.contains("secret")&&p.getBoolean("auto",true);}
 static void reset(Context ctx){
  JobScheduler scheduler=ctx.getSystemService(JobScheduler.class);
  scheduler.cancel(RECURRING);scheduler.cancel(EXIT);schedule(ctx,false);
 }
 static void schedule(Context ctx,boolean soon){
  SharedPreferences prefs=ctx.getSharedPreferences("link",0);
  JobScheduler scheduler=ctx.getSystemService(JobScheduler.class);
  if(!enabled(prefs)){scheduler.cancel(RECURRING);scheduler.cancel(EXIT);return;}
  if(prefs.getBoolean("reschedule",false)){
   prefs.edit().remove("reschedule").apply();
   scheduler.cancel(RECURRING);scheduler.cancel(EXIT);
   if(soon)schedule(ctx,false);
  }
  int id=soon?EXIT:RECURRING;
  if(scheduler.getPendingJob(id)!=null)return;
  JobInfo.Builder job=new JobInfo.Builder(id,new ComponentName(ctx,SyncJob.class))
    .setRequiredNetwork(prefs.contains("folder")?new NetworkRequest.Builder().addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build():new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build())
    .setBackoffCriteria(60000,JobInfo.BACKOFF_POLICY_EXPONENTIAL);
  if(soon)job.setMinimumLatency(5000);
  else job.setPeriodic(15*60*1000L).setPersisted(true);
  try{
   if(scheduler.schedule(job.build())!=JobScheduler.RESULT_SUCCESS)throw new IllegalStateException();
  }catch(RuntimeException e){prefs.edit().putString("syncError","Android could not schedule background sync. Check battery settings.").apply();}
 }
 @Override public boolean onStartJob(JobParameters params){
  if(visible||editing)return false;
  final long stamp=generation;
  int id=params.getJobId();
  jobs.put(id,worker.submit(()->{
   SharedPreferences prefs=getSharedPreferences("link",0);
   try{exchange(prefs,stamp);}
   catch(Exception ex){
    if(eligible(prefs,stamp)){
     prefs.edit().putString("syncError",prefs.contains("folder")?"Check your internet connection and sync folder.":"Last background sync did not finish. Check Wi-Fi and open the PC tray app.").apply();
    }
   }
   new Handler(Looper.getMainLooper()).post(()->{if(jobs.remove(id)!=null)jobFinished(params,false);if(prefs.getBoolean("reschedule",false))schedule(this,false);});
  }));
  return true;
 }
 @Override public boolean onStopJob(JobParameters params){
  Future<?> running=jobs.remove(params.getJobId());
  if(running!=null)running.cancel(true);
  return false;
 }
 private static boolean eligible(SharedPreferences p,long stamp){
  return !visible&&!editing&&generation==stamp&&enabled(p)&&!Thread.currentThread().isInterrupted();
 }
 static Map<String,JSONObject> load(SQLiteDatabase db,String table)throws Exception{
  Map<String,JSONObject> result=new LinkedHashMap<>();
  try(Cursor c=db.rawQuery("SELECT id,data FROM "+table+" WHERE id NOT IN ('prefs','timer')",null)){
   while(c.moveToNext())result.put(c.getString(0),new JSONObject(c.getString(1)));
  }
  return result;
 }
 void exchange(SharedPreferences prefs,long stamp)throws Exception{
  if(!eligible(prefs,stamp))return;
  try(SQLiteDatabase db=SQLiteDatabase.openDatabase(getDatabasePath("planner.db").getPath(),null,SQLiteDatabase.OPEN_READWRITE)){
   Map<String,JSONObject> local=load(db,"items"),prior=load(db,"baseline");
   JSONArray changes=new JSONArray();
   for(String id:local.keySet()){
    JSONObject row=local.get(id),old=prior.get(id);
    if(old==null||!old.toString().equals(row.toString()))changes.put(new JSONObject().put("row",row).put("base",old));
   }
   if(!eligible(prefs,stamp))return;
   JSONObject result=new Link(prefs).run("syncSend",new JSONObject().put("changes",changes));
   if(result.optBoolean("pending")||result.optBoolean("unchanged")){
    prefs.edit().remove("syncError").apply();return;
   }
   JSONArray remote=result.getJSONArray("rows"),conflicts=result.getJSONArray("conflicts");
   Set<String> keep=new HashSet<>(),seen=new HashSet<>();
   for(int i=0;i<conflicts.length();i++)keep.add(conflicts.getString(i));
   JSONArray updates=new JSONArray(),baseline=new JSONArray();
   for(int i=0;i<remote.length();i++){
    JSONObject row=remote.getJSONObject(i);
    String id=row.getString("id");
    if(id.isEmpty()||id.equals("prefs")||id.equals("timer")||!seen.add(id)||row.getString("kind").equals("delete"))throw new JSONException("Invalid desktop snapshot");
    if(keep.contains(id))continue;
    baseline.put(row);
    if(!local.containsKey(id)||!row.toString().equals(local.get(id).toString()))updates.put(row);
   }
   for(String id:keep)if(prior.containsKey(id))baseline.put(prior.get(id));
   for(String id:prior.keySet()){
    if(!seen.contains(id)&&!keep.contains(id)&&local.containsKey(id)&&local.get(id).toString().equals(prior.get(id).toString()))
      updates.put(new JSONObject().put("id",id).put("kind","delete"));
   }
   if(!eligible(prefs,stamp))return;
   // Commit against the same activity generation and flag a refresh on return.
   synchronized(gate){
    if(!eligible(prefs,stamp))return;
    MainActivity.persist(db,updates,baseline);
    if(prefs.contains("folder"))CloudFolder.applied(prefs,result.optString("etag",null),!keep.isEmpty());
    prefs.edit().putString("last",Instant.now().toString())
      .putBoolean("refresh",prefs.getBoolean("refresh",false)||updates.length()>0)
      .putString("syncError",keep.isEmpty()?"":"Open Devices to resolve conflicting changes.").apply();
   }
  }
 }
}
