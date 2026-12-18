# 传输方式与连接握手

OneBlock 协议传输层规定了客户端（如 AI Agent、外部自动化工具或命令行程序）与实现端（如支持 OneBlock 的可视化编程 IDE 或无头虚拟机宿主）之间交换控制指令与事件消息的通信方式。通过标准化的连接约定，你可以在不同网络环境与部署形态下稳定建立会话，无需为每个实现端编写专用适配代码。

在阅读本页前，建议先通过 [架构总览](/guide/architecture) 了解 OneBlock 的双向通信模型，并查阅 [身份验证与安全边界](/spec/authentication) 完成令牌配置。

## 基础路径约定

基础路径约定为 OneBlock 协议的全部 HTTP 与 WebSocket 端点提供统一的 URL 前缀，帮助你避免与宿主应用原有的接口路径发生冲突。

所有 OneBlock 端点均以 `/oneblock/v1` 作为默认基础路径。主版本号 `v1` 用于标识当前向后兼容的协议代际；当未来出现不兼容的信封结构或语义变更时，协议将启用新的主版本路径（如 `/oneblock/v2`），实现端可同时挂载多个版本路径以平滑过渡。

默认端口与完整地址示例：

- HTTP Action 端点：`http://127.0.0.1:8765/oneblock/v1/<action>`
- 正向 WebSocket 端点：`ws://127.0.0.1:8765/oneblock/v1/ws`
- 反向 WebSocket 客户端目标：由外部应用配置，推荐路径同样包含 `/oneblock/v1/ws`

当实现端通过反向代理对外暴露服务时，部署方可以自定义路径前缀（例如 `/api/oneblock/v1`），但前缀之后仍须严格保持 `/<action>` 与 `/ws` 的相对结构。

## HTTP POST 短连接模式

HTTP POST 短连接模式使用标准的无状态请求响应机制调用单个控制指令，适合一次性脚本、CI/CD 校验任务或不需要实时监听事件的轻量集成。

### 请求方法与路径

请求方法固定为 `POST`，目标路径为 `<base_url>/<action>`。例如调用获取系统元信息的指令时，请求地址为 `POST /oneblock/v1/get_meta`。对于包含点号的分层指令（如 `script.apply_ir`），点号直接保留在路径末端，无需进行 URL 编码。

### 请求头约定

所有 HTTP 请求应携带以下标准请求头，以确保实现端能够正确解析消息体并完成来源识别：

- `Content-Type: application/json; charset=utf-8`（必选）：声明请求体采用 UTF-8 编码的 JSON 格式。
- `Authorization: Bearer <token>`（启用鉴权时必选）：传递访问令牌，详见 [身份验证与安全边界](/spec/authentication)。
- `User-Agent: <app-name>/<version>`（推荐）：标识调用方客户端名称与版本，便于排障与审计。
- `X-OneBlock-Request-Id: <uuid>`（可选）：用于全链路日志追踪，实现端应在响应头或日志中关联该值。
- `Idempotency-Key: <key>`（写操作推荐）：与请求体中的 `idempotency_key` 作用一致，防止网络重试导致重复执行副作用操作。

```json
{
  "action": "project.get_meta",
  "params": {},
  "echo": "req-20261218-001"
}
```

如果 URL 路径中的 `<action>` 与请求体中的 `action` 字段同时存在但取值不一致，实现端必须拒绝该请求并返回协议错误码 `1003`（详见 [返回码与错误处理](/spec/errors)）。若请求体省略 `action` 字段，实现端可直接采用 URL 路径中的指令名。

### 超时与幂等性处理

HTTP 短连接依赖明确的超时与重试策略来保证稳定性。建议客户端将默认请求超时设置为：

- 只读查询与轻量指令（如 `get_meta`、`sprite.get`）：5 秒。
- 语法校验、快照与差异计算（如 `script.validate_ir`、`diff.preview`）：15 秒。
- 大型工程导出或批量应用（如 `project.export_sb3`、`script.apply_ir`）：60 秒。

对于 `sprite.create`、`script.apply_ir`、`checkpoint.rollback` 等具有副作用的写操作，客户端应在重试前生成并复用同一个 `idempotency_key`（推荐使用 UUID v4）。实现端至少应在最近 5 分钟内缓存已处理的幂等键及其原始响应，遇到重复键时直接返回先前结果而不重复执行变更。

## 正向 WebSocket 模式

正向 WebSocket 模式由客户端主动向实现端发起长连接，适合桌面端 IDE 插件、本地 AI Agent 以及需要低延迟接收 [事件推送](/spec/events) 的交互式应用。

### 连接建立

