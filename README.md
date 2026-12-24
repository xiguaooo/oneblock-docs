# OneBlock Protocol Documentation

面向图形化编程生态（Scratch / TurboWarp）的开放控制与互操作协议规范站（`/oneblock/v1`）。

- 在线文档：[https://xiguaooo.github.io/oneblock-docs/](https://xiguaooo.github.io/oneblock-docs/)
- 参考实现文档：[AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/)

## 目录结构

```text
docs/
├── index.md              # 定制协议站首页 (OneBlockHome)
├── guide/                # 协议导读（4 篇）
├── spec/                 # 正式协议规范 v1.0.0（6 篇）
├── interop/              # 跨语言互操作、oneblock-cc 与积木参考（6 篇）
├── dev/                  # 服务端实现、一致性测试与 SDK 范例（5 篇）
└── .vitepress/           # VitePress 配置与 5 层定制主题
```

## 本地开发与校验

```bash
npm ci
npm run docs:dev
npm test
VITEPRESS_BASE=/oneblock-docs/ npm run docs:build
```
