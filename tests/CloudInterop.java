package com.yashmali.arkos;
import javax.crypto.spec.SecretKeySpec;
import java.util.Base64;
import static java.nio.charset.StandardCharsets.UTF_8;

// Run on a JVM with the Android classes and platform jar on the classpath.
public class CloudInterop {
 public static void main(String[] args)throws Exception{
  if(args.length==2){
   System.out.print(Base64.getEncoder().encodeToString(CloudFolder.wrap(Base64.getDecoder().decode(args[0]),new byte[80])));
   return;
  }
  var key=new SecretKeySpec(new byte[32],"AES");
  var packet=Base64.getDecoder().decode(args[0]);
  byte[] data=CloudFolder.crypt(key,packet,"desktop",false);
  if(!"ARK test".equals(new String(data,UTF_8)))throw new AssertionError();
  System.out.print(Base64.getEncoder().encodeToString(CloudFolder.crypt(key,data,"phone",true)));
 }
}
