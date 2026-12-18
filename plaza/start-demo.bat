@echo off
cd /d "%~dp0"
title Plaza
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [X] Node.js is not installed.
  echo      Download the LTS version from https://nodejs.org then run this file again.
  echo.
  start https://nodejs.org
  pause
  exit /b
)
node -e "var v=process.versions.node.split('.');process.exit(v[0]*100+ +v[1]>=2213?0:1)"
if errorlevel 1 (
  echo  [X] Your Node.js is too old - need 22.13 or newer. Install the LTS version from https://nodejs.org
  pause
  exit /b
)
if not exist node_modules\express (
  echo  Installing... first time only, wait a minute
  call npm install
  if errorlevel 1 (
    echo.
    echo  [X] npm install failed. Send a screenshot of this window.
    pause
    exit /b
  )
)
echo.
echo  Plaza DEMO is starting... keep this window open. Close it to stop the site.
echo.
start "" http://localhost:3000
node server/index.js --demo
pause
