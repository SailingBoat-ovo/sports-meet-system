@echo off
chcp 936 >nul
rem ============================================================
rem  校运会积分系统 v2.0 - 安装脚本（可选）
rem  本程序是绿色版：整个文件夹放哪都能直接用，不安装也行。
rem  本脚本只做两件事：把程序复制到指定目录 + 在桌面建快捷方式。
rem  用法：
rem    install.bat                    安装到 %LOCALAPPDATA%\SportsMeet
rem    install.bat "D:\运动会系统"    安装到指定目录
rem ============================================================
setlocal
set "SRC=%~dp0.."
set "TARGET=%~1"
if "%TARGET%"=="" set "TARGET=%LOCALAPPDATA%\SportsMeet"

if not exist "%SRC%\sports-meet.exe" (
  echo [错误] 没找到 sports-meet.exe，请在发行包的 installer 文件夹里运行本脚本。
  pause & exit /b 1
)
echo 安装到：%TARGET%
mkdir "%TARGET%" 2>nul
copy /y "%SRC%\sports-meet.exe" "%TARGET%\" >nul
copy /y "%SRC%\启动.bat" "%TARGET%\" >nul
copy /y "%SRC%\局域网共享启动.bat" "%TARGET%\" >nul
copy /y "%SRC%\放行防火墙端口（管理员运行）.bat" "%TARGET%\" >nul
copy /y "%SRC%\使用说明.txt" "%TARGET%\" >nul
if not exist "%TARGET%\config.json" copy /y "%SRC%\config.json" "%TARGET%\" >nul

powershell -NoProfile -Command ^
 "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\校运会积分系统.lnk'); $s.TargetPath = '%TARGET%\启动.bat'; $s.WorkingDirectory = '%TARGET%'; $s.IconLocation = '%TARGET%\sports-meet.exe,0'; $s.Save()" >nul 2>&1
if %errorlevel%==0 (echo 已在桌面创建快捷方式「校运会积分系统」) else (echo 快捷方式创建失败，可直接双击 "%TARGET%\启动.bat")
echo 安装完成。已有的 config.json 与 data 数据不会被覆盖。
pause
