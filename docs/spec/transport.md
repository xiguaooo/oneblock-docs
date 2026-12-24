# 传输与信封规范 (Transport & Envelopes)

规范版本：`1.0.0`。本文档定义 OneBlock 协议的网络端点、消息信封、幂等性、回环 Origin/CORS 校验与断线重连策略。

## 1. 规范性用语

| 关键词 | 语义 |
| :--- | :--- |
| 必须 (MUST) | 绝对要求，违反即判定为不兼容实现 |
| 应当 (SHOULD) | 强烈建议；仅在记录明确工程理由时允许偏离 |
| 可选 (OPTIONAL) | 允许按需实现，调用方必须容忍缺失 |

## 2. 默认监听与端点

默认监听地址为 `127.0.0.1:8765`，禁止默认绑定 `0.0.0.0`。所有 JSON 报文必须使用 UTF-8 编码。

| 传输通道 | 方法 / 协议 | 路径 | 鉴权与作用域 |
| :--- | :--- | :--- | :--- |
| 动作调用 (HTTP) | `POST` | `/oneblock/v1/<action>` | Bearer Token + 动作对应 Scope |
| 正向 WebSocket | `WS` | `ws://127.0.0.1:8765/oneblock/v1/ws` | Bearer Token + `Origin` 校验 |
| 反向 WebSocket | `WS` | 宿主配置的外部 `ws://` 或 `wss://` URL | `Authorization: Bearer <token>` + `X-OneBlock-Self-ID` |
| 二进制资源上传 | `POST` | `/oneblock/v1/assets/upload` | Bearer Token + `write` Scope |
| 二进制资源读取 | `GET` | `/oneblock/v1/assets/<md5>.<ext>` | Bearer Token + `read` Scope |

路径与头部约束：
- `<action>` 中的点号 `.` **必须**原样保留，禁止进行 URL 百分号编码（例如必须请求 `/oneblock/v1/script.apply_ir`，不得请求 `/oneblock/v1/script%2Eapply_ir`）。
- 反向 WS 握手时，宿主端**必须**同时携带 `Authorization: Bearer <token>` 与 `X-OneBlock-Self-ID: <host_instance_id>`。
- `POST /oneblock/v1/assets/upload` **必须**接受 `multipart/form-data`（字段 `file`）或原始字节流（配合 `Content-Type` 与 `X-File-Ext`）。服务端计算 MD5 后以 `<md5>.<ext>` 写入工作区根目录 `assets/`。
- `GET /oneblock/v1/assets/<md5>.<ext>` 仅接受 32 位小写十六进制 MD5 与白名单扩展名；命中路径穿越字符立即返回 `2005 PATH_TRAVERSAL_DENIED`。

## 3. 消息信封

所有线协议字段名严格使用 `snake_case`。

### 3.1 请求信封 (Request Envelope)

```json
{
  "action": "script.apply_ir",
  "params": {
    "sprite": "Hero",
    "ir": "@pos(0, 0)\n@event.when_green_flag() {\n  motion.move_steps(steps=~10);\n}\n",
    "base_sha256": "365c8fd8d60d3cdd85a5db7ccef7cb702dd051c6ef065a488cc4a272ac670525",
    "create_checkpoint": true
  },
  "echo": 42,
  "idempotency_key": "idem_9f8e7d6c5b4a"
}
```

| 字段 | 类型 | 必填 | 约束 |
| :--- | :--- | :--- | :--- |
| `action` | `string` | 是 | HTTP 模式下**必须**与 URL `<action>` 完全一致，否则返回 `1003 ACTION_MISMATCH` |
| `params` | `object` | 是 | 必须为 JSON 对象（无参传 `{}`），禁止 `null` 或数组 |
| `echo` | `string \| integer` | 是 | 服务端**必须**原样保留类型与值返回；整数 `echo` 不得强转为字符串 |
| `idempotency_key` | `string` | 否 | 建议长度 8–128 字符，用于写操作与副作用动作去重 |

