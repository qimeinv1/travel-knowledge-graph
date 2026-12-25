# 全国旅游知识图谱可视化系统

从原 index.html 拆出的独立前端工程，使用 Vite + 原生 JavaScript 模块 + ECharts 5.5.0。保留原页面内容、CSS、景区数据与业务交互。

## 开发与构建

需要 Node.js 22.12+、pnpm 11.25.0。

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm dev
pnpm verify
pnpm build
pnpm preview
```

生产产物在 dist/。不要通过双击 index.html 访问模块工程。pnpm preview 只预览静态构建，不提供大模型 API 代理；开发使用 pnpm dev，生产使用下方 Nginx 配置。

## 目录

- index.html：原页面结构和文案
- src/styles/main.css：原始 CSS，逐字保留
- src/data/spots.js：景区数据
- src/data/constants.js：分类、季节和提示
- src/assets/images/：原有图片的独立文件，无重绘、压缩
- src/main.js：原业务交互及模块导入
- src/config.js：前端 API 路径和模型配置
- vite.config.js：构建与开发代理
- deploy/default.conf.template：生产 Nginx 模板
- docs/migration-baseline.json：原页面内容一致性基线

## 大模型配置

复制 .env.example 为 .env，填写 DEEPSEEK_API_KEY。开发由 Vite 代理读取，生产由 Nginx 容器读取。密钥不会打包到浏览器，也不会提交 Git。保留原有请求失败时使用本地知识库回答的逻辑。

原 HTML 中已有的高德地图脚本及 Key 保持不变；原文件注明该 Key 可能存在类型不匹配，地图仍按原逻辑回退为 SVG 示意图。

## 服务器部署

目标端口：18084。建议部署目录：/opt/travel-knowledge-graph。

```bash
cp .env.example .env
# 如需大模型回答，在 .env 填写密钥
docker compose up -d --build
```

也可在本机执行 pnpm build 后，上传 dist/ 和 deploy/，再执行 docker compose -f deploy/compose.prebuilt.yaml up -d --build，使用已验证的构建产物发布。镜像下载受限时可通过 NGINX_IMAGE 环境变量指定可信镜像源。

访问 http://服务器IP:18084。如外网无法访问，检查服务器安全组和防火墙是否允许 TCP 18084。仅本项目绑定该端口，不替换其他站点。

## 验证

pnpm verify 校验正文、CSS、景区数据和图片与原文件一致，交互代码仅变更 API 身份验证位置。docs/ci.example.yml 提供同样的 GitHub Actions 校验与构建示例；当前授权不包含 workflow 写权限，因此保留为示例文件，未启用 Actions。原 HTML 保留在工程目录外，避免将其中的旧 API 密钥上传到仓库。

依赖构建脚本设置使用 pnpm 11 的 allowBuilds，参考 https://pnpm.io/migration 。
