using System.Buffers.Binary;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

sealed partial class MobileSync : IDisposable
{
    public const int Port = 48721, Limit = 12 * 1024 * 1024;
    readonly string file;
    readonly Action<string> deliver;
    readonly Func<bool> unlocked;
    readonly bool test;
    internal System.Net.Http.HttpClient? TestTransport {get;set;}
    readonly object gate = new();
    readonly SemaphoreSlim slots = new(4);
    readonly Dictionary<string,TaskCompletionSource<JsonNode>> waiting = new();
    TcpListener? server;
    X509Certificate2? cert;
    string host = "", tokenHash = "", device = "", code = "", error = "", last = "";
    JsonNode? cloud;
    CancellationTokenSource session=new();
    bool cloudBusy,suspended,offerRelay,removing;
    bool RelayActive=>cloud?["relay"]?.GetValue<bool>()==true;
    string cloudError="", cloudLast="", published="";
    DateTime expires;
    int tries;
    public MobileSync(string root, Func<bool> unlocked, Action<string> deliver, bool test=false)
    {
        this.deliver=deliver; this.unlocked=unlocked; this.test=test;
        file=Path.Combine(root,"mobile.dat");
    }
    static bool Private(IPAddress a)
    {
        var b=a.GetAddressBytes();
        return b.Length==4 && (b[0]==10 || b[0]==192 && b[1]==168 || b[0]==172 && b[1]>=16 && b[1]<=31);
    }
    string[] Addresses()=>test?["127.0.0.1"]:NetworkInterface.GetAllNetworkInterfaces()
        .Where(n=>n.OperationalStatus==OperationalStatus.Up)
        .SelectMany(n=>n.GetIPProperties().UnicastAddresses)
        .Select(u=>u.Address).Where(Private).Select(a=>a.ToString()).Distinct().ToArray();
    void Load()
    {
        if(cert!=null)return;
        if(File.Exists(file)){
            var data=JsonNode.Parse(ProtectedData.Unprotect(File.ReadAllBytes(file),null,DataProtectionScope.CurrentUser))!;
            cert=X509CertificateLoader.LoadPkcs12(Convert.FromBase64String((string)data["pfx"]!),null,X509KeyStorageFlags.Exportable|X509KeyStorageFlags.UserKeySet);
            cloud=data["cloud"]?.DeepClone();host=(string)data["host"]!; device=(string)data["device"]!; tokenHash=(string)data["hash"]!;
        }else{
            using var key=RSA.Create(2048);
            var req=new CertificateRequest("CN=ARK OS local sync",key,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
            using var generated=req.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1),DateTimeOffset.UtcNow.AddYears(5));
            cert=X509CertificateLoader.LoadPkcs12(generated.Export(X509ContentType.Pfx),null,X509KeyStorageFlags.Exportable|X509KeyStorageFlags.UserKeySet);
        }
    }
    void Persist()
    {
        var raw=JsonSerializer.SerializeToUtf8Bytes(new {host,device,cloud,hash=tokenHash,pfx=Convert.ToBase64String(cert!.Export(X509ContentType.Pfx))});
        File.WriteAllBytes(file+".partial",ProtectedData.Protect(raw,null,DataProtectionScope.CurrentUser));
        File.Move(file+".partial",file,true);
    }
    void Start(string address){
        if(!Addresses().Contains(address))throw new InvalidOperationException("Select a private IPv4 address on your Wi-Fi network.");
        Load();
        if(server!=null && address==host)return;
        Stop();
        var listener=new TcpListener(IPAddress.Parse(address),test?0:Port);
        listener.Start(5); server=listener;suspended=false;host=address;error="";
        _=Task.Run(()=>Accept(listener));
    }
    public void Resume(){
        lock(gate)try{if(File.Exists(file)){Load();suspended=false;if(!RemoteOnly&&host!=""&&tokenHash!="")Start(host);}}catch(Exception){error="Cannot start sync. Check your network address or select it again.";}
    }
    public bool PairedAndRunning {get{lock(gate)return (server!=null||cloud!=null&&host!="")&&tokenHash!="";}}
    public void Stop(){
        lock(gate){
            session.Cancel();session.Dispose();session=new();suspended=true;server?.Stop();server=null;code=invitation="";
            foreach(var w in waiting.Values)w.TrySetCanceled();
            waiting.Clear();
        }
    }
    public object Command(string op,JsonNode? data){
        lock(gate){
            switch(op){
                case "syncReply":
                    if(waiting.Remove((string)data!["id"]!,out var w)) w.TrySetResult(data["result"]!.DeepClone());
                    return true;
                case "syncPairAnywhere":
                case "syncPair":
                    offerRelay=op=="syncPairAnywhere";
                    if(tokenHash!="")throw new InvalidOperationException("Disconnect the current phone before pairing another.");
                    Start(data!.GetValue<string>());
                    code=RandomNumberGenerator.GetInt32(10000000,100000000).ToString();
                    expires=DateTime.UtcNow.AddMinutes(5);tries=5;break;
                case "syncRelay":
                    if(cloud!=null||tokenHash==""||server==null||cloudBusy)throw new InvalidOperationException("Resume your paired connection first.");
                    cloud=CloudFolder.Relay();
                    try{Persist();}catch{cloud=null;throw;}
                    PublishSoon();break;
                case "syncStart": Load(); if(tokenHash=="")throw new InvalidOperationException("Pair your phone first.");
                    if(RemoteOnly){host="relay";suspended=false;PublishSoon();}
                    else Start(data!.GetValue<string>());
                    Persist();break;
                case "syncPause": Stop();host="";if(cert!=null)Persist();break;
                case "syncCloudOff": StopCloud();Persist();break;
                case "syncRevoke": StopCloud(); Stop();File.Delete(file);host=device=last=error=tokenHash="";cert?.Dispose();cert=null;break;
                case "syncInfo":break;
                default:throw new InvalidOperationException("Unknown sync operation");
            }
            if(code!=""&&DateTime.UtcNow>=expires){code="";if(tokenHash=="")Stop();}
            var pin=code==""?"":Convert.ToHexString(SHA256.HashData(cert!.RawData))[..20]+"-"+code;
            return new {addresses=Addresses(),host,device,code=pin,invitation,remotePair=RemoteOnly,cloud=cloud!=null,relay=RelayActive,cloudError,cloudLast,active=invitation!=""||server!=null||cloud!=null&&host!="",error=cloud==null?error:"",last,port=(server?.LocalEndpoint as IPEndPoint)?.Port??Port};
        }
    }
    async Task Accept(TcpListener listener){
        try{
            while(true){
                var client=await listener.AcceptTcpClientAsync();
                var ip=((IPEndPoint)client.Client.RemoteEndPoint!).Address;
                if(!(Private(ip)||test&&IPAddress.IsLoopback(ip))||!slots.Wait(0)){client.Dispose();continue;}
                _=Serve(client,listener);
            }
        }catch(Exception e) when(e is SocketException or ObjectDisposedException or InvalidOperationException){}
    }
    async Task Serve(TcpClient client,TcpListener listener){
        using(client)
        using(var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(35)))
        try{
            var ct=timeout.Token;
            using var stream=new SslStream(client.GetStream());
            await stream.AuthenticateAsServerAsync(new SslServerAuthenticationOptions{ServerCertificate=cert},ct);
            var size=new byte[4];await stream.ReadExactlyAsync(size,ct);
            int count=BinaryPrimitives.ReadInt32BigEndian(size);
            if(count<1||count>Limit)return;
            var bytes=new byte[count];await stream.ReadExactlyAsync(bytes,ct);
            var request=JsonNode.Parse(bytes)!;
            var reply=await Handle(request,listener,ct);
            bytes=Encoding.UTF8.GetBytes(reply.ToJsonString());
            if(bytes.Length>Limit)bytes="{\"error\":\"Workspace exceeds 12 MiB sync limit.\"}"u8.ToArray();
            BinaryPrimitives.WriteInt32BigEndian(size,bytes.Length);
            await stream.WriteAsync(size,ct);await stream.WriteAsync(bytes,ct);await stream.FlushAsync(ct);
        }catch(Exception ex){if(test)File.AppendAllText("sync-test.log",ex+"\n");}
        finally{slots.Release();}
    }
    static JsonNode Error(string message)=>new JsonObject{["error"]=message};
    async Task<JsonNode> Handle(JsonNode request,TcpListener listener,CancellationToken ct){
        var id=Guid.NewGuid().ToString("N");
        var tcs=new TaskCompletionSource<JsonNode>(TaskCreationOptions.RunContinuationsAsynchronously);
        lock(gate){
            if(server!=listener||!unlocked())return Error("Unlock ARK OS on the PC.");
            string token=(string?)request["token"]??"";
            if(token.Length!=64||!token.All(Uri.IsHexDigit))return Error("Invalid device token.");
            string hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
            if(request["code"]!=null){
                if(code==""||DateTime.UtcNow>=expires||tries<=0||tokenHash!="")return Error("Generate a new pairing code.");
                if(code!=(string)request["code"]!){if(--tries==0)code="";return Error("Incorrect pairing code.");}
                code="";tokenHash=hash;device=((string?)request["name"]??"Android").Trim();
                if(device.Length>60)device=device[..60];
                if(device=="")device="Android";
                var paired=new JsonObject{["paired"]=true};
                if(offerRelay&&request["relay"]?.GetValue<bool>()==true){
                    cloud=CloudFolder.Relay();
                    paired["folder"]=cloud.DeepClone();
                }
                try{Persist();}catch{device=tokenHash="";cloud=null;throw;}
                if(RelayActive)PublishSoon();
                return paired;
            }
            if(!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(hash),Encoding.ASCII.GetBytes(tokenHash)))return Error("Phone access revoked. Pair again.");
            if(request["cloud"]?.GetValue<bool>()==true||RelayActive&&request["relay"]?.GetValue<bool>()==true){
                if(cloud==null)return Error("Set up internet sync on your PC first.");
                var credentials=cloud.DeepClone();
                foreach(var field in new[]{"etag","conflicts"})credentials.AsObject().Remove(field);
                return new JsonObject{["folder"]=credentials};
            }
            if(cloud!=null)return Error("Choose Connect internet sync on your phone.");
            if(waiting.Count>0)return Error("Another sync is running.");
            waiting[id]=tcs;
        }
        try{
            deliver(new JsonObject{["id"]=-4,["value"]=new JsonObject{["id"]=id,["changes"]=request["changes"]?.DeepClone()}}.ToJsonString());
            var result=await tcs.Task.WaitAsync(ct);
            lock(gate){
                if(server!=listener||!unlocked())return Error("Session locked.");
                if(result["error"]==null)last=DateTime.UtcNow.ToString("O");
            }
            return result;
        }finally{lock(gate)waiting.Remove(id);}
    }
    void PublishSoon(){
        var ct=session.Token;
        _=Task.Run(async ()=>{
            await Task.Delay(150);
            if(!ct.IsCancellationRequested)await Internet("syncCloudTick",null);
        });
    }
    public async Task<object> Disconnect(string op)
    {
        JsonNode config;
        lock(gate){
            if(!RelayActive)return Command(op,null);
            if(RemoteOnly)op="syncRevoke";
            if(removing)throw new InvalidOperationException("Already disconnecting.");
            removing=true;config=cloud!;
            session.Cancel();session.Dispose();session=new();
        }
        try{
            using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(18));
            while(true){
                lock(gate)if(!cloudBusy)break;
                await Task.Delay(50,timeout.Token);
            }
            await new CloudFolder(config,test?TestTransport:null).ClearRelay(timeout.Token);
            lock(gate){
                if(cloud!=config)return false;
                return Command(op,null);
            }
        }catch(Exception){
            throw new InvalidOperationException("Could not clear the relay. Reconnect to the internet and retry.");
        }finally{lock(gate)removing=false;}
    }
    void StopCloud(){
        session.Cancel();session.Dispose();session=new();
        cloud=null;published=cloudError=cloudLast="";
    }
    public async Task<object> Internet(string op,JsonNode? data)
    {
        CancellationTokenSource timeout;
        JsonNode config;
        bool setup=op=="syncCloudSetup";
        lock(gate){
            if(removing||suspended||cloudBusy||!unlocked()||tokenHash==""||host=="")return false;
            if(setup&&cloud!=null)throw new InvalidOperationException("Disconnect internet sync first.");
            if(!setup&&cloud==null)return false;
            config=setup?CloudFolder.Create(data!):cloud!;
            timeout=CancellationTokenSource.CreateLinkedTokenSource(session.Token);
            timeout.CancelAfter(TimeSpan.FromSeconds(40));
            cloudBusy=true;
        }
        using(timeout)
        try{
            var ct=timeout.Token;
            var folder=new CloudFolder(config,test?TestTransport:null);
            var packet=setup?null:await folder.Get("phone",ct,(string?)config["etag"]);
            long prior=(long?)config["seq"]??0, seq=(long?)packet?["seq"]??0;
            var id=Guid.NewGuid().ToString("N");
            var tcs=new TaskCompletionSource<JsonNode>(TaskCreationOptions.RunContinuationsAsynchronously);
            lock(gate){
                ct.ThrowIfCancellationRequested();
                if(!unlocked()||waiting.Count!=0)throw new InvalidOperationException();
                waiting[id]=tcs;
            }
            JsonNode result;
            try{
                var changes=seq>prior?packet!["changes"]!.DeepClone():new JsonArray();
                deliver(new JsonObject{["id"]=-4,["value"]=new JsonObject{["id"]=id,["changes"]=changes}}.ToJsonString());
                result=await tcs.Task.WaitAsync(ct);
            }finally{lock(gate)waiting.Remove(id);}
            if(result["error"]!=null||result["rows"]==null)throw new InvalidOperationException();
            result["ack"]=Math.Max(seq,prior);
            if(seq<=prior&&config["conflicts"]!=null)result["conflicts"]=config["conflicts"]!.DeepClone();
            var digest=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(result.ToJsonString())));
            ct.ThrowIfCancellationRequested();
            if(digest!=published)await folder.Put("desktop",result,ct);
            if(setup&&await folder.Get("desktop",ct)==null)throw new IOException();
            lock(gate){
                ct.ThrowIfCancellationRequested();
                if(!unlocked())return false;
                if(setup||seq>prior){
                    config["seq"]=Math.Max(seq,prior);
                    config["etag"]=(string?)packet?["etag"];
                    config["conflicts"]=result["conflicts"]!.DeepClone();
                    cloud=config;
                    Persist();
                }
                cloudError="";published=digest;cloudLast=DateTime.UtcNow.ToString("O");
            }
            return true;
        }catch(Exception ex){
            if(test&&setup)throw new Exception("Test folder setup failed",ex);
            lock(gate)if(!session.IsCancellationRequested&&(setup||cloud==config))
                cloudError=RelayActive?"Waiting for internet sync. Check connectivity and close open editors. Your saved edits stay on this device.":"Could not sync. Check your WebDAV folder, app password and connection, then close open editors.";
            if(setup)throw new InvalidOperationException("Could not verify the WebDAV folder. Check the URL, app password and write access.");
            return false;
        }finally{lock(gate)cloudBusy=false;}
    }
    public void Dispose(){Stop();cert?.Dispose();}
}
