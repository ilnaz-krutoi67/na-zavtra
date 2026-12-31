@echo off
chcp 65001 >nul
node "%~dp0install.mjs" %*
if errorlevel 1 echo Не удалось установить модель. Обрати внимание на сообщение выше.
pause
