$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
$root=Join-Path $PSScriptRoot ('.tools/payload-'+[Guid]::NewGuid().ToString('N'))
$metadata=$root+'.wxs'
& .\.tools\wix.exe msi decompile .\release\ARK-OS.msi -o $metadata -x $root
if($LASTEXITCODE -ne 0){throw 'MSI extraction failed'}
[xml]$xml=Get-Content -LiteralPath $metadata -Raw
$package=$xml.Wix.Package
if ($package.Version -ne '0.12.0' -or $package.Scope -ne 'perUser') {throw 'Incorrect package metadata'}
$files=$xml.SelectNodes("//*[local-name()='File']")
$payload=Get-ChildItem -LiteralPath $root -Recurse -File
$lookup=@{}
foreach($entry in $payload){$lookup[$entry.Name]=$entry.FullName}
$verified=0
foreach($file in $files){
 $dir=$file.ParentNode.ParentNode
 $path=$file.Name
 while($dir -and $dir.Id -ne 'INSTALLFOLDER' -and $dir.LocalName -eq 'Directory'){
  $path=Join-Path $dir.Name $path
  $dir=$dir.ParentNode
 }
 $expected=Join-Path 'release/app' $path
 $actual=$lookup[$file.Id]
 if(!$actual -or !(Test-Path -LiteralPath $expected)){throw "Cannot resolve $path $($file.Id)"}
 if((Get-FileHash -LiteralPath $expected).Hash -ne (Get-FileHash -LiteralPath $actual).Hash){throw "Payload mismatch for $path"}
 $verified++
}
if($verified -ne (Get-ChildItem -Path release/app -File -Recurse).Count){throw 'File count mismatch'}
"Verified $verified files from MSI version $($package.Version)"
