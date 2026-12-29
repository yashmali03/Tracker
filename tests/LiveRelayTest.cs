static class MobileSync { public const int Limit=12*1024*1024; }
public static class LiveRelayTest {
 public static async Task Run(){
  var cfg=CloudFolder.Relay();
  var client=new CloudFolder(cfg);
  using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(60));
  var ct=timeout.Token;
  try{
   await client.Put("desktop",new JsonObject{["ack"]=0,["rows"]=new JsonArray()},ct);
   await client.Put("phone",new JsonObject{["seq"]=1,["changes"]=new JsonArray("sample")},ct);
   var packet=await client.Get("phone",ct);
   if((long)packet!["seq"]! != 1 || (string)packet["changes"]![0]! != "sample")throw new Exception("Update mismatch");
   var old=await client.Get("desktop",ct);
   if(await client.Get("desktop",ct,(string)old!["etag"]!)!=null)throw new Exception("Unexpected repeat transfer");
   await client.Put("desktop",new JsonObject{["ack"]=1,["rows"]=new JsonArray("sample")},ct);
   var result=await client.Get("desktop",ct,(string)old!["etag"]!);
   if((long)result!["ack"]! != 1)throw new Exception("Missing receipt");
   var other=cfg.DeepClone();
   other["auth"]=CloudFolder.Relay()["auth"]!.DeepClone();
   if(await new CloudFolder(other).Get("phone",ct)!=null)throw new Exception("Unexpected cross-device read");
  }finally{
   await client.ClearRelay(CancellationToken.None);
  }
  if(await client.Get("phone",ct)!=null||await client.Get("desktop",ct)!=null)throw new Exception("Relay deletion failed");
 }
}
