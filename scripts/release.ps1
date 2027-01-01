# Builds the Windows installer and the signed Android APK of a pushed tag on this PC and opens a
# draft release. The macOS disk images need a Mac: they come from .circleci/config.yml, or from
# .github/workflows/macos.yml if CircleCI fails (AGENTS.md, Release).
#   powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Tag v1.2.3 [-DryRun]
# -DryRun builds and checks everything and stops before the release.
# Needs git, gh (signed in), Node.js 22+, JAVA_HOME (JDK 21), ANDROID_HOME, and the signing key:
# android\keystore.properties of this clone, or the file that KEYSTORE_PROPERTIES names.
param([Parameter(Mandatory)][string]$Tag, [switch]$DryRun)
$ErrorActionPreference = 'Stop'
$repo = 'tessellators/tessellators-player'
$appId = 'io.github.tessellators.player'
$certificate = 'C1:1C:BC:20:50:BA:49:9E:62:CB:97:BC:3D:96:CD:03:5A:72:5C:67:EF:3C:93:6B:EE:C0:DC:E0:7E:19:1F:21'
$utf8 = New-Object Text.UTF8Encoding $false

function Invoke-Step([string]$Name, [scriptblock]$Command) {
    Write-Host "`n== $Name" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "FAILED: $Name (exit code $LASTEXITCODE)" }
}

# --- before anything is built ---
if ($Tag -cnotmatch '^v(\d+)\.(\d+)\.(\d+)(-beta)?$') { throw "Not a release tag: $Tag" }
$version = $Tag.Substring(1)
# the same rule as in android/app/build.gradle.kts
$stable = if ($Matches[4]) { 0 } else { 9 }
$versionCode = ([int]$Matches[1] * 10000 + [int]$Matches[2] * 100 + [int]$Matches[3]) * 10 + $stable
$preRelease = [int]$Matches[1] -ge 1 -and $stable -eq 0

if (-not $env:JAVA_HOME) { throw 'Set JAVA_HOME to a JDK 21.' }
if (-not $env:ANDROID_HOME) { throw 'Set ANDROID_HOME to the Android SDK.' }
$buildTools = Join-Path $env:ANDROID_HOME 'build-tools\37.0.0'

$keyFile = $env:KEYSTORE_PROPERTIES
if (-not $keyFile) { $keyFile = Join-Path (Split-Path $PSScriptRoot -Parent) 'android\keystore.properties' }
if (-not (Test-Path $keyFile)) { throw 'No keystore.properties found, so the APK cannot be signed. Never create a new key.' }
$keyFile = (Resolve-Path $keyFile).Path
$storeFile = Get-Content $keyFile | Where-Object { $_ -match '^\s*storeFile\s*=' } | Select-Object -First 1
$storeFile = ($storeFile -replace '^\s*storeFile\s*=\s*', '').Trim() -replace '\\(.)', '$1'
if (-not [IO.Path]::IsPathRooted($storeFile)) { $storeFile = Join-Path (Split-Path $keyFile -Parent) $storeFile }
if (-not (Test-Path $storeFile)) { throw 'The keystore that keystore.properties names does not exist. Never create a new key.' }

$releases = gh release list --repo $repo --limit 200 --json tagName,isDraft
if ($LASTEXITCODE -ne 0) { throw 'Cannot read the releases on GitHub.' }
$existing = ($releases | ConvertFrom-Json) | Where-Object { $_.tagName -eq $Tag }
if ($existing -and -not $DryRun) {
    if ($existing.isDraft) { throw "A draft for $Tag exists. Delete it first." }
    throw "$Tag is published. A published release is never changed."
}

