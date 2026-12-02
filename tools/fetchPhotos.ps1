# Télécharge les photos libres de droits des joueurs (data/playerPhotos.js) dans photos/<id>.jpg.
# Relançable : les fichiers déjà présents sont ignorés. Sans photo, la fiche joueur montre un avatar.
# Usage (depuis la racine du projet) : powershell -ExecutionPolicy Bypass -File tools\fetchPhotos.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content (Join-Path $root "data\playerPhotos.js") -Raw -Encoding UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# Chaque entrée du manifeste : file: "photos/<id>.jpg", puis url: "https://...".
$entries = [regex]::Matches($manifest, 'file:\s*"([^"]+)",\s*url:\s*"([^"]+)"')
$ok = 0; $failed = @()
foreach ($m in $entries) {
    $target = Join-Path $root ($m.Groups[1].Value -replace '/', '\')
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    if (Test-Path $target) { $ok++; continue }
    try {
        Invoke-WebRequest -Uri $m.Groups[2].Value -OutFile $target -UserAgent "RLManager-PhotoFetcher/1.0 (hobby project)" -UseBasicParsing
        $ok++
    } catch {
        $failed += $m.Groups[1].Value
        if (Test-Path $target) { Remove-Item $target }
    }
    Start-Sleep -Seconds 2
}
Write-Output "Photos OK: $ok / $($entries.Count)"
if ($failed.Count) { Write-Output "Echecs: $($failed -join ', ')" }
