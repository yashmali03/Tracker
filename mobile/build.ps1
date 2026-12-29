param([string]$Platform="$PSScriptRoot/../.tools/android/platform/android-35/android.jar",[string]$Tools="$PSScriptRoot/../.tools/android/build/android-15")
$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
function Check-Build {if($LASTEXITCODE){throw "Android build failed ($LASTEXITCODE)"}}
$platform=(Resolve-Path -LiteralPath $Platform).Path
$tools=(Resolve-Path -LiteralPath $Tools).Path
$work=New-Item -ItemType Directory -Force ("out/"+[guid]::NewGuid().ToString('N'))
$classes=New-Item -ItemType Directory ($work.FullName+'/classes')
$src=Get-ChildItem src/*.java | ForEach-Object FullName
javac -encoding UTF-8 --release 11 -classpath $platform -d $classes.FullName $src
Check-Build
$jdk=((java -XshowSettings:properties -version 2>&1|ForEach-Object {"$_"}|Where-Object {$_ -match 'java.home = '}) -replace '^.*java.home = ','').Trim()
& "$jdk/bin/jar.exe" cf "$work/app.jar" -C $classes.FullName .
Check-Build
java -cp "$tools/lib/d8.jar" com.android.tools.r8.D8 --min-api 28 --lib $platform --output $work.FullName "$work/app.jar"
Check-Build
if(!(Test-Path ../dist/index.html)){throw "Run npm run build from the repository first."}
& "$tools/aapt2.exe" compile --dir res -o "$work/res.zip"
Check-Build
& "$tools/aapt2.exe" link -I $platform --manifest AndroidManifest.xml -o "$work/app.apk" "$work/res.zip"
Check-Build
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::Open("$work/app.apk",'Update')
try{
 [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,"$work/classes.dex",'classes.dex')|Out-Null
 $dist=(Resolve-Path ../dist).Path
 foreach($file in Get-ChildItem -LiteralPath $dist -File -Recurse){
  $name=$file.FullName.Substring($dist.Length+1).Replace('\','/')
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,"assets/$name")|Out-Null
 }
}finally{$zip.Dispose()}
& "$tools/zipalign.exe" -f -p 4 "$work/app.apk" "$work/aligned.apk"
Check-Build
$dir=New-Item -Type Directory -Force ../.tools/android
$keys="$dir/ark-test.p12"
$pass="$dir/ark-test.credential"
if(!(Test-Path $keys)){
 $bytes=New-Object byte[] 32
 [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
 $secret=[Convert]::ToBase64String($bytes)
 ConvertTo-SecureString $secret -AsPlainText -Force |ConvertFrom-SecureString|Set-Content $pass
 $env:ARK_KEY_PASS=$secret
 try{& "$jdk/bin/keytool.exe" -genkeypair -keystore $keys -storetype PKCS12 -alias ark -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=ARK OS Android Preview' -storepass:env ARK_KEY_PASS -keypass:env ARK_KEY_PASS;Check-Build}finally{Remove-Item Env:ARK_KEY_PASS}
}
$env:ARK_KEY_PASS=[Net.NetworkCredential]::new('',(Get-Content $pass|ConvertTo-SecureString)).Password
New-Item -ItemType Directory -Force ../release|Out-Null
try{
 java -jar "$tools/lib/apksigner.jar" sign --ks $keys --ks-pass env:ARK_KEY_PASS --v4-signing-enabled false --out ../release/mobile.apk "$work/aligned.apk"
 Check-Build
}finally{Remove-Item Env:ARK_KEY_PASS}
java -jar "$tools/lib/apksigner.jar" verify --verbose --print-certs ../release/mobile.apk
Check-Build
& "$tools/aapt.exe" dump badging ../release/mobile.apk | Select-Object -First 7
Check-Build
& ./verify.ps1
} finally { Pop-Location }
