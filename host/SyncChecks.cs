using System.Buffers.Binary;
using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;

static class SyncChecks
{
    public static async Task Isolated(string path){
        MobileSync? service=null;
        void Respond(string s){
            var msg=JsonNode.Parse(s)!["value"]!;
            var result=new JsonObject{["rows"]=new JsonArray(new JsonObject{["id"]="sync-test"})};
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
        service.Command("syncRevoke",null);
        service.Command("syncPair",ip);
        if((await SendAfterRevocation())["error"]==null)throw new Exception("Revoked token accepted");
        service.Command("syncRevoke",null);
        async Task<JsonNode> SendAfterRevocation(){
            var next=JsonSerializer.SerializeToNode(service.Command("syncInfo",null))!;
            code=((string)next["code"]!).Split('-');
            return await Send(new{token,changes=Array.Empty<int>()});
        }
    }
}
