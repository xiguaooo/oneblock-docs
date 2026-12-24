# 常见问题与路线图 (FAQ & Roadmap)

## 1. 工程常见问题

### 为什么 HTTP 动作路径是 `/oneblock/v1/<action>` 而不是统一的 `/action`？
将 `<action>` 放在路径末端可直接对接反向代理日志、按动作粒度的限流规则与监控指标（例如单独限制 `script.apply_ir` 并发），同时保留点号不编码以维持可读性。服务端通过 `1003 ACTION_MISMATCH` 强制校验 URL 与请求体 `action` 一致。

### 为什么 `127.0.0.1:8765` 仍强制校验 `Origin`？
浏览器页面可以向本机回环端口发起跨站 WebSocket 劫持（CSWSH）或恶意 POST 请求。强制精确匹配 `Origin` 白名单（未授权返回 `2006` / WS `4003`）是本地网关的基础安全防线，非浏览器 CLI/SDK 不发送 `Origin` 头则不受影响。

### 为什么 `checkpoint.rollback` 同时要求 `write` + `diff`？
`checkpoint.rollback` 会覆写工作区脚本并重载 VM。拆分 `write` 与 `diff` 两个独立 Scope 可防止仅具备自动写入权限的脚本在未经差异审计授权时执行整库回滚。

### 收到 `status: "async"`（`retcode: 1`）该如何处理？
这不是错误。它表示服务端已受理请求并进入异步流程（通常是等待人工审批）。客户端应保存原请求的 `echo`，在 WebSocket 事件流中监听携带相同 `echo` 的 `approval.requested` 与 `approval.resolved`。

### OneBlock 与 AgentWarp 是什么关系？
OneBlock 是实现中立的开放协议规范；[AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/) 是遵循 OneBlock `/oneblock/v1` 与 `code.scratchdsl` 规范的桌面端参考实现文档。任何第三方 Scratch/TurboWarp 编辑器或无头运行时均可独立实现本协议。

## 2. 协议路线图

| 版本 | 状态 | 核心范围 |
| :--- | :--- | :--- |
| **v1.0** | 当前规范 | HTTP `POST /oneblock/v1/<action>`、正向/反向 WS、二进制资源端点、24 个规范动作（含 `event.subscribe` 与 `completion.suggest_ghost`）、14 类事件信封、5 独立 Scope、1xxx–6xxx 错误码与 `4101–4108` 降级诊断码、根 `assets/<md5>.<ext>` 解构目录、`code.scratchdsl` EBNF 与 `@raw` 透传 |
| **v1.1** | 规划中 | 多工作区会话路由（`workspace_id` 多路复用）、`diff.preview` 增量补丁模式（JSON Patch 级局部下发）、批量角色事务写入（`script.apply_batch`）与 `oneblock-cc` 远程编译任务流式进度事件 |
| **v2.0** | 远期探索 | 标准化扩展沙箱声明清单（Manifest v2）与跨编辑器实时协同编辑（CRDT/OT）事件扩展 |
