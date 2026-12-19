# DUST 私人房间中继

这是单独的 Node 中继。原本双击根目录的 `index.html` 仍然是离线单机，不需要中继或 npm。联机使用中继所提供的浏览器页面，一间房目前是**一名主机和一名受邀玩家**，其余席位由 AI 管理；主机运行权威对局。房号不是账号，谁先拿到正确房号并占用空位即可加入，不要公开分享。

## 环回试用

需要 Node.js 20+ 和 npm。在项目根目录执行：

```powershell
npm.cmd --prefix online ci --omit=optional --ignore-scripts
node build.mjs
node online/server.mjs
```

macOS / Linux 把 `npm.cmd` 换成 `npm`。如果编辑器自带的 Node 没有 npm，请使用自带 npm 的完整 Node 安装包做一次依赖安装。依赖安装后，日常运行直接执行 `node online/server.mjs`，不需 npm 或联网下载依赖。若重新打包 `index.html`，请重启中继以载入新页面。

默认只监听环回地址。打开控制台显示的 `http://127.0.0.1:8787/play?online=1`，分别用两个浏览器窗口创建和加入房间。可通过 `--port 端口` 改端口。

## 局域网

```powershell
node online/server.mjs --lan
```

它只绑定这台电脑实际拥有的一个私有 IPv4。若有多个网卡，使用 `--lan 192.168.x.x` 指定希望使用的局域网地址，两台机器都打开同一个控制台打印的 URL。主机电脑应保持项目、中继与对局窗口运行。使用同一可信局域网；本模式不提供加密，不建议用于公共 Wi‑Fi。本命令不会改防火墙、路由器或打开公网端口；若系统阻止连接，需由用户自行决定是否授权局域网访问。

## 公网（需要自行部署 TLS 反向代理）

中继不包含公网托管或内网穿透。把当前项目的成品 HTML 与 `online/` 安装到你的可信主机，匹配目录结构，指定唯一的外部 HTTPS 地址（无尾部斜线）：

```powershell
$env:DUST_PUBLIC_ORIGIN = 'https://dust.example.com'
node online/server.mjs
```

Linux/macOS: `DUST_PUBLIC_ORIGIN=https://dust.example.com node online/server.mjs`。

以同一服务域名终止 TLS，代理 `/play?online=1` 和 `/ws` 到环回的 `127.0.0.1:8787`，原样保留 Host，支持 HTTP/1.1 WebSocket Upgrade；浏览器会用同源 WSS。反向代理可将 `/` 一同转发以使用入口重定向。仅供部署参考的 Caddy 配置（替换为你自己的域名）：

```caddyfile
dust.example.com {
    reverse_proxy 127.0.0.1:8787
}
```

不要把 Node 的 HTTP 端口直接暴露到互联网，不要用公网域名的跨站白名单；后端只接受配置中这一条外部 Origin。由代理配置证书、访问日志和部署环境适宜的连接限制。中继不信任转发的客户端 IP，请注意通过同一个代理进来的连接共同占用该代理 IP 的额度。此模式不是开放匹配、安全竞技服务器、账号认证或反作弊系统。主机可控制对局内容，双方信任主机。

## 生命周期及验证

- 房间仅在进程内存；不写盘，不接入第三方服务。旧房号随主机掉线或中继重启失效，客人离开则空位可重新加入。
- 连续空房约 15 分钟回收，房间最长约 6 小时。未进房的空连接会回收；网络掉线由心跳发现。
- 中继只转发主机状态与客人输入，拒绝其他角色的指令、跨来源连接、超限消息及额外访客。队列达到上限时断开慢连接，而不是累积历史包。
- 在项目根目录执行 `node --test online/server.test.mjs`。测试使用本机临时端口和多个独立 WebSocket 客户端，包括双向转发、房间限制、来源验证、断开、超限以及 TLS 代理配置下的 Host/Origin 验证。测试不会部署代理、启用 TLS 或打开公网端口。

中继使用 [ws 8.23.3](https://github.com/websockets/ws/releases/tag/8.23.3)，浏览器使用原生 WebSocket。
