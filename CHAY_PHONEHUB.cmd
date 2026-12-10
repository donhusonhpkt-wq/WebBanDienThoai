@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Cai Node.js 24 LTS. & pause & exit /b 1)
if not exist node_modules\pg (echo Chay npm ci truoc khi mo PhoneHub. & pause & exit /b 1)
if not exist .env if not defined DATABASE_URL (echo Cau hinh DATABASE_URL theo README.md. & pause & exit /b 1)
start "PhoneHub server" cmd /k "npm start"
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000/"
