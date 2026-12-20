@echo off
cd /d C:\mahaa

echo Starting MAHAJOB backend...
cd backend
call .venv\Scripts\activate.bat
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 > NUL 2>&1 &
set BACKEND_PID=%!

echo Waiting for backend to start...
timeout /t 3 > NUL

echo Checking backend health...
curl -s http://127.0.0.1:8001/api/v1/health > NUL
if %errorlevel% equ 0 (
    echo Backend is running.
) else (
    echo Warning: Backend health check failed.
)

echo Setting environment variables...
set EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8001/api/v1
set EXPO_PUBLIC_API_BASE_URL_WEB=http://localhost:8001/api/v1

echo Starting Expo web server...
cd ..
npx expo start --web -- --port 19006 > NUL 2>&1 &
set EXPO_PID=%!

echo Waiting for Expo to start...
timeout /t 10 > NUL

echo Opening browser...
cmd /c start "" http://localhost:19006

echo MAHAJOB startup complete!
echo Backend: http://127.0.0.1:8001/api/v1
echo Web: http://localhost:19006
pause