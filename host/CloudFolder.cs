using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;

// One writer per object. The phone owns the outbox and the PC owns the snapshot.
sealed class CloudFolder
{
    static readonly HttpClient client = new(new HttpClientHandler { AllowAutoRedirect=false, UseCookies=false });
    readonly JsonNode config;
    readonly byte[] key;
    readonly HttpClient http;
    public CloudFolder(JsonNode config, HttpClient? transport=null)
    {
        this.config=config;
        key=Convert.FromBase64String((string)config["key"]!);
        http=transport??client;
    }
    internal static JsonNode FromSecret(byte[] bytes){
        if(bytes.Length!=80)throw new InvalidDataException("Invalid pairing secret.");
        var config=Relay();
        config["id"]=Convert.ToHexString(bytes.AsSpan(0,16)).ToLowerInvariant();
        config["auth"]=Convert.ToHexString(bytes.AsSpan(16,32));
        config["key"]=Convert.ToBase64String(bytes.AsSpan(48,32));
        return config;
    }
    public static JsonNode Relay()=>new JsonObject{
        ["url"]="https://ark-sync-ym03.sparklingdune4.chatgpt.site/v1/",["relay"]=true,
        ["auth"]=Convert.ToHexString(RandomNumberGenerator.GetBytes(32)),
        ["key"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),["id"]=Guid.NewGuid().ToString("N")
    };
    public async Task ClearRelay(CancellationToken ct)
    {
        if(config["relay"]?.GetValue<bool>()!=true)return;
        using var req=Request(HttpMethod.Delete,"desktop");
        using var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,ct);
        res.EnsureSuccessStatusCode();
    }
    public static JsonNode Create(JsonNode form)
    {
        var url=((string)form["url"]!).TrimEnd('/')+"/";
        var user=((string)form["user"]!).Trim();
        var password=(string)form["password"]!;
        if(!Uri.TryCreate(url,UriKind.Absolute,out var uri)||uri.Scheme!="https"||uri.UserInfo!=""||
           uri.Query!=""||uri.Fragment!=""||user==""||user.Contains(':')||password=="")
            throw new InvalidOperationException("Enter an HTTPS folder URL, username and app password.");
        return new JsonObject{
            ["url"]=uri.AbsoluteUri,["auth"]=Convert.ToBase64String(Encoding.UTF8.GetBytes(user+":"+password)),
            ["key"]=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)),["id"]=Guid.NewGuid().ToString("N")
        };
    }
    HttpRequestMessage Request(HttpMethod method,string side)
    {
        var r=new HttpRequestMessage(method,(string)config["url"]!+"ark-"+(string)config["id"]!+"-"+side+".bin");
        if(config["relay"]?.GetValue<bool>()==true)r.Headers.Add("X-Ark-Access",(string)config["auth"]!);
        else r.Headers.Authorization=new AuthenticationHeaderValue("Basic",(string)config["auth"]!);
        r.Headers.CacheControl=new CacheControlHeaderValue{NoCache=true};
        return r;
    }
    public async Task Put(string side,JsonNode content,CancellationToken ct)
    {
        var plain=Encoding.UTF8.GetBytes(content.ToJsonString());
        if(plain.Length>MobileSync.Limit)throw new IOException("Cloud payload exceeds 12 MiB.");
        byte[] data=new byte[plain.Length+28];
        RandomNumberGenerator.Fill(data.AsSpan(0,12));
        using var aes=new AesGcm(key,16);
        aes.Encrypt(data.AsSpan(0,12),plain,data.AsSpan(12,plain.Length),data.AsSpan(12+plain.Length),Encoding.ASCII.GetBytes(side));
        using var req=Request(HttpMethod.Put,side);
        req.Content=new ByteArrayContent(data);
        req.Content.Headers.ContentType=new MediaTypeHeaderValue("application/octet-stream");
        using var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,ct);
        res.EnsureSuccessStatusCode();
    }
    public async Task<JsonNode?> Get(string side,CancellationToken ct,string? etag=null)
    {
        using var req=Request(HttpMethod.Get,side);
        if(EntityTagHeaderValue.TryParse(etag,out var parsed))req.Headers.IfNoneMatch.Add(parsed);
        using var res=await http.SendAsync(req,HttpCompletionOption.ResponseHeadersRead,ct);
        if(res.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.NotModified)return null;
        res.EnsureSuccessStatusCode();
        await res.Content.LoadIntoBufferAsync(MobileSync.Limit+28,ct);
        var data=await res.Content.ReadAsByteArrayAsync(ct);
        if(data.Length<28)throw new IOException("Incomplete sync file.");
        byte[] plain=new byte[data.Length-28];
        using var aes=new AesGcm(key,16);
        aes.Decrypt(data.AsSpan(0,12),data.AsSpan(12,plain.Length),data.AsSpan(12+plain.Length),plain,Encoding.ASCII.GetBytes(side));
        var result=JsonNode.Parse(plain)!;
        result["etag"]=res.Headers.ETag?.ToString();
        return result;
    }
}
