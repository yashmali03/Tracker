using System.Security.Cryptography;
using System.Text.Json.Nodes;

sealed partial class MobileSync
{
    // Only temporary mailbox credentials appear in the QR. The private key
    // exists solely for this invitation and is discarded after the first claim.
    string invitation="";
    bool RemoteOnly=>cloud?["remotePair"]?.GetValue<bool>()==true;
    internal TimeSpan InvitationLifetime=TimeSpan.FromMinutes(5);

    public async Task<object> Invite()
    {
        CancellationToken lifetime;
        lock(gate){
            Load();
            if(!unlocked()||tokenHash!=""||removing)throw new InvalidOperationException("Unlock and disconnect the current device first.");
            Stop();
            lifetime=session.Token;
            error="";
        }
        var temporary=RandomNumberGenerator.GetBytes(80);
        var folder=new CloudFolder(CloudFolder.FromSecret(temporary),test?TestTransport:null);
        var key=RSA.Create(2048);
        var until=DateTimeOffset.UtcNow.Add(InvitationLifetime);
        try{
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(lifetime);
            timeout.CancelAfter(TimeSpan.FromSeconds(15));
            await folder.Put("desktop",new JsonObject{
                ["expires"]=until.ToUnixTimeSeconds(),
                ["publicKey"]=Convert.ToBase64String(key.ExportSubjectPublicKeyInfo())
            },timeout.Token);
            lock(gate){
                lifetime.ThrowIfCancellationRequested();
                if(!unlocked())throw new OperationCanceledException();
                invitation=Convert.ToBase64String(temporary);
                _=Collect(folder,key,until,lifetime);
                return Command("syncInfo",null);
            }
        }catch{
            key.Dispose();
            await RemoveInvitation(folder);
            throw new InvalidOperationException("Could not open a secure invitation. Check your internet connection and try again.");
        }
    }

    static async Task RemoveInvitation(CloudFolder folder)
    {
        using var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(12));
        try{await folder.ClearRelay(timeout.Token);}catch(Exception){/* Expired keys cannot authorize a pairing. */}
    }

    async Task Collect(CloudFolder folder,RSA key,DateTimeOffset until,CancellationToken lifetime)
    {
        using var timer=CancellationTokenSource.CreateLinkedTokenSource(lifetime);
        timer.CancelAfter(TimeSpan.FromMinutes(5));
        var ct=timer.Token;
        try{
            while(DateTimeOffset.UtcNow<until){
                await Task.Delay(test?65:1800,ct);
                JsonNode? response;
                try{response=await folder.Get("phone",ct);}
                catch(System.Net.Http.HttpRequestException){continue;}
                if(response==null)continue;
                var bytes=key.Decrypt(Convert.FromBase64String((string)response["claim"]!),RSAEncryptionPadding.OaepSHA256);
                var config=CloudFolder.FromSecret(bytes);
                config["remotePair"]=true;
                lock(gate){
                    if(ct.IsCancellationRequested||!unlocked()||DateTimeOffset.UtcNow>=until||tokenHash!="")return;
                    invitation="";
                    host="relay";device="Android";suspended=false;
                    cloud=config;
                    // No LAN credential or local listener for an internet-only pair.
                    tokenHash=Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
                    try{Persist();}catch{cloud=null;device=host=tokenHash="";throw;}
                }
                await Internet("syncCloudTick",null);
                return;
            }
        }catch(OperationCanceledException){}
        catch(Exception){lock(gate)if(!lifetime.IsCancellationRequested)error="Pairing failed. Generate a new QR code.";}
        finally{
            key.Dispose();
            lock(gate)if(!lifetime.IsCancellationRequested&&invitation!=""){
                invitation="";
                if(error=="")error="QR expired. Choose Pair phone to try again.";
            }
            await RemoveInvitation(folder);
        }
    }
}
