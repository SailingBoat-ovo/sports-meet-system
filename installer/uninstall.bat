@echo off
chcp 936 >nul
rem ============================================================
rem  校运会积分系统 v2.0 - 卸载脚本
rem  用法：uninstall.bat [安装目录]（默认 %LOCALAPPDATA%\SportsMeet）
rem  卸载不会删除 data 数据目录，如需清空请手动删除。
rem ============================================================
set "TARGET=%~1"
if "%TARGET%"=="" set "TARGET=%LOCALAPPDATA%\SportsMeet"
echo 将卸载 "%TARGET%"（数据目录 data 保留）。
set /p CONF=确认继续？(y/N):
if /i not "%CONF%"=="y" exit /b 0
del "%TARGET%\sports-meet.exe" 2>nul
del "%TARGET%\启动.bat" 2>nul
del "%TARGET%\局域网共享启动.bat" 2>nul
del "%TARGET%\放行防火墙端口（管理员运行）.bat" 2>nul
del "%TARGET%\使用说明.txt" 2>nul
powershell -NoProfile -Command "Remove-Item -Path ([Environment]::GetFolderPath('Desktop') + '\校运会积分系统.lnk') -ErrorAction SilentlyContinue" >nul 2>&1
echo 卸载完成。数据保留在 "%TARGET%\data"，配置保留在 config.json。
pause
