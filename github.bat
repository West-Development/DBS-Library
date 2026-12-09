@echo off
setlocal
title Push DBS-Library to GitHub
cd /d "%~dp0"

set "GH_HOST=github.com"
set "GH_ORG=West-Development"
set "GH_REPO=DBS-Library"
set "REPO_URL=https://%GH_HOST%/%GH_ORG%/%GH_REPO%.git"

echo ============================================
echo   Uploading DBS-Library to GitHub
echo   Target: %REPO_URL%
echo ============================================
echo.

if exist "..\.git" rmdir /s /q "..\.git"

if not exist ".git" (
  git init
  git branch -M main
)

git rebase --abort >nul 2>&1
if exist ".git\rebase-merge" rmdir /s /q ".git\rebase-merge"
if exist ".git\rebase-apply" rmdir /s /q ".git\rebase-apply"
git checkout -B main >nul 2>&1

git config core.safecrlf false

git remote remove origin >nul 2>&1
git remote add origin "%REPO_URL%"

git config user.name >nul 2>&1 || git config user.name "WestDevs"
git config user.email >nul 2>&1 || git config user.email "westdevs@https://github.com"

if not exist "LICENSE" (
  echo Pulling existing LICENSE from GitHub...
  git pull origin main --allow-unrelated-histories --no-edit >nul 2>&1
)

set "MSG="
set /p "MSG=Enter commit message (press Enter for default): "
if "%MSG%"=="" set "MSG=Updated DBS-Library website and blueprints"

echo.
echo Staging files...
git add -A

echo Committing with message: "%MSG%"...
git commit -m "%MSG%"

echo.
echo Pushing to origin/main...
git push -u origin main --force

echo.
echo ============================================
echo   Finished! Refresh West-Development/DBS-Library
echo ============================================
pause
endlocal