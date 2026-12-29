$ErrorActionPreference='Stop'
$classes=(Get-ChildItem mobile/out -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
$cp="$classes/classes;.tools/android/platform/android-35/android.jar"
javac --release 11 -cp $cp -d .tools tests/CloudInterop.java
if($LASTEXITCODE){throw "Compile failed"}
$aes=[Security.Cryptography.AesGcm]::new([byte[]]::new(32),16)
$plain=[Text.Encoding]::UTF8.GetBytes("ARK test")
$nonce=[Security.Cryptography.RandomNumberGenerator]::GetBytes(12)
$cipher=[byte[]]::new(8)
$tag=[byte[]]::new(16)
$aes.Encrypt($nonce,$plain,$cipher,$tag,[Text.Encoding]::ASCII.GetBytes("desktop"))
$reply=java -cp ".tools;$cp" com.yashmali.arkos.CloudInterop ([Convert]::ToBase64String($nonce+$cipher+$tag))
if($LASTEXITCODE){throw "Android interop failed"}
$data=[Convert]::FromBase64String($reply)
$result=[byte[]]::new(8)
$aes.Decrypt([byte[]]$data[0..11],[byte[]]$data[12..19],[byte[]]$data[20..35],$result,[Text.Encoding]::ASCII.GetBytes("phone"))
if([Text.Encoding]::UTF8.GetString($result) -ne "ARK test"){throw "Result mismatch"}
$rsa=[Security.Cryptography.RSA]::Create(2048)
$wrapped=java -cp ".tools;$cp" com.yashmali.arkos.CloudInterop ([Convert]::ToBase64String($rsa.ExportSubjectPublicKeyInfo())) wrap
$claim=$rsa.Decrypt([Convert]::FromBase64String($wrapped),[Security.Cryptography.RSAEncryptionPadding]::OaepSHA256)
if($claim.Length -ne 80 -or ($claim -ne 0)){throw "Invalid invitation response"}
"PASS Windows and Android packet and invitation interoperability"
