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

sealed class MobileSync : IDisposable
{
    public const int Port = 48721, Limit = 12 * 1024 * 1024;
    readonly string file;
    readonly Action<string> deliver;
    readonly Func<bool> unlocked;
    readonly bool test;
    readonly object gate = new();
    readonly SemaphoreSlim slots = new(4);
    readonly Dictionary<string,TaskCompletionSource<JsonNode>> waiting = new();
    TcpListener? server;
    X509Certificate2? cert;
    string host = "", tokenHash = "", device = "", code = "", error = "", last = "";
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
            host=(string)data["host"]!; device=(string)data["device"]!; tokenHash=(string)data["hash"]!;
        }else{
            using var key=RSA.Create(2048);
            var req=new CertificateRequest("CN=ARK OS local sync",key,HashAlgorithmName.SHA256,RSASignaturePadding.Pkcs1);
            using var generated=req.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1),DateTimeOffset.UtcNow.AddYears(5));
            cert=X509CertificateLoader.LoadPkcs12(generated.Export(X509ContentType.Pfx),null,X509KeyStorageFlags.Exportable|X509KeyStorageFlags.UserKeySet);
        }
    }
    void Persist()
    {
        var raw=JsonSerializer.SerializeToUtf8Bytes(new {host,device,hash=tokenHash,pfx=Convert.ToBase64String(cert!.Export(X509ContentType.Pfx))});
        File.WriteAllBytes(file+".partial",ProtectedData.Protect(raw,null,DataProtectionScope.CurrentUser));
        File.Move(file+".partial",file,true);
    }
    void Start(string address){
        if(!Addresses().Contains(address))throw new InvalidOperationException("Select a private IPv4 address on your Wi-Fi network.");
        Load();
        if(server!=null && address==host)return;
        Stop();
        var listener=new TcpListener(IPAddress.Parse(address),test?0:Port);
        listener.Start(5); server=listener;host=address;error="";
        _=Task.Run(()=>Accept(listener));
    }
    public void Resume(){
        lock(gate)try{if(File.Exists(file)){Load();if(host!=""&&tokenHash!="")Start(host);}}catch(Exception){error="Cannot start sync. Check your network address or select it again.";}
    }
    public bool PairedAndRunning {get{lock(gate)return server!=null&&tokenHash!="";}}
    public void Stop(){
        lock(gate){
            server?.Stop();server=null;code="";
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
                case "syncPair":
                    if(tokenHash!="")throw new InvalidOperationException("Disconnect the current phone before pairing another.");
                    Start(data!.GetValue<string>());
                    code=RandomNumberGenerator.GetInt32(10000000,100000000).ToString();
                    expires=DateTime.UtcNow.AddMinutes(5);tries=5;break;
                case "syncStart": Load(); if(tokenHash=="")throw new InvalidOperationException("Pair your phone first.");
                    Start(data!.GetValue<string>());Persist();break;
                case "syncPause": Stop();host="";if(cert!=null)Persist();break;
                case "syncRevoke": Stop();File.Delete(file);host=device=last=error=tokenHash="";cert?.Dispose();cert=null;break;
                case "syncInfo":break;
                default:throw new InvalidOperationException("Unknown sync operation");
            }
            if(code!=""&&DateTime.UtcNow>=expires){code="";if(tokenHash=="")Stop();}
            var pin=code==""?"":Convert.ToHexString(SHA256.HashData(cert!.RawData))[..20]+"-"+code;
            return new {addresses=Addresses(),host,device,code=pin,active=server!=null,error,last,port=(server?.LocalEndpoint as IPEndPoint)?.Port??Port};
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
                try{Persist();}catch{device=tokenHash="";throw;}
                return new JsonObject{["paired"]=true};
            }
            if(!CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(hash),Encoding.ASCII.GetBytes(tokenHash)))return Error("Phone access revoked. Pair again.");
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
    public void Dispose(){Stop();cert?.Dispose();}
}
