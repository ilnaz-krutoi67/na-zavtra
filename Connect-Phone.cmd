@echo off
setlocal
set "NoDefaultCurrentDirectoryInExePath=1"
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 22+ is required. & pause & exit /b 1)
node desktop\start.mjs --lan %*
if errorlevel 1 pause
