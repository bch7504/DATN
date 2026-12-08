# Start StudyFlow on demand from a desktop shortcut.
# Args: -StatusOnly (optional, default false) inspects runtime without starting it;
#       -Dev (optional, default false) keeps Next.js hot reload instead of the faster
#       production build. Source changes in production require another Start run.
# Input: this checkout, .env.supabase, installed Node/Java/Python/Docker, and an already
#        provisioned Supabase project. Never reads or prints the private config here;
#        the existing per-service launcher consumes it when a service needs starting.
# Output: exit 0 when all services respond, exit 2 when login works but AI is
#         unavailable, or exit 1 when the core application cannot become healthy.
# Side effects: builds Web when source changed, starts missing StudyFlow services,
#               Mailpit and PPTX converter;
#               records process IDs in LocalAppData and opens the login page after
#               startup. A valid browser session redirects to its dashboard.
# Errors: missing dependency, occupied port, failed service/health check. It does not
#         migrate, seed, or switch the application to a local database.
[CmdletBinding()]
param([switch]$StatusOnly, [switch]$Dev)

$ErrorActionPreference = 'Stop'
$repoRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$webDirectory = Join-Path $repoRoot 'apps\web'
$runtimeDirectory = Join-Path $env:LOCALAPPDATA 'StudyFlow'
$statePath = Join-Path $runtimeDirectory 'desktop-runtime.json'
$configPath = Join-Path $repoRoot '.env.supabase'
$pythonPath = Join-Path $repoRoot 'services\ai\.venv\Scripts\python.exe'
$launcherPath = Join-Path $repoRoot 'scripts\supabase_run.py'
$composePath = Join-Path $repoRoot 'infrastructure\docker\compose.database.yml'
$composeDefaults = Join-Path $repoRoot 'infrastructure\docker\database.defaults'
$stage = 'kiem tra he thong'

# Args: Port, TCP port number. Input: local listening sockets. Output: owning process
# or $null. Errors: no listener is normal; OS query errors propagate.
function Get-StudyFlowListenerProcess {
    param([Parameter(Mandatory = $true)][int]$Port)
    $socket = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if ($null -eq $socket) { return $null }
    return Get-CimInstance Win32_Process -Filter "ProcessId = $($socket.OwningProcess)" -ErrorAction Stop
}

# Args: Service (web/backend/ai/worker), Process (WMI process). Input: process name and
# command line only. Output: boolean ownership check. Errors: unsupported service throws.
function Test-StudyFlowProcess {
    param([Parameter(Mandatory = $true)][string]$Service,
          [Parameter(Mandatory = $true)]$Process)
    $command = [string]$Process.CommandLine
    switch ($Service) {
        'web' {
            return $Process.Name -eq 'node.exe' -and
                $command.IndexOf($repoRoot, [StringComparison]::OrdinalIgnoreCase) -ge 0 -and
                $command -match 'next'
        }
        'backend' { return $Process.Name -eq 'java.exe' -and $command -match 'com\.studyflow' }
        'ai' { return $Process.Name -eq 'python.exe' -and $command -match 'uvicorn' -and $command -match 'app\.asgi:app' }
        'worker' { return $Process.Name -eq 'python.exe' -and $command -match 'app\.workers\.documents' }
        default { throw 'Unsupported StudyFlow service' }
    }
}

# Args: verified Web listener process. Input: its local parent process chain only.
# Output: mode (dev/start/unknown) and launcher PID; no command line is returned.
# Errors: missing parent processes produce unknown mode; OS lookup errors propagate.
function Get-StudyFlowWebMode {
    param([Parameter(Mandatory = $true)]$Process)
    $current = $Process
    for ($depth = 0; $depth -lt 4 -and $null -ne $current; $depth++) {
        if ([string]$current.CommandLine -match '(?i)\bnext"?\s+(dev|start)\b') {
            return @{ mode = $matches[1].ToLowerInvariant(); pid = [int]$current.ProcessId }
        }
        $current = Get-CimInstance Win32_Process -Filter "ProcessId = $($current.ParentProcessId)" -ErrorAction SilentlyContinue
    }
    return @{ mode = 'unknown'; pid = $null }
}

