#!/bin/sh
# 只允许本机访问；局域网共享请用 ./start-lan.sh
cd "$(dirname "$0")" || exit 1
# 从 Windows 拷来或解压后可能丢了可执行权限，这里补上
[ -x ./sports-meet ] || chmod +x ./sports-meet 2>/dev/null
exec ./sports-meet "$@"
