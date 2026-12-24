# 系统架构

OneBlock 采用控制面（HTTP）与事件流（WebSocket）分离的本地客户端-服务端架构，默认绑定回环地址 `127.0.0.1:8765`。协议层不绑定特定 UI 宿主，参考实现见 [AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/)。

## 通信拓扑

```mermaid
sequenceDiagram
  participant C as Client (IDE / Agent / CLI)
  participant H as OneBlock Host (127.0.0.1:8765)
  participant FS as Workspace / Checkpoints
  participant VM as Scratch VM

  C->>H: WS Connect /oneblock/v1/ws (Bearer + Origin)
  H-->>C: Event meta.connected (seq=1, capabilities, implementation)
  C->>H: POST /oneblock/v1/script.get_ir
  H->>FS: Read sprites/Hero/code.scratchdsl
  H-->>C: Response ok (ir, base_sha256)
  C->>H: POST /oneblock/v1/diff.preview
  H-->>C: Response ok (DiffResult) + WS Event diff.ready
  C->>H: POST /oneblock/v1/script.apply_ir (base_sha256, idempotency_key)
  H->>FS: Lock + Checkpoint + Atomic Write
  H->>VM: Hot Reload (rollback disk on failure)
  H-->>C: Response ok + WS Event project.changed
```

- **HTTP 控制通道**：`POST http://127.0.0.1:8765/oneblock/v1/<action>` 处理短连接 RPC；`POST /oneblock/v1/assets/upload` 与 `GET /oneblock/v1/assets/<md5>.<ext>` 处理二进制资源。
- **正向 WebSocket**：`ws://127.0.0.1:8765/oneblock/v1/ws` 推送 `meta.*`、`project.*`、`diff.*`、`vm.*`、`approval.*` 事件，同时支持全双工动作调用。
- **反向 WebSocket**：适用于多工作区集中代理场景，由宿主主动连向应用端并携带 `Authorization` 与 `X-OneBlock-Self-ID`。

## 五层职责边界

| 分层 | 职责 | 禁止越界行为 |
| :--- | :--- | :--- |
| 传输适配层 | HTTP/WS 监听、信封解析、大小上限、心跳、Origin/CORS | 禁止直接操作磁盘或 VM 对象 |
| 鉴权与策略层 | Token 校验、5 Scope 隔离、路径穿越拦截、异步审批挂起 | 禁止日志打印明文 Token |
| 动作路由与幂等层 | URL 与 body `action` 一致性校验、5 分钟幂等缓存、整型 `echo` 保真 | 禁止把 `int` `echo` 转成 `string` |
| 工作区与 IR 引擎 | `code.scratchdsl` 编解码、写锁（`5001`）、乐观锁（`5002`）、检查点与原子回滚（`5005`） | 禁止在 `sprites/` 下复制二进制资产 |
| 运行时与扩展桥接 | Scratch VM 启停/热重载、独立低延迟 Ghost Blocks 通道、可选 `oneblock-cc` 桥接 | 补全通道禁止申请工作区写锁 |

## 安全写入标准流水线

推荐所有自动化脚本与 AI Agent 按固定 5 步执行变更：

1. `script.get_ir`：获取当前脚本与 `base_sha256`。
2. `script.validate_ir`：静态校验语法与 opcode，读取 `blocks_count`。
3. `diff.preview`：生成块级差异并触发 `diff.ready`，供人工或 CI 审查。
4. `script.apply_ir`：携带 `base_sha256`、`idempotency_key` 与 `create_checkpoint: true` 执行原子写入。
5. 监听 `project.changed`（或异步审批时的 `approval.requested` / `approval.resolved`）确认最终状态。
