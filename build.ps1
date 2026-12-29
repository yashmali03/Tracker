$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
function Assert-ArkBuild { if ($LASTEXITCODE -ne 0) {throw "Build step failed ($LASTEXITCODE)"} }
npm.cmd run build
Assert-ArkBuild
npm.cmd test
Assert-ArkBuild
node --no-warnings tests/durability.mjs
Assert-ArkBuild
# Remove only stale Vite output from this project's generated publish directory.
$assetPath=Join-Path $PSScriptRoot 'release/app/www/assets'
if (Test-Path -LiteralPath $assetPath) {
 $resolved=(Resolve-Path -LiteralPath $assetPath).Path
 if ($resolved -ne [System.IO.Path]::GetFullPath($assetPath)) {throw "Unexpected asset folder"}
 Get-ChildItem -LiteralPath $resolved -File | Where-Object { $_.Extension -in '.js','.css','.woff2' } | ForEach-Object { Remove-Item -LiteralPath $_.FullName }
}
dotnet publish host -c Release -r win-x64 --self-contained true -o release/app -p:DebugType=None
Assert-ArkBuild
$check=Start-Process -FilePath '.\release\app\Ark.exe' -ArgumentList '--test' -WindowStyle Hidden -Wait -PassThru
if ($check.ExitCode -ne 0) {throw 'Storage tests failed'}
if (!(Test-Path .tools/wix.exe)) {dotnet tool install wix --version 5.0.2 --tool-path .tools; Assert-ArkBuild}
.\.tools\wix.exe build installer.wxs -arch x64 -o release/ARK-OS.msi
Assert-ArkBuild
