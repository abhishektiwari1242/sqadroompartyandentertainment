@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 from https://nodejs.org/ first. & pause & exit /b 1)
start "" http://localhost:3000
node local.js
pause