客户端向 `ws://<host>:<port>/oneblock/v1/ws`（远程 TLS 环境使用 `wss://`）发起 WebSocket 升级请求。鉴权令牌可通过 HTTP 升级请求头 `Authorization: Bearer <token>` 传递；对于无法自定义请求头的浏览器环境，允许通过查询参数 `?access_token=<token>` 传递，具体安全约束见 [身份验证与安全边界](/spec/authentication)。

### 全双工消息路由

连接建立后，同一条 WebSocket 通道同时承载以下两类 JSON 文本帧（UTF-8 编码）：

- 客户端发往实现端：遵循统一 Action 请求信封的指令消息，必须携带 `action` 与 `echo`（建议全局唯一），用于在并发请求时将异步返回的响应与原始请求精确配对。
- 实现端发往客户端：可能是某条指令的响应信封（含对应的 `echo` 字段），也可能是主动推送的 Event 事件信封（含 `event_id`、`seq` 与 `type` 字段）。

客户端解析收到的数据帧时，应根据顶层字段进行分流：包含 `status` 与 `retcode` 字段的帧归入指令响应处理器，包含 `event_id` 与 `type` 字段的帧归入事件分发器。

## 反向 WebSocket 模式

反向 WebSocket 模式由实现端主动连接外部应用暴露的 WebSocket 服务端，专门用于解决容器部署、内网穿透受限或实现端无固定公网 IP 时的连接难题。

### 工作流程

在反向模式下，角色发生反转，但连接建立后的协议帧格式与正向 WebSocket 完全一致：

1. 外部应用启动 WebSocket 服务端并监听指定地址（例如 `wss://agent.example.com/oneblock/v1/ws`）。
2. 实现端根据本地配置的目标地址、访问令牌与重连参数，主动发起升级请求。
3. 升级请求头中应附加 `X-OneBlock-Role: implementer` 与 `X-OneBlock-Self-Id: <instance_id>`，以便外部应用区分多个并发接入的 IDE 实例。
4. 握手完成后，外部应用即可通过该连接下发 Action 指令，实现端通过同一连接返回响应并推送 Event 事件。

反向模式尤其适合多实例托管与云端协同场景。若外部应用需要同时管理多个实现端实例，应以 `X-OneBlock-Self-Id` 作为会话题键，并为每个实例维护独立的 `seq` 序号追踪与超时队列。

## 连接握手与元信息交换

连接握手与元信息交换在 WebSocket 通道刚建立时完成，帮助双方确认协议版本兼容性、实现端身份以及当前支持的可选能力清单。

### 握手请求头与协商规则

发起 WebSocket 升级请求时，推荐携带以下握手头信息：

- `User-Agent`: 调用方软件标识与版本，例如 `OneBlock-Python-SDK/1.0.0`。
- `X-OneBlock-Protocol`: 客户端期望的协议版本列表，按优先级降序排列，例如 `1.0, 1.1`。
- `Sec-WebSocket-Protocol`（可选）: 可填入 `oneblock.v1`，用于在代理层显式声明子协议。

实现端收到握手请求后，选择双方共同支持的最高兼容版本。若版本主号不兼容（例如客户端仅支持 `2.0` 而实现端仅支持 `1.0`），实现端应在升级阶段直接返回 HTTP `426 Upgrade Required`，或在建连后立即发送关闭帧（状态码 `4002`）并附带错误说明。

### 建连首帧：meta.connected

WebSocket 握手成功后，实现端必须主动向客户端推送一条 `meta.connected` 生命周期事件，作为会话就绪的正式标志。客户端在收到该事件之前，不应发送业务类写操作指令。

```json
{
  "event_id": "evt-0001-meta-connected",
  "seq": 1,
  "time": "2026-12-18T10:15:00.120Z",
  "type": "meta.connected",
  "data": {
    "protocol_version": "1.0.0",
    "implementation": {
      "name": "OneBlock-Reference-IDE",
      "version": "1.2.0",
      "mode": "ws_forward"
    },
    "instance_id": "ide-desktop-7f3a",
    "heartbeat_interval_ms": 30000,
    "capabilities": [
      "project.git_layout",
      "script.scratch_ir",
      "diff.visual_blocks",
      "completion.ghost_blocks",
      "checkpoint.rollback"
    ]
  }
}
```

客户端可根据 `capabilities` 数组动态判断当前实现端是否支持某项高级功能（例如内联 Ghost 补全或快照回滚），从而在界面或工作流中优雅降级，避免盲目调用未实现的指令。

## 心跳保活与指数退避重连策略

心跳保活与重连策略用于及时发现半开连接（如网络抖动、休眠唤醒或代理超时断流），并在链路中断后以温和且有序的方式恢复通信，避免瞬时重连风暴。

### 心跳保活（meta.heartbeat）