### 3.2 响应信封 (Response Envelope)

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "sha256": "219444975e84044e5106a60a89fa9ef37ac1102817f3e418e9a668f472a18392"
  },
  "message": "ok",
  "echo": 42
}
```

| 字段 | 类型 | 约束 |
| :--- | :--- | :--- |
| `status` | `string` | 仅允许 `"ok"`、`"async"`、`"failed"` |
| `retcode` | `integer` | `ok` 为 `0`；`async` 为 `1`；`failed` 为 `1001–6004` 错误码 |
| `data` | `object \| null` | 成功或异步受理时的负载，失败时为 `null` 或诊断详情 |
| `message` | `string` | 面向诊断的简短文本 |
| `echo` | `string \| integer` | 与请求中 `echo` 保持**类型与值严格相等** |

### 3.3 事件信封 (Event Envelope)

```json
{
  "event_id": "evt_01J9XK2M7P3Q4R5S6T7U8V9W0X",
  "seq": 1024,
  "time": "2026-12-24T13:31:49.120Z",
  "type": "project.changed",
  "data": {
    "sprite": "Hero",
    "sha256": "219444975e84044e5106a60a89fa9ef37ac1102817f3e418e9a668f472a18392"
  }
}
```

- 客户端收到 WS 帧时，依据 `event_id` 与 `type` 路由至事件处理管线，依据 `status` / `retcode` / `echo` 路由至动作响应管线。

## 4. 幂等性 (`idempotency_key`)

- 服务端**必须**维护至少 **5 分钟（300 秒）** 的幂等缓存，键维度为 `(token_subject, action, idempotency_key)`，同时保存规范化 `params` 的 SHA-256 摘要。
- 命中缓存且摘要一致：直接重放原始响应信封，不得重复执行副作用。
- 命中缓存但 `action` 或 `params` 摘要不一致：**必须**拒绝并返回 `1007 IDEMPOTENCY_CONFLICT`。
- 缓存过期后，相同键按新请求处理。

## 5. 整数 `echo` 保留

- 服务端解析 JSON 时**必须**保留 `echo` 原始类型：请求 `"echo": 42` 必须返回 `"echo": 42`，请求 `"echo": "42"` 必须返回 `"echo": "42"`。
- 请求体无法解析导致缺失合法 `echo` 时，响应中 `echo` 设为 `""`。

## 6. 回环 Origin 校验与 HTTP CORS

- 监听于回环地址 `127.0.0.1:8765` 仍**必须**对携带 `Origin` 头的 HTTP 与 WS 握手执行精确白名单校验，防止跨站 WebSocket 劫持（CSWSH）与本地 CSRF。
- 未命中白名单的 `Origin` **必须**拒绝并返回 `2006 ORIGIN_NOT_ALLOWED`（HTTP 返回 `403`，WS 拒绝升级或以 `4003` 关闭）。
- 未携带 `Origin` 头的本地 CLI / SDK **应当**允许通过，但仍受 Bearer Token 约束。
- `OPTIONS` 预检请求在 `Origin` 合法时返回 `204 No Content`，回显精确的 `Access-Control-Allow-Origin: <origin>`（禁止与凭证混用 `*`），允许头为 `Authorization, Content-Type, X-OneBlock-Self-ID, X-File-Ext`，允许方法为 `GET, POST, OPTIONS`。

## 7. WebSocket 生命周期与重连策略

- 建连成功后，服务端发出的**第一帧必须**是 `meta.connected`（默认 `heartbeat_interval_ms: 30000`）。客户端收到 `meta.connected` 前**禁止**发送业务写动作。
- 连续 3 个心跳周期未收到 `meta.heartbeat` 或 PONG 时，客户端**应当**主动断开并重连。
- 指数退避重连规则：初始延迟 `1s`，每次失败 `2x` 递增，**上限 `60s`**，施加 **`±20%` 均匀抖动**；连接稳定存活满 **`10s`** 后重置退避计数；收到 WS 关闭码 **`4001` / `4002` / `4003`** 时**必须**立即停止自动重连。

## 8. 报文限制与限流

- 单条 JSON 请求体默认上限 `16 MiB`，超限返回 `1005 PAYLOAD_TOO_LARGE`。
- 触发限流返回 `1006 RATE_LIMITED`，HTTP 响应**应当**携带 `Retry-After`（秒）。
