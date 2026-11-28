@echo off
chcp 936 >nul
cd /d "%~dp0"
title 校运会积分系统（仅本机）
rem 只允许本机访问。需要局域网其他电脑访问，请双击「局域网共享启动.bat」。
rem 注意：本文件必须保存为 GBK 编码 + CRLF 换行，第二行 chcp 936 不能删（开了「UTF-8 全球语言支持」的电脑也要能用）。
rem 存成 UTF-8 或 LF 换行时，cmd 会把中文注释切碎当成命令执行，窗口一闪就关。
"%~dp0sports-meet.exe" %*
if errorlevel 1 (
  echo.
  echo 程序异常退出（错误码 %errorlevel%）。请把上面的提示截图，或查看 data\logs 里的日志。
  pause
)
