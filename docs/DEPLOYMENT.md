# Docker Compose 与 Caddy（部署预留）

当前仅提供配置文件，尚未构建镜像或部署。

## 服务组成

- `mysql`：MySQL 8.4，数据保存在 `mysql-data` 命名卷。
- `backend`：Maven 多阶段构建，Java 17 JRE 运行。
- `web`：Node 构建 Vue 静态文件，Caddy 提供静态服务、SPA 回退和 `/api` 反向代理。

## 配置

在项目根目录创建 `.env`（已被 Git 忽略）：

```dotenv
DOMAIN=localhost
DB_PASSWORD=替换为强密码
OWNER_USERNAME=owner
OWNER_PASSWORD=替换为 PrivateBGM 初始密码
JWT_SECRET=替换为至少32字节的随机密钥
APP_AUTH_ENABLED=true
BANGUMI_USER_AGENT=PrivateBGM/0.1
BANGUMI_MODE=AUTO
```

生产环境把 `DOMAIN` 改为已解析到服务器的真实域名，并开放 80/443，Caddy 才能自动申请和续期 HTTPS 证书。`localhost` 使用 Caddy 本地证书，适合本机容器验证。`BANGUMI_MODE` 默认 `AUTO`，上游不可用时回退本地缓存和镜像内置快照；设置为 `OFFLINE` 可完全禁止 Bangumi 外部请求。

## 启动

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f backend
```

停止服务：

```bash
docker compose down
```

`docker compose down` 不会删除命名卷。不要添加 `-v`，除非已经明确备份并准备永久删除数据库。

## 请求路径

```text
浏览器 ── HTTPS ──> Caddy
                     ├─ /api/* -> backend:8080
                     └─ 其他路径 -> /srv 静态文件，找不到时回退 index.html
backend ──> mysql:3306
backend ──> api.bgm.tv（唯一上游出口）
```

前端生产构建使用相对 `/api`，因此不需要把后端端口暴露给公网。
