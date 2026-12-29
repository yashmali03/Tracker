package com.yashmali.arkos;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.*;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.cert.*;
import java.util.Locale;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.*;
import org.json.*;

final class Link {
 static final String ALIAS="ark.link.v1";
 static final int LIMIT=12*1024*1024;
 private final SharedPreferences prefs;
 Link(SharedPreferences p){prefs=p;}
 private SecretKey key() throws Exception {
  KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
  if(ks.containsAlias(ALIAS))return (SecretKey)ks.getKey(ALIAS,null);
  KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
  return gen.generateKey();
 }
 static String hex(byte[] bytes){
  StringBuilder text=new StringBuilder();
  for(byte b:bytes)text.append(String.format(Locale.ROOT,"%02X",b&255));return text.toString();
 }
 private String token()throws Exception{
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs.getString("iv",""),0)));
  return hex(c.doFinal(Base64.decode(prefs.getString("secret",""),0)));
 }
 static InetAddress privateHost(String host)throws Exception{
  if(!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}"))throw new IOException("Enter the PC IPv4 address.");
  InetAddress ip=InetAddress.getByName(host);
  if(!ip.isSiteLocalAddress()||!host.equals(ip.getHostAddress()))throw new IOException("Use the private Wi-Fi address shown on your PC.");
  return ip;
 }
 JSONObject info()throws Exception{
  return new JSONObject().put("remotePair","relay".equals(prefs.getString("host",""))).put("relay",prefs.getBoolean("relay",false)).put("cloud",prefs.contains("folder")).put("pending",prefs.getBoolean("pending",false)).put("background",SyncJob.enabled(prefs)).put("syncError",prefs.getString("syncError","")).put("device",prefs.contains("secret")?"ARK OS desktop":"").put("host",prefs.getString("host","")).put("last",prefs.getString("last",""));
 }
 private void saveFolder(SharedPreferences.Editor edit,JSONObject folder)throws Exception{
    Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
    byte[] encrypted=c.doFinal(folder.toString().getBytes(StandardCharsets.UTF_8));
    edit.putBoolean("relay",folder.optBoolean("relay")).putString("folder",Base64.encodeToString(encrypted,2)).putString("folderIV",Base64.encodeToString(c.getIV(),2)).putLong("seq",folder.optLong("seq"));
 }
 JSONObject run(String op,JSONObject data)throws Exception{
  if(op.equals("syncInfo"))return info();
  if(op.equals("syncCloudOff")||op.equals("syncCloudJoin")){
   SharedPreferences.Editor edit=prefs.edit().putBoolean("localOnly",op.equals("syncCloudOff")).remove("relay").remove("folder").remove("folderIV").remove("pending").remove("seq").remove("etag").remove("sent").remove("syncError");
   if(op.equals("syncCloudJoin")){
    JSONObject result=exchange(prefs.getString("host",""),prefs.getString("pin",""),new JSONObject().put("token",token()).put("cloud",true));
    saveFolder(edit,result.getJSONObject("folder"));
   }
   if(!edit.commit())throw new IOException("Unable to save sync settings.");
   return info();
  }
  if(op.equals("syncBackground")){prefs.edit().putBoolean("auto",!SyncJob.enabled(prefs)).remove("syncError").apply();return info();}
  if(op.equals("syncRevoke")){if(!prefs.edit().clear().commit())throw new IOException("Disconnect failed");return info();}
  if(op.equals("syncStart")){
   String host=data.getString("host").trim();privateHost(host);
   if(!prefs.edit().putString("host",host).commit())throw new IOException("Address update failed");return info();
  }
  if(op.equals("syncPair")&&"relay".equals(data.optString("host"))){
   if(prefs.contains("secret"))throw new IOException("Disconnect your existing device first.");
   JSONObject folder=CloudFolder.pair(data.getString("code"),prefs);
   SharedPreferences.Editor edit=prefs.edit().clear().putString("host","relay").putString("secret","relay");
   saveFolder(edit,folder);
   if(!edit.commit())throw new IOException("Could not save pairing. Revoke it on the PC and retry.");
   return info();
  }
  if(op.equals("syncPair")){
   String code=data.getString("code").replaceAll("[\\s-]","").toUpperCase(Locale.ROOT);
   if(!code.matches("[A-F0-9]{20}[0-9]{8}"))throw new IOException("Enter the full code from your PC.");
   String host=data.getString("host").trim();byte[] token=new byte[32];new SecureRandom().nextBytes(token);
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());
   byte[] secret=c.doFinal(token);
   JSONObject result=exchange(host,code.substring(0,20),new JSONObject().put("code",code.substring(20)).put("relay",true).put("name",Build.MODEL).put("token",hex(token)));
   if(!result.getBoolean("paired"))throw new IOException("Pairing failed");
   SharedPreferences.Editor save=prefs.edit();
   if(result.has("folder"))saveFolder(save,result.getJSONObject("folder"));
   if(!save.putString("host",host).putString("pin",result.getString("pin")).putString("secret",Base64.encodeToString(secret,2)).putString("iv",Base64.encodeToString(c.getIV(),2)).commit())throw new IOException("Could not save pairing. Revoke on PC and retry.");
   return info();
  }
  if(!op.equals("syncSend")||!prefs.contains("secret"))throw new IOException("Pair this phone first.");
  if(prefs.contains("folder")){
   Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
   c.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs.getString("folderIV",""),0)));
   JSONObject config=new JSONObject(new String(c.doFinal(Base64.decode(prefs.getString("folder",""),0)),StandardCharsets.UTF_8));
   return new CloudFolder(config,prefs).exchange(data.getJSONArray("changes"));
  }
  JSONObject result=exchange(prefs.getString("host",""),prefs.getString("pin",""),new JSONObject().put("token",token()).put("relay",!prefs.getBoolean("localOnly",false)).put("changes",data.getJSONArray("changes")));
  if(result.has("folder")){
   SharedPreferences.Editor edit=prefs.edit().putBoolean("reschedule",true);
   saveFolder(edit,result.getJSONObject("folder"));
   if(!edit.commit())throw new IOException("Could not enable sync.");
   return run("syncSend",data);
  }
  return result;
 }
 static JSONObject exchange(String host,final String pin,JSONObject payload)throws Exception{
  if(pin.length()!=20&&pin.length()!=64)throw new IOException("Invalid desktop identity");
  byte[] bytes=payload.toString().getBytes(StandardCharsets.UTF_8);
  if(bytes.length>LIMIT)throw new IOException("Changes exceed the 12 MiB limit.");
  final String[] identity=new String[1];
  SSLContext context=SSLContext.getInstance("TLS");
  context.init(null,new TrustManager[]{new X509TrustManager(){
   public X509Certificate[] getAcceptedIssuers(){return new X509Certificate[0];}
   public void checkClientTrusted(X509Certificate[] chain,String alg)throws CertificateException{throw new CertificateException();}
   public void checkServerTrusted(X509Certificate[] chain,String alg)throws CertificateException{
    if(chain.length==0)throw new CertificateException();
    chain[0].checkValidity();
    try{identity[0]=hex(MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded()));}
    catch(GeneralSecurityException e){throw new CertificateException(e);}
    if(!identity[0].startsWith(pin))throw new CertificateException("Desktop identity mismatch.");
   }
  }},null);
  try(SSLSocket s=(SSLSocket)context.getSocketFactory().createSocket()){
   s.connect(new InetSocketAddress(privateHost(host),48721),5500);s.setSoTimeout(35000);s.startHandshake();
   if(identity[0]==null)throw new IOException("Could not confirm desktop identity.");
   DataOutputStream out=new DataOutputStream(s.getOutputStream());out.writeInt(bytes.length);out.write(bytes);out.flush();
   DataInputStream in=new DataInputStream(s.getInputStream());int size=in.readInt();
   if(size<=0||size>LIMIT)throw new IOException("Invalid response size");
   byte[] response=new byte[size];in.readFully(response);
   JSONObject result=new JSONObject(new String(response,StandardCharsets.UTF_8));
   if(result.has("error"))throw new IOException(result.getString("error"));
   return result.put("pin",identity[0]);
  }catch(SSLHandshakeException e){throw new IOException("Check the pairing code, PC address and date on both devices.");}
  catch(ConnectException|SocketTimeoutException|NoRouteToHostException e){throw new IOException("PC unreachable. Check Wi-Fi, desktop unlock and firewall.");}
 }
}
