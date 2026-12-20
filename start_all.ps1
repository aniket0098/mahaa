# MAHAJOB Full Stack Startup Script
# Starts both backend and opens the web app in browser

# Kill any existing Python processes on port 8001
Kill -ProcessName python -ErrorAction SilentlyContinue

# Start the backend
Write-Host "Starting Mahaa API backend..." -ForegroundColor Cyan
cd C:\mahaa\backend
& .\start_backend.bat &
$backendPid = $LASTEXITCODE

# Wait for backend to start
Start-Sleep -Seconds 3

# Verify backend is running
$healthCheck = try { Invoke-WebRequest -Uri 'http://127.0.0.1:8001/api/v1/health' -UseBasicParsing -ErrorAction Stop }
Write-Host "Backend health: $($healthCheck.StatusCode)" -ForegroundColor Green

# Set environment variables for the web app
Write-Host "Starting Expo web server..." -ForegroundColor Cyan
$env:EXPO_PUBLIC_API_BASE_URL = "http://127.0.0.1:8001/api/v1"
$env:EXPO_PUBLIC_API_BASE_URL_WEB = "http://localhost:8001/api/v1"

# Start the web server in the background
$expoProc = Start-Process -FilePath "npx" -ArgumentList "expo start --web" -NoNewWindow -PassThru -ErrorAction Stop

# Wait for expo to start
Start-Sleep -Seconds 10

# Open the browser
Write-Host "Opening browser..." -ForegroundColor Cyan
Start-Process "http://localhost:19006"

Write-Host "MAHAJOB is running! Check the browser." -ForegroundColor Green