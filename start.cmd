@echo off
cd /d "%~dp0"
echo Niel Luxury saytini isledirem...
start "" http://localhost:8081/admin/
node server.js 8081
pause
