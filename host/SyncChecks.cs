using System.Buffers.Binary;
using System.Net;
using System.Net.Http;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;

static class SyncChecks
{
    sealed class FolderMock:HttpMessageHandler{
        public System.Collections.Concurrent.ConcurrentDictionary<string,byte[]> files=new();
        public int writes;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken ct){
            var name=req.RequestUri!.AbsolutePath;
            if(req.Method==HttpMethod.Delete&&req.Headers.Contains("X-Ark-Access")){
                files.TryRemove(name,out _);files.TryRemove(name.Replace("desktop.bin","phone.bin"),out _);
                return new HttpResponseMessage(HttpStatusCode.NoContent);
            }
            if(!req.Headers.Contains("X-Ark-Access")&&req.Headers.Authorization?.Scheme!="Basic")throw new Exception("Missing credentials");
            if(req.Method==HttpMethod.Put){
                files[name]=await req.Content!.ReadAsByteArrayAsync(ct);
                writes++;
                return new HttpResponseMessage(HttpStatusCode.Created);
            }
            return files.TryGetValue(name,out var data)?new HttpResponseMessage(HttpStatusCode.OK){Content=new ByteArrayContent(data)}:new HttpResponseMessage(HttpStatusCode.NotFound);
        }
    }
    static async Task RemotePairChecks(MobileSync service,HttpClient? client){
        JsonNode Info()=>JsonSerializer.SerializeToNode(service.Command("syncInfo",null))!;
        async Task Wait(Func<Task<bool>> predicate){
            for(int i=0;i<60;i++){
                if(await predicate())return;
                await Task.Delay(client==null?500:75);
            }
            throw new Exception("Remote invitation timed out");
        }
        async Task<CloudFolder> Open(){
            var status=JsonSerializer.SerializeToNode(await service.Invite())!;
            var bytes=Convert.FromBase64String((string)status["invitation"]!);
            return new CloudFolder(CloudFolder.FromSecret(bytes),client);
        }
        if(client!=null){
            service.InvitationLifetime=TimeSpan.FromMilliseconds(200);
            var expired=await Open();
            await Wait(async ()=>await expired.Get("desktop",default)==null);
            if(Info()["invitation"]!.GetValue<string>()!=""||Info()["device"]!.GetValue<string>()!="")throw new Exception("Expiry failed");
            service.InvitationLifetime=TimeSpan.FromMinutes(5);
            var cancelled=await Open();
            service.Command("syncPause",null);
            await Wait(async ()=>await cancelled.Get("desktop",default)==null);
        }
        var mailbox=await Open();
        try{
            var offer=await mailbox.Get("desktop",default);
            using var rsa=RSA.Create();
            rsa.ImportSubjectPublicKeyInfo(Convert.FromBase64String((string)offer!["publicKey"]!),out _);
            var raw=RandomNumberGenerator.GetBytes(80);
            var phone=new CloudFolder(CloudFolder.FromSecret(raw),client);
            var claim=new JsonObject{["claim"]=Convert.ToBase64String(rsa.Encrypt(raw,RSAEncryptionPadding.OaepSHA256))};
            await mailbox.Put("phone",claim,default);
            await Wait(async ()=> (await phone.Get("desktop",default))?["rows"]!=null);
            if(!(bool)Info()["remotePair"]!||Info()["invitation"]!.GetValue<string>()!=""||Info()["host"]!.GetValue<string>()!="relay")throw new Exception("Unexpected remote state");
            await Wait(async ()=>await mailbox.Get("desktop",default)==null);
            service.Stop();service.Resume();
            if(!service.PairedAndRunning)throw new Exception("Remote resume failed");
            await service.Disconnect("syncRevoke");
            if(client!=null){
                var other=await Open();
                await other.Put("phone",claim,default);
                await Wait(()=>Task.FromResult(Info()["invitation"]!.GetValue<string>()==""));
                if(Info()["device"]!.GetValue<string>()!="")throw new Exception("Replayed claim accepted");
            }
        }finally{
            if(Info()["device"]!.GetValue<string>()!="")await service.Disconnect("syncRevoke");
            await mailbox.ClearRelay(default);
        }
    }
    public static async Task Isolated(string path){
        MobileSync? service=null;
        void Respond(string s){
            var msg=JsonNode.Parse(s)!["value"]!;
            var result=new JsonObject{["conflicts"]=new JsonArray(),["rows"]=new JsonArray(new JsonObject{["id"]="sync-test"})};
            service!.Command("syncReply",new JsonObject{["id"]=(string)msg["id"]!,["result"]=result});
        }
        using (service=new MobileSync(path,()=>true,Respond,true))await Run(service);
    }
    public static async Task Run(MobileSync service,Action? background=null)
    {
        const string ip="127.0.0.1";
        var pair=JsonSerializer.SerializeToNode(service.Command("syncPair",ip))!;
        var code=((string)pair["code"]!).Split('-');
        var token=Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        async Task<JsonNode> Send(object request)
        {
            using var timeout=new CancellationTokenSource(15000);
            var ct=timeout.Token;
            using var tcp=new TcpClient();
            var info=JsonSerializer.SerializeToNode(service.Command("syncInfo",null))!;
            await tcp.ConnectAsync(IPAddress.Loopback,(int)info["port"]!,ct);
            using var stream=new SslStream(tcp.GetStream(),false,(_,c,_,_)=>c!=null&&c.GetCertHashString(HashAlgorithmName.SHA256).StartsWith(code[0],StringComparison.Ordinal));
            await stream.AuthenticateAsClientAsync(new SslClientAuthenticationOptions{TargetHost=ip},ct);
            var data=JsonSerializer.SerializeToUtf8Bytes(request);var size=new byte[4];
            BinaryPrimitives.WriteInt32BigEndian(size,data.Length);
            await stream.WriteAsync(size,ct);await stream.WriteAsync(data,ct);
            await stream.ReadExactlyAsync(size,ct);
            data=new byte[BinaryPrimitives.ReadInt32BigEndian(size)];
            await stream.ReadExactlyAsync(data,ct);
            return JsonNode.Parse(data)!;
        }
        if((await Send(new{token,code="wrong"}))["error"]==null)throw new Exception("Incorrect pairing code accepted");
        if((await Send(new{token,code=code[1],name="Android QA"}))["paired"]?.GetValue<bool>()!=true)throw new Exception("Pair failed");
        if((await Send(new{token,code=code[1]}))["error"]==null)throw new Exception("Code replay");
        if((await Send(new{token=new string('0',64),changes=Array.Empty<int>()}))["error"]==null)throw new Exception("Unauthorized access");
        service.Stop();service.Resume();
        if(!service.PairedAndRunning)throw new Exception("Pairing did not survive reconnect");
        background?.Invoke();
        var row=new{id="sync-test",title="From phone",kind="Task",created="2026-01-01T10:00:00Z",updated="2026-01-01T10:00:00Z"};
        var sent=await Send(new{token,changes=new[]{new{row}}});
        if(sent["rows"]==null)throw new Exception("Exchange failed "+sent["error"]);
        var pull=await Send(new{token,changes=Array.Empty<int>()});
        if(pull["rows"]!.AsArray().Count(i=>(string?)i!["id"]=="sync-test")!=1)throw new Exception("Push and pull mismatch");
        if(pull["rows"]!.AsArray().Any(i=>(string?)i!["id"] is "prefs" or "timer"))throw new Exception("Local state in response");
        var mock=new FolderMock();
        using var client=new HttpClient(mock);
        service.TestTransport=client;
        var form=JsonSerializer.SerializeToNode(new{url="https://mock.invalid/ark/",user="example",password="qa"});
        if(!(bool)await service.Internet("syncCloudSetup",form))throw new Exception("Setup failed");
        var credentials=(await Send(new{token,cloud=true}))["folder"]!;
        var folder=new CloudFolder(credentials,client);
        var first=await folder.Get("desktop",default);
        if((long)first!["ack"]! != 0)throw new Exception("Initial snapshot missing");
        service.Stop();
        await folder.Put("phone",JsonSerializer.SerializeToNode(new{seq=42,changes=new[]{new{row}}})!,default);
        if((bool)await service.Internet("syncCloudTick",null))throw new Exception("Synced while stopped");
        service.Resume();
        if(!(bool)await service.Internet("syncCloudTick",null))throw new Exception("Catch up failed");
        var nextSnapshot=await folder.Get("desktop",default);
        if((long)nextSnapshot!["ack"]! !=42)throw new Exception("Delivery not acknowledged");
        var count=mock.writes;
        if(!(bool)await service.Internet("syncCloudTick",null)||mock.writes!=count)throw new Exception("Duplicate snapshot upload");
        var packet=mock.files.Single(x=>x.Key.EndsWith("phone.bin")).Value;
        if(System.Text.Encoding.UTF8.GetString(packet).Contains("From phone"))throw new Exception("Plaintext record in storage");
        packet[^1]^=1;
        if((bool)await service.Internet("syncCloudTick",null))throw new Exception("Corrupt packet accepted");
        service.Command("syncCloudOff",null);
        if((await Send(new{token,cloud=true}))["folder"]!=null)throw new Exception("Credentials retained");
        service.Command("syncRevoke",null);
        service.Command("syncPair",ip);
        if((await SendAfterRevocation())["error"]==null)throw new Exception("Revoked token accepted");
        service.Command("syncRevoke",null);
        var automatic=JsonSerializer.SerializeToNode(service.Command("syncPairAnywhere",ip))!;
        code=((string)automatic["code"]!).Split('-');
        var connected=await Send(new{token,code=code[1],relay=true,name="QR test"});
        if(connected["folder"]?["relay"]?.GetValue<bool>()!=true)throw new Exception("QR relay not configured");
        var relay=new CloudFolder(connected["folder"]!,client);
        for(var attempt=0;attempt<100&&await relay.Get("desktop",default)==null;attempt++)await Task.Delay(50);
        if(await relay.Get("desktop",default)==null)throw new Exception("Automatic snapshot not published");
        service.Stop();
        await relay.Put("phone",JsonSerializer.SerializeToNode(new{seq=97,changes=new[]{new{row}}})!,default);
        service.Resume();
        if(!(bool)await service.Internet("syncCloudTick",null)||(long)(await relay.Get("desktop",default))!["ack"]! !=97)throw new Exception("Automatic relay catch-up failed");
        await service.Disconnect("syncRevoke");
        if(await relay.Get("desktop",default)!=null||await relay.Get("phone",default)!=null)throw new Exception("Relay cleanup failed");
        if(!mock.files.Keys.Any(k=>k.StartsWith("/ark/")))throw new Exception("Unrelated WebDAV storage removed");
        await RemotePairChecks(service,client);
        if(background==null&&Environment.GetEnvironmentVariable("ARK_TEST_LIVE_INVITE")=="1"){
            service.TestTransport=null;
            await RemotePairChecks(service,null);
        }
        async Task<JsonNode> SendAfterRevocation(){
            var next=JsonSerializer.SerializeToNode(service.Command("syncInfo",null))!;
            code=((string)next["code"]!).Split('-');
            return await Send(new{token,changes=Array.Empty<int>()});
        }
    }
}
