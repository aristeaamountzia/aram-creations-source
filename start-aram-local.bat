@echo off
setlocal
set "ARAM_LISTEN_HOST=127.0.0.1"
cd /d %~dp0
echo Starting local ARAM development server...
if not exist node_modules (
  echo First run: installing dependencies, this takes a few minutes...
  call npm install
)
echo Keep this window open while you use the local ARAM preview.
echo Close it when you are done.
call npm run dev
pause
