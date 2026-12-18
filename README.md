# OneBlock 文档站

本仓库用于维护 **OneBlock 开放协议（`/oneblock/v1`）** 的独立官方文档站，基于 VitePress 构建，并通过 GitHub Actions 自动测试与发布至 GitHub Pages。

## 本地预览与构建

请先安装 Node.js 18 或更高版本，然后在仓库根目录执行以下命令：

```bash
npm install
npm run docs:dev
```

启动完成后，在浏览器中打开终端提示的本地地址即可预览文档。

## 文档校验与构建测试

在提交修改前，可以运行以下命令同时执行内容与链接校验、以及生产环境静态构建：

```bash
npm test
```

校验脚本 `scripts/test-docs.mjs` 会自动检查必要文件与图标资源、文档结构与篇幅、禁用或占位字符、以及全部站内链接的有效性。

## GitHub Pages 自动部署

仓库内置 `.github/workflows/deploy.yml` 工作流。向 `main` 分支推送提交后，工作流会自动完成以下步骤：

1. 安装依赖并运行 `npm test`。
2. 根据仓库名称自动设置 `VITEPRESS_BASE` 子路径并生成静态产物 `docs/.vitepress/dist`。
3. 上传构建产物并发布至 GitHub Pages。

## 目录结构

```text
oneblock-docs/
├── .github/workflows/deploy.yml
├── docs/
│   ├── .vitepress/
│   │   ├── config.mts
│   │   └── theme/
│   ├── public/
│   │   ├── logo.png
│   │   ├── favicon.png
│   │   ├── favicon.ico
│   │   └── icon-1024.png
│   ├── index.md
│   ├── guide/
│   ├── spec/
│   └── dev/
├── scripts/test-docs.mjs
└── package.json
```
