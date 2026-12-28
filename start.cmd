@echo off
setlocal
pushd "%~dp0"
if exist "dist\index.html" (
    powershell.exe -NoProfile -File ".\scripts\start.ps1" -SkipBuild
) else (
    powershell.exe -NoProfile -File ".\scripts\start.ps1"
)
if errorlevel 1 pause
popd
