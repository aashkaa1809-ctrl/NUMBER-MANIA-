$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$out = Join-Path $PSScriptRoot "NumberManiaServer.exe"
$files = @(
    (Join-Path $PSScriptRoot "server\CryptoHelper.cs"),
    (Join-Path $PSScriptRoot "server\Models.cs"),
    (Join-Path $PSScriptRoot "server\ImportExport.cs"),
    (Join-Path $PSScriptRoot "server\Database.cs"),
    (Join-Path $PSScriptRoot "server\Program.cs")
)

& $csc /nologo /target:exe /optimize+ /out:$out `
    /r:System.dll `
    /r:System.Core.dll `
    /r:System.Web.Extensions.dll `
    /r:System.IO.Compression.dll `
    /r:System.IO.Compression.FileSystem.dll `
    /r:System.Xml.dll `
    $files

if ($LASTEXITCODE -ne 0) {
    Write-Error "Build failed with exit code $LASTEXITCODE"
    exit $LASTEXITCODE
}
Write-Host "Built $out successfully."
