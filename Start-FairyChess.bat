@echo off
title cheese.com Server (Port 8090)
echo ======================================================
echo   cheese.com - Local Server Starting on Port 8090
echo ======================================================
start "" http://localhost:8090
powershell -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8090
pause
