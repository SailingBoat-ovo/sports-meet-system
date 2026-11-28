@echo off
chcp 936 >nul
rem 只在其他电脑访问不了时使用：右键本文件 -> 以管理员身份运行。
rem 作用：在 Windows 防火墙里为 TCP 8765 端口添加一条"专用网络"入站允许规则。
net session >nul 2>&1
if errorlevel 1 (
  echo 请右键本文件，选择「以管理员身份运行」。
  pause
  exit /b 1
)
set "PORT=%~1"
if "%PORT%"=="" set "PORT=8765"
netsh advfirewall firewall delete rule name="SportsMeet %PORT%" >nul 2>&1
netsh advfirewall firewall add rule name="SportsMeet %PORT%" dir=in action=allow protocol=TCP localport=%PORT% profile=private
if errorlevel 1 (
  echo 添加失败。
) else (
  echo 已放行 TCP %PORT%（仅专用网络）。如需删除：控制面板 - Windows Defender 防火墙 - 高级设置 - 入站规则 - SportsMeet %PORT%
)
pause
