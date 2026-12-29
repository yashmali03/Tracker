# Run in PowerShell 7.6+ with internet access. Synthetic records only.
$ErrorActionPreference='Stop'
$folderSource=Get-Content -Raw -LiteralPath "$PSScriptRoot/../host/CloudFolder.cs"
Add-Type -TypeDefinition ("#nullable enable`nusing System;using System.IO;using System.Threading;using System.Threading.Tasks;`n" + $folderSource + (Get-Content -Raw "$PSScriptRoot/LiveRelayTest.cs"))
[LiveRelayTest]::Run().GetAwaiter().GetResult() | Out-Null
'PASS live encrypted upload, receipt, conditional download, isolation and cleanup'
