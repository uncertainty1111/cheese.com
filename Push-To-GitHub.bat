@echo off
cd /d "%~dp0"
set "PATH=%LOCALAPPDATA%\Programs\MinGit\cmd;%LOCALAPPDATA%\Programs\GCM;%LOCALAPPDATA%\Programs\Git\cmd;C:\Program Files\Git\cmd;%PATH%"
echo ======================================================
echo   cheese.com - GitHub Push (uncertainty1111/cheese.com)
echo ======================================================
git status -sb
echo.
echo Pushing main branch to GitHub (a browser login window may open)...
git push -u origin main
echo.
if %ERRORLEVEL% EQU 0 (
  echo [SUCCESS] Push complete! Check https://github.com/uncertainty1111/cheese.com
) else (
  echo [INFO] Please complete GitHub sign-in and run this file again.
)
pause
