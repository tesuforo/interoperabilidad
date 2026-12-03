@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js no esta instalado o no esta en PATH.
  echo Instala Node.js 18 o superior y vuelve a intentar.
  pause
  exit /b 1
)
node --use-system-ca -e "process.exit(0)" >nul 2>nul
if errorlevel 1 (
  echo Actualiza Node.js a una version compatible con --use-system-ca.
  pause
  exit /b 1
)
start "IHCE V4.1 - Servidor" cmd /k "node --use-system-ca server.js"
timeout /t 2 /nobreak >nul
start "" "http://localhost:4002"
exit
