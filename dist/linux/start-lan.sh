#!/bin/sh
# 对局域网开放：其他电脑用 http://本机IP:8765 访问。
# 记得放行端口：sudo ufw allow 8765/tcp  或  sudo firewall-cmd --permanent --add-port=8765/tcp && sudo firewall-cmd --reload
cd "$(dirname "$0")" || exit 1
# 从 Windows 拷来或解压后可能丢了可执行权限，这里补上
[ -x ./sports-meet ] || chmod +x ./sports-meet 2>/dev/null
exec ./sports-meet --lan "$@"
