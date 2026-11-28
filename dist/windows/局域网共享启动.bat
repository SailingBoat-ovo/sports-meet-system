@echo off
chcp 936 >nul
cd /d "%~dp0"
title 校运会积分系统（局域网共享）
rem 对局域网开放：同一网络的其他电脑用 http://本机IP:8765 访问。
rem 第一次运行时 Windows 防火墙会弹窗，请勾选「专用网络」并点「允许访问」。
rem 强烈建议先在 config.json 里设置 "password"。
rem 注意：本文件必须保存为 GBK 编码 + CRLF 换行，第二行 chcp 936 不能删（开了「UTF-8 全球语言支持」的电脑也要能用）。
rem 存成 UTF-8 或 LF 换行时，cmd 会把中文注释切碎当成命令执行，窗口一闪就关。
"%~dp0sports-meet.exe" --lan %*
if errorlevel 1 (
  echo.
  echo 程序异常退出（错误码 %errorlevel%）。请把上面的提示截图，或查看 data\logs 里的日志。
  pause
)
