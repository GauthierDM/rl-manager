# Télécharge les logos des équipes (Liquipedia, miniatures 256 px) dans assets/logos/<teamId>.png.
# Source : assets/logos/sources.json ({ "teamId": "url" }). Relançable : les fichiers déjà présents sont ignorés.
# Usage (depuis la racine du projet) : powershell -ExecutionPolicy Bypass -File tools\fetchLogos.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$logoDir = Join-Path $root "assets\logos"
$sources = Get-Content (Join-Path $logoDir "sources.json") -Raw -Encoding UTF8 | ConvertFrom-Json
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$delaySeconds = 30     # pause entre deux logos (Liquipedia limite le débit)
$maxAttempts = 3       # essais par logo ; après un 429, attente croissante (30 s, 60 s)

$ok = 0; $failed = @()
foreach ($entry in $sources.PSObject.Properties) {
    $target = Join-Path $logoDir "$($entry.Name).png"
    if (Test-Path $target) { $ok++; continue }
    $done = $false
    for ($attempt = 1; $attempt -le $maxAttempts -and -not $done; $attempt++) {
        try {
            Invoke-WebRequest -Uri $entry.Value -OutFile $target -UserAgent "RLManager-LogoFetcher/1.0 (hobby project)" -UseBasicParsing
            $done = $true
        } catch {
            $status = $_.Exception.Response.StatusCode.value__
            if ($status -eq 429 -and $attempt -lt $maxAttempts) {
                Write-Output "429 sur $($entry.Name), attente $(30 * $attempt) s"
                Start-Sleep -Seconds (30 * $attempt)
            } else { break }
        }
    }
    if ($done) { $ok++ } else { $failed += $entry.Name; if (Test-Path $target) { Remove-Item $target } }
    Start-Sleep -Seconds $delaySeconds
}
Write-Output "Logos OK: $ok / $($sources.PSObject.Properties.Name.Count)"
if ($failed.Count) { Write-Output "Echecs: $($failed -join ', ')" }
