# 自托管 Lino CAD

Lino CAD 免费使用。规则模式无需密钥。调用 AI 时，每位用户提供自己的 API 密钥，费用由模型服务商按该用户的账户计收。部署者另行承担服务器和网络费用。

## 在本机运行

准备支持 BuildKit 和 Compose v2 的 Docker。在项目根目录执行以下命令。

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
```

打开 [Lino CAD](http://127.0.0.1:8765/)，或访问[服务状态](http://127.0.0.1:8765/api/status)检查 API。更新代码后再次执行 `docker compose up -d --build`。停止服务用 `docker compose down`。

镜像内以非 root 用户运行，Compose 默认只将端口映射到主机回环地址。建议使用 Docker Engine 28 或更新版本，详见 [Docker 端口映射说明](https://docs.docker.com/engine/network/port-publishing/)。

## 自带密钥与文件

- 容器启用 `LINO_PUBLIC=1`，无需配置共享密钥。不要把密钥放进 Dockerfile、Compose、构建参数或前端代码。构建上下文按清单收录文件，排除本机的 `.env` 和开发环境。
- [接入自己的 API](../../README.md#api) 提供七个预设，推荐使用作者运营的 [LinoRoute](https://linoroute.com/)。若需额外的 OpenAI 兼容服务，可在项目根目录的 `.env` 里添加 `LINO_CUSTOM_BASE_URL=https://api.example.com/v1`，换成你的服务地址，再执行 `docker compose up -d` 或重启本机后端。该地址会显示给所有访客，仅填写可信的 HTTPS 域名和基础路径，不要包含密钥、查询参数、`/models` 或 `/chat/completions`。留空时关闭自定义选项。
- 密钥通过 `Authorization` 请求头发给本站，服务端在当前请求内转发到所选服务商。应用不将密钥写入浏览器存储或数据库。只在信任的站点输入密钥。模型请求还会携带当前需求、近期对话和必要的户型参数。
- 工程保存在当前浏览器。更换设备、浏览器或访问域名前，请先导出工程 JSON。
- 图片与 PDF 使用原始二进制流上传，每次预览、换页和运行识别都需要发送完整文件。为 /api/trace/preview 和 /api/trace/run 各留出 24 MiB、为 /api/trace/export 留出 512000 字节。请设置代理超时和并发、内存限制。应用不持久化原件，开启 AI 还原时所选模型会收到标号后的选区和线组数据。正式开放前请核实代理日志、缓存及服务商的数据留存设置。
- Docker 构建会运行 `scripts/package_source.py --source`，按清单打包源码、说明和三组测试结果，供首页「下载源码」使用。修改部署前请确认这些文件中没有私人数据或密钥，新增源码文件时同步更新打包清单和 .dockerignore。

## 配置 HTTPS 反向代理

在同一台主机上使用 Caddy 时，保留回环端口映射，将下列示例域名替换为实际域名。在项目根目录的 `.env` 中只需设置允许的主机名，多个名称用英文逗号分隔，省略协议、端口和路径。

```dotenv
LINO_ALLOWED_HOSTS=localhost,127.0.0.1,cad.example.com
```

执行 `docker compose up -d` 使变更生效。将域名解析到服务器，确保代理可使用 80 和 443 端口。以下为同机 Caddyfile 的站点配置，详见 [Caddy HTTPS 反向代理说明](https://caddyserver.com/docs/quick-starts/reverse-proxy)。

```caddyfile
cad.example.com {
    reverse_proxy 127.0.0.1:8765
}
```

请通过同一 HTTPS 域名访问前端和 API。代理须保留 `Host`、`Authorization`、`X-Lino-Provider` 和 `X-Lino-Model`，避免记录请求头或请求体。`/api/reference` 接收最大 4 MiB 的 DXF 原始二进制流，类型为 `application/octet-stream`。若代理设置上传限制，请为该路径留出 4 MiB。主机名校验不提供登录保护，限制访问范围时请另行配置网络权限。
