@echo off
setlocal

where node >nul 2>&1

if errorlevel 1 (
    echo ERROR: Node.js is not installed.
    exit /b 1
)

node "%~dp0tools\grapher\grapher.js" %*

exit /b %errorlevel%