@echo off
setlocal EnableExtensions DisableDelayedExpansion
title 585 Radio - Build and launch RocCity
set "PROJECT=%~dp0RocCity.uproject"
set "UE="
set "DEFAULT_UE=%ProgramFiles%\Epic Games\UE_5.5"
for %%I in ("%~dp0..\..") do set "REPO=%%~fI"
set "DATA=%~dp0Content\WorldData"
set "LOGDIR=%LOCALAPPDATA%\585Radio"
set "LOG=%LOGDIR%\RocCityBuild.log"

echo 585 Radio - Rochester Downtown
echo.
if not exist "%PROJECT%" goto missingproject
if exist "%DEFAULT_UE%\Engine\Binaries\Win64\UnrealEditor.exe" set "UE=%DEFAULT_UE%"
if defined UE goto foundengine
for /f "tokens=2,*" %%A in ('reg query "HKLM\SOFTWARE\EpicGames\Unreal Engine\5.5" /v InstalledDirectory 2^>nul ^| find "REG_SZ"') do set "UE=%%B"
if defined UE if exist "%UE%\Engine\Binaries\Win64\UnrealEditor.exe" goto foundengine
set "UE="
echo Unreal Engine 5.5 was not found in the standard location.
echo Install it from Epic Games Launcher - Unreal Engine - Library.
echo https://www.unrealengine.com/download
echo.
echo If it is installed elsewhere, enter its folder, such as D:\Epic Games\UE_5.5
echo Press Enter to exit if it is not installed.
set /p "UE=Engine folder: "
if not defined UE goto failed
if not exist "%UE%\Engine\Binaries\Win64\UnrealEditor.exe" goto missingengine
:foundengine
if not exist "%UE%\Engine\Build\BatchFiles\Build.bat" goto missingengine
echo Engine: %UE%
echo.
if exist "%REPO%\downtown-map.json" if exist "%REPO%\downtown-terrain.json" goto stagedata
if exist "%DATA%\downtown-map.json" if exist "%DATA%\downtown-terrain.json" goto build
echo The downtown map files are missing. Extract the full repository ZIP first.
goto failed
:stagedata
if not exist "%DATA%" mkdir "%DATA%"
if not exist "%DATA%" goto failed
copy /Y "%REPO%\downtown-map.json" "%DATA%\downtown-map.json" >nul
if errorlevel 1 goto failed
copy /Y "%REPO%\downtown-terrain.json" "%DATA%\downtown-terrain.json" >nul
if errorlevel 1 goto failed
:build
if not exist "%LOGDIR%" mkdir "%LOGDIR%"
if not exist "%LOGDIR%" goto failed
echo Building the Unreal Editor target. This can take several minutes.
echo Build log: %LOG%
call "%UE%\Engine\Build\BatchFiles\Build.bat" RocCityEditor Win64 Development -Project="%PROJECT%" -WaitMutex -NoHotReloadFromIDE >"%LOG%" 2>&1
if errorlevel 1 goto buildfailed
echo Build succeeded. Opening Unreal Editor.
start "" "%UE%\Engine\Binaries\Win64\UnrealEditor.exe" "%PROJECT%"
if errorlevel 1 goto failed
echo In the editor, press Play to enter downtown Rochester.
exit /b 0
:buildfailed
echo.
echo Build failed. Check that Visual Studio 2022 has Game development with C++ and a Windows SDK installed.
echo https://visualstudio.microsoft.com/vs/older-downloads/
echo.
findstr /i /c:"error" /c:"unable" /c:"not found" "%LOG%"
echo Full build log: %LOG%
goto failed
:missingengine
echo The selected folder does not contain the Unreal Engine 5.5 editor and build tools.
goto failed
:missingproject
echo RocCity.uproject was not found beside this launcher.
:failed
echo.
echo Setup did not finish. Review the message above.
pause
exit /b 1
