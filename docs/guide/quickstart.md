# 快速开始

本页演示从零跑通一次完整的协议闭环：状态检查、读取元数据与角色 IR、静态校验、积木差异预览、原子写入、检查点回滚、启动 VM 以及 WebSocket 事件订阅。默认监听地址为 `127.0.0.1:8765`。

## 前置条件

1. 本地已启动兼容 OneBlock `/oneblock/v1` 协议的宿主实现（例如参考实现 [AgentWarp](https://xiguaooo.github.io/agentwarp-docs/)）。
2. 已获取包含所需独立 Scope（`read`、`diff`、`write`、`execute`）的访问令牌（见 [鉴权与权限](/spec/authentication)）。

```bash
export ONEBLOCK_HTTP="http://127.0.0.1:8765/oneblock/v1"
export ONEBLOCK_WS="ws://127.0.0.1:8765/oneblock/v1/ws"
export ONEBLOCK_TOKEN="<your-bearer-token>"
```

## 1. 检查状态与项目元数据

所有 HTTP 动作均使用 `POST /oneblock/v1/<action>`（点号原样保留，不做 URL 编码）：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/get_status" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "get_status",
    "params": {},
    "echo": "req-001"
  }'
```

预期响应：

```json
{
  "status": "ok",
  "retcode": 0,
  "data": { "ready": true, "project_open": true, "vm_running": false, "locked": false },
  "message": "ok",
  "echo": "req-001"
}
```

读取当前打开项目的元数据与角色列表：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/project.get_meta" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "project.get_meta",
    "params": {},
    "echo": "req-002"
  }'
```

## 2. 读取角色 IR 与基准哈希

读取 `Hero` 的 `code.scratchdsl` 与当前 `sha256`：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/script.get_ir" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "script.get_ir",
    "params": { "sprite": "Hero" },
    "echo": "req-003"
  }'
```

记录响应 `data.sha256`，后续写入时作为乐观锁 `base_sha256` 传入。

## 3. 静态校验与差异预览

写入前先调用 `script.validate_ir` 校验语法（返回 `blocks_count`）：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/script.validate_ir" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "script.validate_ir",
    "params": {
      "sprite": "Hero",
      "ir": "@pos(0, 0)\n@event.when_green_flag() {\n  var score = 0;\n  data.set_variable(variable=#VARIABLE:\"score\", value=~0);\n  motion.move_steps(steps=~10);\n}\n"
    },
    "echo": "req-004"
  }'
```

调用 `diff.preview`（需 `diff` Scope）预览块级增删改，同时服务端会广播 `diff.ready` 事件：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/diff.preview" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "diff.preview",
    "params": {
      "sprite": "Hero",
      "proposed_ir": "@pos(0, 0)\n@event.when_green_flag() {\n  var score = 0;\n  data.set_variable(variable=#VARIABLE:\"score\", value=~0);\n  motion.move_steps(steps=~10);\n}\n"
    },
    "echo": "req-005"
  }'
```

## 4. 原子写入与检查点回滚

调用 `script.apply_ir`（需 `write` Scope），同时携带 `base_sha256`、`idempotency_key` 与 `create_checkpoint: true`：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/script.apply_ir" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "script.apply_ir",
    "params": {
      "sprite": "Hero",
      "ir": "@pos(0, 0)\n@event.when_green_flag() {\n  var score = 0;\n  data.set_variable(variable=#VARIABLE:\"score\", value=~0);\n  motion.move_steps(steps=~10);\n}\n",
      "base_sha256": "<上一步返回的 sha256>",
      "create_checkpoint": true
    },
    "echo": "req-006",
    "idempotency_key": "apply-hero-001"
  }'
```

手动创建检查点（`write`）与回滚（需同时持有 `write` + `diff`）：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/checkpoint.create" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"checkpoint.create","params":{"label":"before-refactor"},"echo":"req-007"}'

curl -sS -X POST "$ONEBLOCK_HTTP/checkpoint.rollback" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"checkpoint.rollback","params":{"checkpoint_id":"cp_0001"},"echo":"req-008"}'
```

## 5. 启动 VM 与订阅 WebSocket 事件

启动运行（需 `execute` Scope）：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/vm.start" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"vm.start","params":{"turbo_mode":false},"echo":"req-009"}'
```

连接 `ws://127.0.0.1:8765/oneblock/v1/ws` 后，客户端**必须先等待首帧 `meta.connected`**（含 `heartbeat_interval_ms: 30000`、`capabilities` 与 `implementation`），再发送 `event.subscribe`：

```json
{
  "action": "event.subscribe",
  "params": {
    "types": ["project.changed", "diff.ready", "vm.started", "approval.requested"],
    "watch_variables": ["score"]
  },
  "echo": "sub-001"
}
```

完整事件字段见 [事件规范](/spec/events)，完整 SDK 代码见 [Python 示例](/dev/examples-python) 与 [Node 示例](/dev/examples-node)。
