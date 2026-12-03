# Stop the StudyFlow processes recorded by Start-StudyFlow.ps1, or discover verified
# local StudyFlow listeners when the system was started manually before shortcuts existed.
# Args: -StatusOnly (optional, default false) reports targets without stopping them.
# Input: LocalAppData PID state or known StudyFlow ports/process names.
# Output: exit 0 after stopping tracked services and support containers, or exit 1
# on a failed stop. Side effects: stops Web/Java/AI/worker and only the Mailpit and
# PPTX converter containers; it never stops, migrates, or deletes Supabase data.
# Errors: reused PIDs and unrelated port owners are skipped to protect other apps.
[CmdletBinding()]
param([switch]$StatusOnly)

$ErrorActionPreference = 'Stop'
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$statePath = Join-Path (Join-Path $env:LOCALAPPDATA 'StudyFlow') 'desktop-runtime.json'
$composePath = Join-Path $repoRoot 'infrastructure\docker\compose.database.yml'
$composeDefaults = Join-Path $repoRoot 'infrastructure\docker\database.defaults'

try {
    if (Test-Path -LiteralPath $statePath -PathType Leaf) {
        $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        if ($state.version -ne 1 -or $state.repoRoot -ne $repoRoot) {
            throw 'Unrecognized StudyFlow runtime state'
        }
    } else {
        $discovered = @()
        foreach ($item in @(@('web', 3000), @('backend', 8088), @('ai', 8001))) {
            $socket = Get-NetTCPConnection -State Listen -LocalPort $item[1] -ErrorAction SilentlyContinue |
                Select-Object -First 1
            if ($null -eq $socket) { continue }
            $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($socket.OwningProcess)" -ErrorAction SilentlyContinue
            if ($null -eq $process) { continue }
            $command = [string]$process.CommandLine
            $expected = switch ($item[0]) {
                'web' { $process.Name -eq 'node.exe' -and
                    $command.IndexOf($repoRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and $command -match 'next' }
                'backend' { $process.Name -eq 'java.exe' -and $command -match 'com\.studyflow' }
                'ai' { $process.Name -eq 'python.exe' -and $command -match 'uvicorn' -and $command -match 'app\.asgi:app' }
            }
            if ($expected) {
                $discovered += @{ service = $item[0]; pid = [int]$process.ProcessId;
                    createdTicks = [long]$process.CreationDate.ToUniversalTime().Ticks;
                    name = [string]$process.Name }
            }
        }
        $worker = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -match 'app\.workers\.documents' } | Select-Object -First 1
        if ($null -ne $worker) {
            $discovered += @{ service = 'worker'; pid = [int]$worker.ProcessId;
                createdTicks = [long]$worker.CreationDate.ToUniversalTime().Ticks;
                name = [string]$worker.Name }
        }
        $state = @{ processes = $discovered }
    }

    if ($StatusOnly) {
        foreach ($entry in $state.processes) {
            Write-Host "$($entry.service): PID $($entry.pid)"
        }
        exit 0
    }

    foreach ($entry in $state.processes) {
        $process = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$entry.pid)" -ErrorAction SilentlyContinue
        if ($null -eq $process) { continue }
        $sameProcess = $process.Name -eq $entry.name -and
            [long]$process.CreationDate.ToUniversalTime().Ticks -eq [long]$entry.createdTicks
        if (-not $sameProcess) { continue }
        & taskkill.exe /PID ([int]$entry.pid) /T /F *> $null
    }

    & docker info --format '{{.ServerVersion}}' *> $null
    if ($LASTEXITCODE -eq 0) {
        & docker compose --env-file $composeDefaults -f $composePath stop mailpit presentation-converter | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'Support containers did not stop' }
    }
    if (Test-Path -LiteralPath $statePath -PathType Leaf) {
        Remove-Item -LiteralPath $statePath -Force
    }
    Write-Host 'StudyFlow da tat. Supabase van giu nguyen du lieu.'
    exit 0
} catch {
    Write-Host 'Khong the tat het StudyFlow. Mot vai tien trinh co the van dang chay.' -ForegroundColor Red
    try { [void](Read-Host 'Nhan Enter de dong cua so') } catch { }
    exit 1
}