# --- build from a fresh clone of the pushed tag, never from the working copy ---
$work = Join-Path ([IO.Path]::GetTempPath()) ("player-$version-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
$src = Join-Path $work 'src'
$assets = Join-Path $work 'assets'
New-Item -ItemType Directory $assets | Out-Null
Invoke-Step "Clone $Tag" { git -c advice.detachedHead=false clone --quiet --depth 1 --branch $Tag "https://github.com/$repo.git" $src }
$packageVersion = (Get-Content (Join-Path $src 'desktop\package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ($packageVersion -cne $version) { throw "Tag $Tag does not match version $packageVersion in desktop/package.json." }

$exe = "Tessellators-Player-Setup-$version.exe"
$apk = "Tessellators-Player-$version.apk"

Push-Location (Join-Path $src 'desktop')
try {
    Invoke-Step 'Windows: install from the lockfile' { npm.cmd ci }
    Invoke-Step 'Windows: build' { npm.cmd run build }
    # not code-signed yet: never pick up a stray certificate from this PC
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    Invoke-Step 'Windows: installer' { npx.cmd electron-builder --win --publish never }
    Invoke-Step 'Windows: name inside the app' { node scripts/check-name.mjs }
    Invoke-Step 'Windows: sizes' { npm.cmd run size -- renderer; if ($LASTEXITCODE -eq 0) { npm.cmd run size -- installers dist } }
    Copy-Item "dist\$exe" $assets
} finally { Pop-Location }

Push-Location (Join-Path $src 'android')
$before = $env:KEYSTORE_PROPERTIES
try {
    $env:KEYSTORE_PROPERTIES = $keyFile
    Invoke-Step 'Android: signed release build' { .\gradlew.bat :app:assembleRelease --no-daemon --no-build-cache }
    Copy-Item 'app\build\outputs\apk\release\app-release.apk' (Join-Path $assets $apk)
} finally {
    $env:KEYSTORE_PROPERTIES = $before
    Pop-Location
}

# --- check the APK ---
$apkPath = Join-Path $assets $apk
Invoke-Step 'Android: signature' { & "$buildTools\apksigner.bat" verify $apkPath }
$digests = @(& "$buildTools\apksigner.bat" verify --print-certs $apkPath |
    Where-Object { $_ -match 'certificate SHA-256 digest:\s*([0-9a-f]{64})' } | ForEach-Object { $Matches[1] } | Select-Object -Unique)
if ($digests.Count -ne 1 -or $digests[0] -ne $certificate.Replace(':', '')) { throw 'The APK is signed with another certificate.' }
$badging = (& "$buildTools\aapt2.exe" dump badging $apkPath | Select-Object -First 1)
if ($badging -cnotmatch "^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'") { throw 'Cannot read the APK.' }
if ($Matches[1] -cne $appId -or [int]$Matches[2] -ne $versionCode -or $Matches[3] -cne $version) { throw "Wrong app ID or version in the APK: $badging" }
Write-Host "ok    $appId $version ($versionCode), certificate matches"
Invoke-Step 'Android: size' { node (Join-Path $src 'desktop\scripts\check-size.mjs') installers $assets }

# --- checksums: "hash  name" with LF line ends, as sha256sum reads them ---
$sums = foreach ($f in $exe, $apk) { (Get-FileHash (Join-Path $assets $f) -Algorithm SHA256).Hash.ToLower() + "  $f`n" }
[IO.File]::WriteAllText((Join-Path $assets 'SHA256SUMS.txt'), -join $sums, $utf8)

# --- release notes: the changelog section below a download table ---
$url = "https://github.com/$repo/releases/download/$Tag"
$changes = New-Object Collections.Generic.List[string]
$inSection = $false
foreach ($line in [IO.File]::ReadAllLines((Join-Path $src 'CHANGELOG.md'), $utf8)) {
    if ($line.StartsWith('## [')) { $inSection = $line.StartsWith("## [$version]"); continue }
    if ($inSection) { $changes.Add($line) }
}
$changes = ($changes -join "`n").Trim()
if (-not $changes) { throw "CHANGELOG.md has no section for $version." }
$notes = @(
    '## Downloads'
    ''
    '| App | System | Download |'
    '|---|---|---|'
    "| Desktop | Windows 10 and 11 (64-bit) | [$exe]($url/$exe) |"
    # replaced with the two disk images when they are added to the draft
    '| Desktop | macOS 13+ | follows shortly |'
    "| Android | Android 13+ | [$apk]($url/$apk) |"
    ''
    "Checksums: [SHA256SUMS.txt]($url/SHA256SUMS.txt)."
    ''
    '**Android.** Open the APK on the phone and allow your browser or file manager to install unknown apps when asked. Updates install over the previous version. Signing certificate SHA-256, to check with `apksigner verify --print-certs` or AppVerifier:'
    ''
    ('`' + $certificate + '`')
    ''
    '**First start.** The apps are not code-signed yet. Windows SmartScreen: choose *More info*, then *Run anyway*. macOS: open the app once, then *System Settings > Privacy & Security > Open Anyway*; if it keeps coming back, run `xattr -cr "/Applications/Player.app"` in Terminal. Only do this if you trust the download.'
    ''
    "## What's new"
    ''
    $changes
)
$notesFile = Join-Path $work 'notes.md'
[IO.File]::WriteAllText($notesFile, ($notes -join "`n") + "`n", $utf8)
Remove-Item $src -Recurse -Force

if ($DryRun) {
    Write-Host "`nDry run finished, no release was made. Files and notes: $work" -ForegroundColor Green
    exit 0
}

# From v1.0.0 on a beta is a pre-release. A 0.x beta is not, or the update check would skip it.
$options = @('--draft', '--verify-tag', '--title', "Player $version", '--notes-file', $notesFile)
if ($preRelease) { $options += '--prerelease' }
$files = $exe, $apk, 'SHA256SUMS.txt' | ForEach-Object { Join-Path $assets $_ }
Invoke-Step 'Draft release' { gh release create $Tag @files --repo $repo @options }
Write-Host "`nDraft for $Tag is ready. Next: get the macOS disk images from CircleCI (AGENTS.md, Release). Do not publish without them." -ForegroundColor Green
