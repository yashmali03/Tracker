package com.yashmali.arkos;

import android.content.SharedPreferences;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.security.*;
import java.security.spec.MGF1ParameterSpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;
import javax.crypto.*;
import javax.crypto.spec.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;
import static java.nio.charset.StandardCharsets.UTF_8;

final class CloudFolder {
 private final JSONObject config;
 private final SecretKey key;
 private final SharedPreferences prefs;
 CloudFolder(JSONObject config, SharedPreferences prefs)throws Exception{
  this.config=config;this.prefs=prefs;
  key=new SecretKeySpec(Base64.decode(config.getString("key"),0),"AES");
 }
 private HttpsURLConnection open(String side)throws Exception{
  URL url=new URL(config.getString("url")+"ark-"+config.getString("id")+"-"+side+".bin");
  HttpsURLConnection conn=(HttpsURLConnection)url.openConnection();
  conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
  conn.setConnectTimeout(10000);conn.setReadTimeout(18000);
  if(config.optBoolean("relay"))conn.setRequestProperty("X-Ark-Access",config.getString("auth"));
  else conn.setRequestProperty("Authorization","Basic "+config.getString("auth"));
  conn.setRequestProperty("Cache-Control","no-cache");
  return conn;
 }
 static byte[] crypt(SecretKey key,byte[] data,String side,boolean encrypt)throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  if(encrypt){
   byte[] nonce=new byte[12];new SecureRandom().nextBytes(nonce);
   c.init(Cipher.ENCRYPT_MODE,key,new GCMParameterSpec(128,nonce));
   c.updateAAD(side.getBytes(UTF_8));
   byte[] packet=Arrays.copyOf(nonce,data.length+28);
   c.doFinal(data,0,data.length,packet,12);
   return packet;
  }
  if(data.length<28)throw new IOException("Incomplete sync file");
  c.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,data,0,12));
  c.updateAAD(side.getBytes(UTF_8));
  return c.doFinal(data,12,data.length-12);
 }
 private void put(JSONObject packet)throws Exception{
  byte[] plain=packet.toString().getBytes(UTF_8);
  if(plain.length>Link.LIMIT)throw new IOException("Changes exceed 12 MiB.");
  byte[] body=crypt(key,plain,"phone",true);
  HttpsURLConnection conn=open("phone");
  try{
   conn.setRequestMethod("PUT");conn.setDoOutput(true);
   conn.setRequestProperty("Content-Type","application/octet-stream");
   conn.setFixedLengthStreamingMode(body.length);
   try(OutputStream out=conn.getOutputStream()){out.write(body);}
   if(conn.getResponseCode()/100!=2)throw new IOException("Upload failed. Check the network and retry.");
  }finally{conn.disconnect();}
 }
 private JSONObject get(boolean conditional)throws Exception{return get(conditional,false);}
 private JSONObject get(boolean conditional,boolean pairing)throws Exception{
  HttpsURLConnection conn=open("desktop");
  try{
   if(conditional&&prefs.contains("etag"))conn.setRequestProperty("If-None-Match",prefs.getString("etag",""));
   if(conn.getResponseCode()==304&&conditional)return new JSONObject().put("unchanged",true);
   if(conn.getResponseCode()==404&&pairing)return null;
   if(conn.getResponseCode()==404&&config.optBoolean("relay"))throw new IOException("Waiting for the first desktop upload. Sync will retry automatically.");
   if(conn.getResponseCode()!=200)throw new IOException("Check internet sync on your PC.");
   ByteArrayOutputStream bytes=new ByteArrayOutputStream();
   try(InputStream in=conn.getInputStream()){
    byte[] buf=new byte[8192];int n;
    while((n=in.read(buf))!=-1){
     if(bytes.size()+n>Link.LIMIT+28)throw new IOException("Cloud file too large");
     bytes.write(buf,0,n);
    }
   }
   JSONObject result=new JSONObject(new String(crypt(key,bytes.toByteArray(),"desktop",false),UTF_8));
   return result.put("etag",conn.getHeaderField("ETag"));
  }finally{conn.disconnect();}
 }
 private static JSONObject credentials(byte[] bytes)throws Exception{
  if(bytes.length!=80)throw new IOException("Invalid QR code.");
  return new JSONObject().put("relay",true).put("url","https://ark-sync-ym03.sparklingdune4.chatgpt.site/v1/")
   .put("id",Link.hex(Arrays.copyOfRange(bytes,0,16)).toLowerCase(java.util.Locale.ROOT))
   .put("auth",Link.hex(Arrays.copyOfRange(bytes,16,48)))
   .put("key",Base64.encodeToString(Arrays.copyOfRange(bytes,48,80),Base64.NO_WRAP));
 }
 static byte[] wrap(byte[] publicKey,byte[] secret)throws Exception{
  PublicKey key=KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(publicKey));
  Cipher rsa=Cipher.getInstance("RSA/ECB/OAEPWithSHA-256AndMGF1Padding");
  rsa.init(Cipher.ENCRYPT_MODE,key,new OAEPParameterSpec("SHA-256","MGF1",MGF1ParameterSpec.SHA256,PSource.PSpecified.DEFAULT));
  return rsa.doFinal(secret);
 }
 static JSONObject pair(String code,SharedPreferences prefs)throws Exception{
  if(!code.matches("[A-Za-z0-9+/]{107}="))throw new IOException("Invalid ARK OS QR.");
  CloudFolder temp=new CloudFolder(credentials(Base64.decode(code,Base64.NO_WRAP)),prefs);
  JSONObject offer=temp.get(false,true);
  if(offer==null||offer.getLong("expires")<=System.currentTimeMillis()/1000)
   throw new IOException("QR expired or used. Generate a new one on the PC.");
  byte[] secret=new byte[80];new SecureRandom().nextBytes(secret);
  JSONObject config=credentials(secret);
  CloudFolder permanent=new CloudFolder(config,prefs);
  byte[] claim=wrap(Base64.decode(offer.getString("publicKey"),Base64.NO_WRAP),secret);
  temp.put(new JSONObject().put("claim",Base64.encodeToString(claim,Base64.NO_WRAP)));
  // A scan only succeeds after the PC has opened this phone's claim and
  // returned an authenticated snapshot under the new, independent keys.
  for(int i=0;i<25;i++){
   Thread.sleep(1200);
   JSONObject snapshot=permanent.get(false,true);
   if(snapshot!=null&&snapshot.has("rows")&&snapshot.has("ack"))return config;
  }
  throw new IOException("No desktop response. Keep the PC online and unlocked. If it shows a pair, revoke it before scanning again.");
 }
 JSONObject exchange(JSONArray changes)throws Exception{
  long seq=prefs.getLong("seq",0);
  String digest=Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(changes.toString().getBytes(UTF_8)),2);
  boolean pending=prefs.getBoolean("pending",false);
  if((pending||changes.length()>0)&&!digest.equals(prefs.getString("sent",""))){
   seq=Math.max(seq+1,System.currentTimeMillis());
   put(new JSONObject().put("seq",seq).put("changes",changes));
   if(!prefs.edit().putLong("seq",seq).putString("sent",digest).putBoolean("pending",true).commit())
    throw new IOException("Cannot save delivery state");
   return new JSONObject().put("pending",true);
  }
  JSONObject result=get(changes.length()==0||pending);
  if(pending&&result.optBoolean("unchanged"))return new JSONObject().put("pending",true);
  if(result.optBoolean("unchanged"))return result;
  if(result.getLong("ack")<seq){
   if(pending)prefs.edit().putString("etag",result.optString("etag",null)).apply();
   return new JSONObject().put("pending",true);
  }
  if(result.getLong("ack")>seq)throw new IOException("Reconnect internet sync on both devices.");
  return result;
 }
 static void applied(SharedPreferences prefs,String etag,boolean conflicts){
  SharedPreferences.Editor edit=prefs.edit().putBoolean("pending",false);
  if(!conflicts)edit.remove("sent").putString("etag",etag);
  else edit.remove("etag");
  edit.apply();
 }
}
