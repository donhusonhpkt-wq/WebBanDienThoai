@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Cai Node.js 22.13 tro len. & pause & exit /b 1)
start "PhoneHub server" cmd /k "npm start"
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000/"