实现端应按 `meta.connected` 中约定的 `heartbeat_interval_ms`（默认 `30000` 毫秒，推荐范围 `10000`–`60000` 毫秒）周期性推送 `meta.heartbeat` 事件：

```json
{
  "event_id": "evt-0042-heartbeat",
  "seq": 42,
  "time": "2026-12-18T10:15:30.125Z",
  "type": "meta.heartbeat",
  "data": {
    "uptime_ms": 30005,
    "active_project": "space-shooter",
    "vm_running": true,
    "pending_approvals": 0
  }
}
```

客户端若连续 `2.5` 个心跳周期未收到任何数据帧（包括心跳、普通事件或指令响应），应判定连接已失效，主动关闭当前 Socket 并进入重连流程。同时，底层 WebSocket 协议的 `Ping`/`Pong` 控制帧可作为补充探测机制，但不能替代应用层的 `meta.heartbeat`。

### 指数退避重连

当 WebSocket 连接意外断开（包括反向模式下的实现端重连与正向模式下的客户端重连）时，连接发起方应采用带随机抖动的指数退避算法：

- 初始等待间隔：`1` 秒。
- 退避倍率：`2`（即依次为 `1s`、`2s`、`4s`、`8s`、`16s`、`32s`）。
- 最大等待上限：`60` 秒。
- 随机抖动（Jitter）：在计算出的等待时间上叠加 `±20%` 的随机偏移，避免大量实例同时重连压垮服务端。
- 重置条件：连接成功建立并稳定收到 `meta.connected` 且维持至少 `10` 秒后，将重试计数器归零。

若服务端以明确表示凭证失效或版本不兼容的关闭码（如 `4001` 鉴权失败、`4002` 版本不兼容、`4003` 被主动封禁）断开连接，发起方应立即停止自动重连并记录告警日志，等待人工修正配置。

## 消息体积与速率限制建议

消息体积与速率限制建议为实现端和客户端提供合理的资源保护基线，帮助你防止异常大包或死循环调用导致主线程阻塞与内存耗尽。

### 消息体积上限

- 单条 Action 请求帧（含 Scratch-IR 文本）：建议默认上限 `4 MiB`。超过限制时返回错误码 `1005`。
- 单条 Event 事件帧（含 Visual Block Diff 差异数据）：建议默认上限 `8 MiB`。对于超出上限的大型工程差异，实现端应仅推送摘要信息并提示客户端通过分页指令拉取详情。
- 二进制资源（如 `.sb3` 压缩包、角色造型 PNG/SVG）：不建议直接通过 WebSocket 文本帧以 Base64 内联传输。请优先使用本地工作区相对路径或通过独立的 HTTP 二进制端点传输。

### 速率限制建议

实现端可针对单个连接或单个访问令牌实施令牌桶限流：

- 常规控制指令：建议上限 `60` 次/秒（突发允许 `120` 次）。
- 低延迟补全快速通道（`completion.suggest_ghost`）：独立计费与排队，建议允许单会话 `10` 次/秒，并由客户端配合 `AbortController` 及时取消过期请求。
- 高开销磁盘与导出指令（`project.export_sb3`、`checkpoint.create`）：建议上限 `2` 次/秒。

触发限流时，实现端应返回错误码 `1006`（请求过于频繁），并在 `data.retry_after_ms` 字段中给出建议的等待毫秒数。

## 三种模式选型对照表

以下对照表帮助你根据部署位置、实时性要求与网络条件，快速选择最适合当前场景的传输模式。

| 对比维度 | HTTP POST 短连接 | 正向 WebSocket | 反向 WebSocket |
| :--- | :--- | :--- | :--- |
| 连接发起方 | 客户端 | 客户端 | 实现端 |
| 通信方向 | 请求-响应（单向触发） | 全双工（指令 + 实时事件） | 全双工（指令 + 实时事件） |
| 实时事件推送 | 不支持 | 原生支持 | 原生支持 |
| 典型网络环境 | 本机、局域网或 CI 流水线 | 本机桌面端 IDE 与 Agent | 无公网 IP、Docker 容器、云端托管 |
| 资源与实现成本 | 最低，无需维护连接状态 | 中等，需维护心跳与重连 | 中等，实现端需维护目标地址配置 |
| 推荐适用场景 | 批处理校验、简单脚本调用 | 交互式 AI 编程、Ghost 补全 | 远程协同平台、多实例统一调度 |

在大多数桌面开发场景中，推荐优先启用正向 WebSocket 模式以获得完整的事件流与低延迟体验；如果仅需在脚本中执行一次工程导出或语法校验，则直接使用 HTTP POST 短连接即可。关于不同语言的完整接入代码，请参阅 [Python 接入示例](/dev/examples-python) 与 [Node.js 接入示例](/dev/examples-node)。
