# All checks before a merge, on this PC: tests, builds, size budgets and dependency scans.
# Stops at the first failure.
#   powershell -ExecutionPolicy Bypass -File scripts\check.ps1 [-Only desktop|android]
# Needs Node.js 22+; for Android JAVA_HOME (JDK 21) and the SDK (ANDROID_HOME or android\local.properties).
param([ValidateSet('desktop', 'android')][string]$Only)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent

function Invoke-Step([string]$Name, [scriptblock]$Command) {
    Write-Host "`n== $Name" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "FAILED: $Name (exit code $LASTEXITCODE)" }
}

function Test-DemoServer {
    $client = New-Object Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', 8099); return $true } catch { return $false } finally { $client.Dispose() }
}

function Invoke-UiTest {
    if (Test-DemoServer) { throw 'Port 8099 is in use. Stop the running demo server: the test needs a fresh one.' }
    # every run starts like a first start of the app
    if (Test-Path .uitest) { Remove-Item .uitest -Recurse -Force }
    $mock = Start-Process node -ArgumentList 'mock/ma-mock.mjs' -PassThru -WindowStyle Hidden
    try {
        for ($i = 0; -not (Test-DemoServer); $i++) {
            if ($mock.HasExited -or $i -ge 30) { throw 'The demo server did not start.' }
            Start-Sleep -Seconds 1
        }
        Invoke-Step 'Desktop: interface test against the demo server' { npm.cmd run test:ui }
    } finally {
        if (-not $mock.HasExited) { Stop-Process -Id $mock.Id -Force }
    }
}

if ($Only -ne 'android') {
    Push-Location (Join-Path $repo 'desktop')
    try {
        Invoke-Step 'Desktop: install from the lockfile' { npm.cmd ci }
        Invoke-Step 'Desktop: unit tests' { npm.cmd run test:unit }
        Invoke-Step 'Desktop: type check and build' { npm.cmd run build }
        Invoke-Step 'Desktop: size of the interface code' { npm.cmd run size -- renderer }
        Invoke-UiTest
        Invoke-Step 'Desktop: dependency scan' { node scripts/audit-shipped.mjs }
    } finally { Pop-Location }
}

if ($Only -ne 'desktop') {
    if (-not $env:JAVA_HOME) { throw 'Set JAVA_HOME to a JDK 21.' }
    Push-Location (Join-Path $repo 'android')
    try {
        # an old APK must not pass the size check in place of the new one
        if (Test-Path app/build/outputs/apk) { Remove-Item app/build/outputs/apk -Recurse -Force }
        Invoke-Step 'Android: build, test, lint and minified release build' {
            .\gradlew.bat :app:assembleDebug :app:testDebugUnitTest :app:lintDebug :app:assembleRelease --stacktrace
        }
        Invoke-Step 'Android: size of the APK' { node ../desktop/scripts/check-size.mjs installers app/build/outputs/apk/release }
        Invoke-Step 'Android: dependency scan' {
            $deps = .\gradlew.bat -q :app:dependencies --configuration releaseRuntimeClasspath
            if ($LASTEXITCODE -ne 0) { return }
            # Windows PowerShell writes UTF-16 with ">", which the scan cannot read
            $list = Join-Path (Get-Location) 'app/build/deps.txt'
            [IO.File]::WriteAllLines($list, [string[]]$deps, (New-Object Text.UTF8Encoding $false))
            node scripts/audit.mjs $list
        }
    } finally { Pop-Location }
}

Write-Host "`nAll checks passed." -ForegroundColor Green
