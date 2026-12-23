@echo off
cd /d %~dp0
echo Starting local ARAM server for Vinted actions...
echo Keep this window open while you use Back Office Vinted functions.
echo Close it when you are done.
call npm run dev
pause
