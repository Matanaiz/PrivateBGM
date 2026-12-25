$ErrorActionPreference = 'Stop'
$package = Get-Content (Join-Path $PSScriptRoot '..\package.json') -Raw | ConvertFrom-Json
$exe = if ($env:PRIVATEBGM_EXE) { $env:PRIVATEBGM_EXE } else { Join-Path $PSScriptRoot "..\dist\PrivateBGM-Windows-$($package.version).exe" }
$frontendUrl = 'http://127.0.0.1:5274'
$backendApi = 'http://127.0.0.1:8182/api/footprints?page=1&size=1'
$before = @(Get-Process -Name 'PrivateBGM' -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
$created = @()
$main = $null

function Test-Ready([string]$url) {
    try {
        $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2
        return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
    }
    catch {
        return $false
    }
}

if ((Test-Ready $frontendUrl) -or (Test-Ready $backendApi)) {
    throw 'Test port 5274 or 8182 is already in use.'
}

Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
Remove-Item Env:PRIVATEBGM_PROJECT_ROOT -ErrorAction SilentlyContinue
Remove-Item Env:PORTABLE_EXECUTABLE_DIR -ErrorAction SilentlyContinue
Remove-Item Env:PORTABLE_EXECUTABLE_FILE -ErrorAction SilentlyContinue
$env:PRIVATEBGM_URL = $frontendUrl
$env:PRIVATEBGM_BACKEND_URL = $backendApi
$env:PRIVATEBGM_MANAGE_SERVICES = '1'
$env:SERVER_PORT = '8182'

try {
    $null = Start-Process -FilePath $exe -PassThru
    $deadline = (Get-Date).AddSeconds(120)
    $ready = $false
    do {
        Start-Sleep -Seconds 1
        $created = @(Get-Process -Name 'PrivateBGM' -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id })
        $main = $created | Where-Object { $_.MainWindowTitle -eq 'PrivateBGM' } | Select-Object -First 1
        $ready = $null -ne $main -and (Test-Ready $frontendUrl) -and (Test-Ready $backendApi)
    } until ($ready -or (Get-Date) -ge $deadline)

    if (-not $ready) {
        throw 'Portable executable did not start its window and isolated services within 120 seconds.'
    }

    $response = Invoke-RestMethod -Uri ($frontendUrl + '/api/footprints?page=1&size=1') -TimeoutSec 5
    if ($response.code -ne 0) {
        throw 'Frontend API proxy did not return a successful PrivateBGM response.'
    }
    Write-Output "PORTABLE_INTEGRATED_OK: PID=$($main.Id), Footprints=$($response.data.total)"
    $null = $main.CloseMainWindow()

    $stopDeadline = (Get-Date).AddSeconds(20)
    do {
        Start-Sleep -Seconds 1
    } until ((-not (Test-Ready $frontendUrl) -and -not (Test-Ready $backendApi)) -or (Get-Date) -ge $stopDeadline)
    if ((Test-Ready $frontendUrl) -or (Test-Ready $backendApi)) {
        throw 'Owned services did not stop after closing the portable app.'
    }
    Write-Output 'PORTABLE_OWNED_SERVICES_STOPPED'
}
finally {
    if ($null -ne $main -and -not $main.HasExited) {
        $null = $main.CloseMainWindow()
        Start-Sleep -Seconds 2
    }
    Get-Process -Name 'PrivateBGM' -ErrorAction SilentlyContinue |
        Where-Object { $before -notcontains $_.Id -and -not $_.HasExited } |
        Stop-Process -Force -ErrorAction SilentlyContinue
    foreach ($port in @(5274, 8182)) {
        Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty OwningProcess -Unique |
            ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }
    }
}
