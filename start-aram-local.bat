@echo off
cd /d %~dp0
echo Starting local ARAM server for Vinted actions...
if not exist node_modules (
  echo First run: installing dependencies, this takes a few minutes...
  call npm install
)
echo Keep this window open while you use Back Office Vinted functions.
echo Close it when you are done.
call npm run dev
pause
