$ErrorActionPreference='Stop'
Push-Location -LiteralPath "$PSScriptRoot/.."
try{
Add-Type -AssemblyName System.IO.Compression.FileSystem
$apk=[IO.Compression.ZipFile]::OpenRead((Resolve-Path release/mobile.apk))
try {
 foreach($name in 'AndroidManifest.xml','classes.dex','resources.arsc'){if(!$apk.GetEntry($name)){throw "Missing $name"}}
 if($apk.Entries.FullName -match '\.(p12|jks|keystore|credential|sqlite|pfx|java)$'){throw 'Unexpected package content'}
 $root=(Resolve-Path dist).Path
 $files=Get-ChildItem -Path dist -File -Recurse
 foreach($file in $files){
  $path=$file.FullName.Substring($root.Length+1).Replace('\','/')
  $asset=$apk.GetEntry("assets/$path")
  if(!$asset){throw "Missing asset $path"}
  $stream=$asset.Open()
  try{if((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash){throw "Content mismatch $path"}}finally{$stream.Dispose()}
 }
 "Verified all $($files.Count) web assets in release/mobile.apk"
}finally{$apk.Dispose()}
}finally{Pop-Location}
