param(
    [string]$AvdName = ""
)

$ErrorActionPreference = "Stop"
Write-Host "=== Katalogo — Iniciar Emulador Android & App ===" -ForegroundColor Cyan

$sdkRoot = $env:ANDROID_HOME
if (-not $sdkRoot) { $sdkRoot = $env:ANDROID_SDK_ROOT }
if (-not $sdkRoot) { $sdkRoot = Join-Path $env:LOCALAPPDATA "Android\Sdk" }

$emulatorExe = Join-Path $sdkRoot "emulator\emulator.exe"
$adbExe = Join-Path $sdkRoot "platform-tools\adb.exe"

if (-not (Test-Path $emulatorExe)) {
    Write-Host "Emulador não encontrado em: $emulatorExe" -ForegroundColor Red
    Write-Host "Instale o Android Studio / Android SDK ou defina ANDROID_HOME." -ForegroundColor Yellow
    exit 1
}

if (-not $AvdName) {
    $avds = & $emulatorExe -list-avds
    if (-not $avds) {
        Write-Host "Nenhum AVD criado no Android Studio." -ForegroundColor Red
        exit 1
    }
    $AvdName = ($avds | Select-Object -First 1).Trim()
}

Write-Host "Iniciando AVD: $AvdName..." -ForegroundColor Green
Start-Process -FilePath $emulatorExe -ArgumentList "-avd", $AvdName

Write-Host "Aguardando emulador ficar pronto..." -ForegroundColor Yellow
& $adbExe wait-for-device | Out-Null

$booted = ""
for ($i = 0; $i -lt 60; $i++) {
    $booted = (& $adbExe shell getprop sys.boot_completed 2>$null).Trim()
    if ($booted -eq "1") { break }
    Start-Sleep -Seconds 2
}

Write-Host "Emulador pronto! Iniciando Expo Metro (Android)..." -ForegroundColor Green
npm run android
