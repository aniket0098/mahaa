@echo off
cd C:\mahaa
powershell -Command "
if (-not (Test-Path 'C:\mahaa\platform-tools')) {
    Write-Host 'Downloading Android Platform Tools...'
    $url = 'https://dl.google.com/android/repository/platform-tools-windows-latest.zip'
    $out = 'C:\mahaa\platform-tools.zip'
    try {
        Invoke-WebRequest -Uri $url -OutFile $out
    } catch {
        Write-Host 'Failed to download from primary URL, trying alternate...'
        Invoke-WebRequest -Uri 'https://dl.google.com/android/repository/platform-tools_r30.0.4-windows.zip' -OutFile $out
    }
    Write-Host 'Extracting...'
    Get-CSharpArchive -Path $out -DestinationPath 'C:\mahaa' -Force
    Remove-Item $out
    Write-Host 'Platform tools installed.'
} else {
    Write-Host 'Platform tools already installed.'
}
"