# Args: none. Input: Web source/config timestamps and Next's build marker metadata.
# Output: true when the production build exists and is newer than source. Errors: file
# access errors propagate. It does not open generated Web files or private config.
function Test-StudyFlowWebBuildCurrent {
    $buildMarker = Join-Path $webDirectory '.next\BUILD_ID'
    if (-not (Test-Path -LiteralPath $buildMarker -PathType Leaf)) { return $false }
    $builtAt = (Get-Item -LiteralPath $buildMarker).LastWriteTimeUtc
    foreach ($folder in @('src', 'public')) {
        $path = Join-Path $webDirectory $folder
        if (-not (Test-Path -LiteralPath $path -PathType Container)) { continue }
        $newer = Get-ChildItem -LiteralPath $path -Recurse -File |
            Where-Object { $_.LastWriteTimeUtc -gt $builtAt } | Select-Object -First 1
        if ($null -ne $newer) { return $false }
    }
    foreach ($name in @('package.json', 'package-lock.json', 'next.config.ts',
                        'next.config.mjs', 'tsconfig.json', 'postcss.config.mjs')) {
        $path = Join-Path $webDirectory $name
        if ((Test-Path -LiteralPath $path -PathType Leaf) -and
            (Get-Item -LiteralPath $path).LastWriteTimeUtc -gt $builtAt) { return $false }
    }
    return $true
}

# Args: none. Input: Python process table. Output: first document worker or $null.
# Errors: OS query errors propagate; this function does not inspect worker data.
function Get-StudyFlowWorkerProcess {
    return Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" -ErrorAction Stop |
        Where-Object { Test-StudyFlowProcess -Service 'worker' -Process $_ } |
        Select-Object -First 1
}

# Args: Service in ai/worker/backend. Input: private config path, existing launcher.
# Output: launcher PID; caller waits for the actual service. Errors: failed launch or
# malformed launcher response throws. Side effect: starts one hidden service only.
function Start-StudyFlowService {
    param([Parameter(Mandatory = $true)][ValidateSet('ai', 'worker', 'backend')][string]$Service)
    $response = & $pythonPath $launcherPath --config $configPath --service $Service | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or $response.service -ne $Service -or -not $response.launcher_pid) {
        throw "Failed to start $Service"
    }
    return [int]$response.launcher_pid
}

