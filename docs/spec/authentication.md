# 鉴权与作用域规范 (Authentication & Scopes)

规范版本：`1.0.0`。本文档定义 Bearer Token 传递、5 个独立非层级作用域、WS 鉴权关闭码、回环 Origin 防护与人工审批流。

## 1. 鉴权凭据传递

| 通道 | 必填头部 / 字段 | 约束 |
| :--- | :--- | :--- |
| HTTP API | `Authorization: Bearer <token>` | 缺失或无效返回 `2001 UNAUTHORIZED` |
| HTTP 资源上传/读取 | `Authorization: Bearer <token>` | 分别要求 `write` / `read` Scope |
| 正向 WS | `Authorization: Bearer <token>`（浏览器端可用 `Sec-WebSocket-Protocol` 承载） | 禁止在日志中记录完整明文 Token |
| 反向 WS | `Authorization: Bearer <token>` + `X-OneBlock-Self-ID: <id>` | 任一头部缺失时宿主**必须**拒绝握手 |

凭据过期**必须**返回 `2002 TOKEN_EXPIRED`。服务端**应当**使用恒定时间比较校验令牌摘要。

## 2. 五个独立作用域 (Non-Hierarchical Scopes)

OneBlock 定义 5 个相互正交的作用域，**不存在隐式继承关系**（持有 `write` 不自动拥有 `read`、`execute`、`diff` 或 `native`）。

| Scope | 语义 | 覆盖动作与端点 |
| :--- | :--- | :--- |
| `read` | 读取项目元数据、IR、资源、状态与订阅事件 | `get_status`, `get_version`, `event.subscribe`, `project.get_meta`, `project.get_tree`, `sprite.list`, `asset.list`, `script.get_ir`, `script.validate_ir`, `checkpoint.list`, `vm.get_variables`, `vm.get_state`, `GET /oneblock/v1/assets/<md5>.<ext>` |
| `write` | 修改工作区文件、脚本 IR、角色、检查点与导出 | `project.open`, `project.export_sb3`, `sprite.create`, `sprite.delete`, `script.apply_ir`, `checkpoint.create`, `checkpoint.rollback`, `POST /oneblock/v1/assets/upload` |
| `execute` | 控制 Scratch VM 启停与广播 | `vm.start`, `vm.stop`, `vm.broadcast` |
| `diff` | 生成积木级差异预览、回滚确认与幽灵补全 | `diff.preview`, `checkpoint.rollback`, `completion.suggest_ghost` |
| `native` | 涉及原生 I/O 或宿主桥接的高敏扩展能力 | 声明 `native` 能力的扩展动作与原生编译桥接 |

最小权限硬性约束：
- `project.export_sb3` 涉及磁盘文件写入，**必须**持有 `write` Scope。
- `checkpoint.rollback` 涉及差异核对与工作区覆写，**必须**同时持有 `write` + `diff` 两个 Scope。
- `event.subscribe` **必须**持有 `read` Scope。
- 缺少任一必需 Scope 时，服务端**必须**返回 `2003 FORBIDDEN_SCOPE`，不得泄露受保护资源元数据。

## 3. WebSocket 鉴权关闭码

收到以下 3 个不可恢复关闭码时，客户端**必须**立即停止自动重连：

| WS Close Code | 对应错误码 | 触发条件 | 客户端动作 |
| :--- | :--- | :--- | :--- |
| `4001` | `2001 UNAUTHORIZED` | Token 缺失、签名无效或 `X-OneBlock-Self-ID` 非法 | 停止重连，重新获取凭据 |
| `4002` | `2002 TOKEN_EXPIRED` | Token 过期或已吊销 | 停止重连，刷新凭据后重连 |
| `4003` | `2003` / `2006` | 权限不足或 `Origin` 不在白名单 | 停止重连，修正策略或白名单 |

## 4. 回环 Origin 与路径穿越防护

- 即使仅监听 `127.0.0.1:8765`，服务端仍**必须**对包含 `Origin` 头的请求做精确白名单匹配（协议 + 主机 + 端口），未授权返回 `2006 ORIGIN_NOT_ALLOWED`。
- 所有路径、角色名、检查点 ID 与资源名在进入文件系统前**必须**做规范化与 `realpath` 校验；检测到 `..`、绝对路径、空字节或符号链接逃逸，立即返回 `2005 PATH_TRAVERSAL_DENIED`。

## 5. 人工审批流 (Approval Flow)

宿主策略要求人工确认的高风险动作（如 `checkpoint.rollback`、`vm.start` 或 `native` 动作）**可选**转为异步审批：

1. 动作请求立即返回 `status: "async"`, `retcode: 1`（`ASYNC_ACCEPTED`），原样保留 `echo`。
2. 服务端推送 `approval.requested`（必须携带原始 `echo` 与 `timeout_ms`）：

```json
{
  "event_id": "evt_01J9XK50000000000000000001",
  "seq": 1025,
  "time": "2026-12-24T13:32:00.000Z",
  "type": "approval.requested",
  "data": {
    "approval_id": "apr_7a8b9c0d",
    "echo": 42,
    "action": "checkpoint.rollback",
    "reason": "Rollback Hero scripts to cp_0012",
    "timeout_ms": 60000
  }
}
```

3. 裁决完成后推送 `approval.resolved`，其中 `decision` 仅允许 `"approved"`、`"rejected"` 或 `"expired"`。
4. 若裁决非 `"approved"`，服务端**必须**中止动作执行并以 `2004 APPROVAL_REJECTED` 结束该操作。

## 6. 审计日志约束

- 服务端**应当**记录 `time`、`self_id`、`token_id`、`scopes`、`action`、`retcode`、`idempotency_key`。
- 审计日志**必须**脱敏 `Authorization` 请求头与明文令牌。