# Args: Port and timeout seconds. Input: local socket table. Output: matching process.
# Errors: timeout or unrelated process on the port throws; caller stops startup.
function Wait-StudyFlowPort {
    param([Parameter(Mandatory = $true)][int]$Port,
          [Parameter(Mandatory = $true)][string]$Service,
          [Parameter(Mandatory = $true)][int]$TimeoutSeconds)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    do {
        $process = Get-StudyFlowListenerProcess -Port $Port
        if ($null -ne $process) {
            if (-not (Test-StudyFlowProcess -Service $Service -Process $process)) {
                throw "Port $Port is occupied by another application"
            }
            return $process
        }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    throw "Timed out waiting for $Service on port $Port"
}

# Args: Service name and WMI process. Input: verified StudyFlow process. Output: PID,
# name and creation ticks, without command line or credentials. Errors: none.
function New-StudyFlowStateEntry {
    param([Parameter(Mandatory = $true)][string]$Service,
          [Parameter(Mandatory = $true)]$Process)
    return @{ service = $Service; pid = [int]$Process.ProcessId;
        createdTicks = [long]$Process.CreationDate.ToUniversalTime().Ticks;
        name = [string]$Process.Name }
}

# Args: ConfigPath, required path to the private Supabase runtime file.
# Input: only DATABASE_URL, AI_DATABASE_URL and STORAGE_ENDPOINT from that file.
# Output: void when all three hosts belong to Supabase; never prints values.
# Errors: missing, malformed or non-Supabase endpoint throws before any service starts.
function Assert-StudyFlowSupabaseConfig {
    param([Parameter(Mandatory = $true)][string]$ConfigPath)
    $wanted = @('DATABASE_URL', 'AI_DATABASE_URL', 'STORAGE_ENDPOINT')
    $values = @{}
    Get-Content -LiteralPath $ConfigPath -Encoding UTF8 | ForEach-Object {
        if ($_ -match '^\s*([A-Z_]+)\s*=\s*(.*)$' -and $wanted -contains $matches[1]) {
            $values[$matches[1]] = $matches[2].Trim().Trim('"').Trim("'")
        }
    }
    if ($values.Count -ne $wanted.Count) { throw 'Supabase runtime endpoints are missing' }
    $javaMatch = [regex]::Match([string]$values['DATABASE_URL'], '^jdbc:postgresql://(?<host>[^/:?]+)')
    $aiMatch = [regex]::Match([string]$values['AI_DATABASE_URL'], '^[a-zA-Z0-9+]+://(?:[^@/]+@)?(?<host>[^:/?]+)')
    $storageHost = try { ([uri]$values['STORAGE_ENDPOINT']).Host } catch { '' }
    foreach ($hostName in @($javaMatch.Groups['host'].Value, $aiMatch.Groups['host'].Value, $storageHost)) {
        if ($hostName -notmatch '(^|\.)supabase\.(co|com)$') {
            throw 'Runtime must use Supabase database and storage endpoints'
        }
    }
}

# Args: none. Input: verified process entries accumulated by this launcher.
# Output: void; updates the local PID state used by the Stop shortcut.
# Errors: file-system failures propagate. It stores no command lines or credentials.
function Save-StudyFlowState {
    New-Item -ItemType Directory -Path $runtimeDirectory -Force | Out-Null
    @{ version = 1; repoRoot = $repoRoot; processes = @($script:trackedEntries.Values) } |
        ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $statePath -Encoding UTF8
}

# Args: none. Input: Docker CLI and local daemon.
# Output: boolean readiness. Errors: missing CLI or unavailable daemon returns false.
# Side effects: none; native stderr is discarded while Docker starts.
function Test-StudyFlowDockerReady {
    try {
        $ErrorActionPreference = 'Continue'
        & docker info --format '{{.ServerVersion}}' 2>$null | Out-Null
        return $LASTEXITCODE -eq 0
    } catch {
        return $false
    }
}

try {
    $existingWeb = Get-StudyFlowListenerProcess -Port 3000
    $existingAi = Get-StudyFlowListenerProcess -Port 8001
    $existingBackend = Get-StudyFlowListenerProcess -Port 8088
    foreach ($item in @(@('web', $existingWeb), @('ai', $existingAi), @('backend', $existingBackend))) {
        if ($null -ne $item[1] -and -not (Test-StudyFlowProcess -Service $item[0] -Process $item[1])) {
            throw "Port of $($item[0]) is occupied by another application"
        }
    }
    $existingWorker = Get-StudyFlowWorkerProcess
    if ($StatusOnly) {
        foreach ($item in @(@('Web', $existingWeb), @('Backend', $existingBackend),
                           @('AI API', $existingAi), @('AI worker', $existingWorker))) {
            $status = if ($null -eq $item[1]) { 'stopped' } else { 'running' }
            Write-Host "$($item[0]): $status"
        }
        exit 0
    }

    if (-not (Test-Path -LiteralPath $configPath -PathType Leaf) -or
        -not (Test-Path -LiteralPath $pythonPath -PathType Leaf)) {
        throw 'Runtime config or Python environment is missing'
    }
    $stage = 'kiem tra cau hinh Supabase'
    Assert-StudyFlowSupabaseConfig -ConfigPath $configPath

    $desiredWebMode = if ($Dev) { 'dev' } else { 'start' }
    $webBuildNeeded = -not $Dev -and -not (Test-StudyFlowWebBuildCurrent)
    if ($null -ne $existingWeb) {
        $webMode = Get-StudyFlowWebMode -Process $existingWeb
        if ($webMode.mode -eq 'unknown') {
            throw 'Cannot identify the running StudyFlow Web mode'
        }
        if ($webMode.mode -ne $desiredWebMode -or $webBuildNeeded) {
            $stage = 'chuyen che do Next.js Web'
            & taskkill.exe /PID ([int]$webMode.pid) /T /F | Out-Null
            if ($LASTEXITCODE -ne 0) { throw 'Could not stop the existing StudyFlow Web process' }
            $webStopDeadline = (Get-Date).AddSeconds(20)
            do {
                $existingWeb = Get-StudyFlowListenerProcess -Port 3000
                if ($null -eq $existingWeb) { break }
                Start-Sleep -Seconds 1
            } while ((Get-Date) -lt $webStopDeadline)
            if ($null -ne $existingWeb) { throw 'StudyFlow Web did not release port 3000' }
        }
    }

    $script:trackedEntries = [ordered]@{}
    foreach ($item in @(@('web', $existingWeb), @('ai', $existingAi),
                       @('backend', $existingBackend), @('worker', $existingWorker))) {
        if ($null -ne $item[1]) {
            $script:trackedEntries[$item[0]] = New-StudyFlowStateEntry -Service $item[0] -Process $item[1]
        }
    }
    Save-StudyFlowState

    if ($webBuildNeeded) {
        $stage = 'build Next.js Web production'
        $previousApiUrl = $env:NEXT_PUBLIC_API_URL
        $previousErrorPreference = $ErrorActionPreference
        $buildExitCode = 1
        try {
            $env:NEXT_PUBLIC_API_URL = 'http://127.0.0.1:8088/api/v1'
            $ErrorActionPreference = 'Continue'
            Push-Location $webDirectory
            try {
                & npm.cmd run build
                $buildExitCode = $LASTEXITCODE
            } finally { Pop-Location }
        } finally {
            $env:NEXT_PUBLIC_API_URL = $previousApiUrl
            $ErrorActionPreference = $previousErrorPreference
        }
        if ($buildExitCode -ne 0 -or -not (Test-StudyFlowWebBuildCurrent)) {
            throw 'Next.js production build failed'
        }
    }

    $stage = 'Next.js Web va trang dang nhap'
    if ($null -eq $existingWeb) {
        $previousApiUrl = $env:NEXT_PUBLIC_API_URL
        try {
            $env:NEXT_PUBLIC_API_URL = 'http://127.0.0.1:8088/api/v1'
            $webCommand = if ($Dev) {
                'npm.cmd run dev -- --hostname 127.0.0.1'
            } else {
                'npm.cmd run start -- --hostname 127.0.0.1'
            }
            Start-Process -FilePath $env:ComSpec -ArgumentList @('/d', '/c', $webCommand) `
                -WorkingDirectory $webDirectory -WindowStyle Hidden | Out-Null
        } finally {
            $env:NEXT_PUBLIC_API_URL = $previousApiUrl
        }
    }
    $webProcess = Wait-StudyFlowPort -Port 3000 -Service 'web' -TimeoutSeconds 120
    $script:trackedEntries['web'] = New-StudyFlowStateEntry -Service 'web' -Process $webProcess
    Save-StudyFlowState
    $loginDeadline = (Get-Date).AddSeconds(60)
    $loginReady = $false
    do {
        try {
            $page = Invoke-WebRequest -Uri 'http://127.0.0.1:3000/login' -UseBasicParsing -TimeoutSec 10
            $loginReady = $page.StatusCode -eq 200
        } catch { }
        if (-not $loginReady) { Start-Sleep -Seconds 2 }
    } while (-not $loginReady -and (Get-Date) -lt $loginDeadline)
    if (-not $loginReady) { throw 'Login page did not become ready' }
    Write-Host 'Trang dang nhap da san sang.'

    $stage = 'Docker Desktop va dich vu ho tro'
    if (-not (Test-StudyFlowDockerReady)) {
        $dockerDesktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
        if (-not (Test-Path -LiteralPath $dockerDesktop -PathType Leaf)) { throw 'Docker Desktop is missing' }
        Start-Process -FilePath $dockerDesktop -WindowStyle Hidden
        $dockerDeadline = (Get-Date).AddMinutes(3)
        do {
            Start-Sleep -Seconds 3
            $dockerReady = Test-StudyFlowDockerReady
        } while (-not $dockerReady -and (Get-Date) -lt $dockerDeadline)
        if (-not $dockerReady) { throw 'Docker Desktop did not become ready' }
    }
    $ErrorActionPreference = 'Continue'
    try {
        & docker compose --env-file $composeDefaults -f $composePath up -d --wait mailpit presentation-converter 2>&1 | Out-Null
        $composeExitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = 'Stop'
    }
    if ($composeExitCode -ne 0) { throw 'Mailpit or presentation converter failed' }

    $stage = 'Java backend'
    if ($null -eq $existingBackend) { [void](Start-StudyFlowService -Service 'backend') }
    $backendProcess = Wait-StudyFlowPort -Port 8088 -Service 'backend' -TimeoutSeconds 180
    $script:trackedEntries['backend'] = New-StudyFlowStateEntry -Service 'backend' -Process $backendProcess
    Save-StudyFlowState

    $stage = 'kiem tra Java backend'
    $healthDeadline = (Get-Date).AddSeconds(180)
    $backendReady = $false
    do {
        try {
            $health = Invoke-WebRequest -Uri 'http://127.0.0.1:8088/actuator/health' -UseBasicParsing -TimeoutSec 20
            if ($health.StatusCode -eq 200) { $backendReady = $true; break }
        } catch { }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $healthDeadline)
    if (-not $backendReady) { throw 'Backend health check failed' }

    $stage = 'AI API va worker'
    try {
        if ($null -eq $existingAi) { [void](Start-StudyFlowService -Service 'ai') }
        $aiProcess = Wait-StudyFlowPort -Port 8001 -Service 'ai' -TimeoutSeconds 90
        $script:trackedEntries['ai'] = New-StudyFlowStateEntry -Service 'ai' -Process $aiProcess
        Save-StudyFlowState
        $workerProcess = Get-StudyFlowWorkerProcess
        if ($null -eq $workerProcess) {
            [void](Start-StudyFlowService -Service 'worker')
            $workerDeadline = (Get-Date).AddSeconds(30)
            do {
                Start-Sleep -Seconds 2
                $workerProcess = Get-StudyFlowWorkerProcess
            } while ($null -eq $workerProcess -and (Get-Date) -lt $workerDeadline)
            if ($null -eq $workerProcess) { throw 'Document worker did not become ready' }
        }
        Start-Sleep -Seconds 3
        $workerProcess = Get-StudyFlowWorkerProcess
        if ($null -eq $workerProcess) { throw 'Document worker exited after startup' }
        $script:trackedEntries['worker'] = New-StudyFlowStateEntry -Service 'worker' -Process $workerProcess
        Save-StudyFlowState
    } catch {
        Write-Host 'Web va Backend da san sang; AI worker chua chay. Chuc nang xu ly tai lieu se chua hoat dong.' -ForegroundColor Yellow
        Start-Process -FilePath 'http://127.0.0.1:3000/login'
        exit 2
    }
    Write-Host 'StudyFlow da san sang.'
    Start-Process -FilePath 'http://127.0.0.1:3000/login'
    exit 0
} catch {
    Write-Host "Khong the bat StudyFlow tai buoc: $stage" -ForegroundColor Red
    if ($stage -eq 'Docker Desktop va dich vu ho tro') {
        Write-Host 'Docker Desktop hoac container ho tro chua san sang. Kiem tra Docker Desktop.'
    } elseif ($stage -eq 'kiem tra Java backend') {
        Write-Host 'Java da mo cong nhung health check chua tra HTTP 200. Kiem tra ket noi Supabase.'
    } else {
        Write-Host 'Kiem tra Docker Desktop, ket noi Supabase va ten file .env.supabase.'
    }
    try { [void](Read-Host 'Nhan Enter de dong cua so') } catch { }
    exit 1
}
