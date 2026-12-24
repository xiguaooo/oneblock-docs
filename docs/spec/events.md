# 事件规范 (Events Reference)

规范版本：`1.0.0`。共定义 **14 类标准事件**，通过正向或反向 WebSocket 通道向客户端推送。

## 1. 统一事件信封

```json
{
  "event_id": "evt_01J9XK2M7P3Q4R5S6T7U8V9W0X",
  "seq": 42,
  "time": "2026-12-24T13:31:49.120Z",
  "type": "project.changed",
  "data": {
    "sprite": "Hero",
    "sha256": "219444975e84044e5106a60a89fa9ef37ac1102817f3e418e9a668f472a18392"
  }
}
```

- `event_id`：`evt_` 前缀的全局唯一标识。
- `seq`：单次 WS 连接内严格单调递增的 `uint64`（从 `1` 起）。
- `time`：ISO-8601 UTC 时间戳（`Z` 结尾）。
- `type`：`<category>.<name>` 格式；客户端禁止假设存在顶层 `"event"` 字段或 `"type": "event"` 包装。

### 客户端 `seq` 去重硬性规则

- 客户端**必须**在每次 WS 连接建立（含重连）时将本地水位线重置为 `last_seq = 0`。
- 收到任意事件帧时，若 `seq <= last_seq`，客户端**必须直接丢弃**该帧，不得分发给业务回调。
- 仅当 `seq > last_seq` 时更新 `last_seq = seq` 并执行分发。

## 2. 十四类标准事件目录

| # | `type` | 触发时机 | 关键 `data` 字段 |
| :--- | :--- | :--- | :--- |
| 1 | `meta.connected` | WS 握手完成后的**强制第一帧** | `protocol_version`, `heartbeat_interval_ms`, `capabilities`, `scopes`, `implementation` |
| 2 | `meta.heartbeat` | 周期性保活（默认 `30000ms`） | `uptime_ms`, `vm_running` |
| 3 | `meta.disconnected` | 服务端主动优雅关闭前 | `reason`, `close_code` |
| 4 | `project.opened` | 成功打开工作区 | `name`, `root_path`, `tree_sha256` |
| 5 | `project.changed` | 角色脚本、造型或元数据变更 | `sprite`, `sha256`, `checkpoint_id?` |
| 6 | `project.saved` | 工作区落盘或导出 `.sb3` 完成 | `path`, `sha256` |
| 7 | `diff.ready` | `diff.preview` 生成完成 | `sprite`, `base_checkpoint`, `added_count`, `deleted_count`, `modified_count` |
| 8 | `diff.applied` | 差异变更已应用至工作区 | `sprite`, `sha256`, `checkpoint_id` |
| 9 | `diff.rejected` | 用户在 UI 拒绝某次预览差异 | `sprite`, `reason` |
| 10 | `vm.started` | Scratch VM 进入运行态 | `turbo_mode`, `started_at` |
| 11 | `vm.stopped` | Scratch VM 停止运行 | `reason` |
| 12 | `vm.variable_changed` | 已订阅的 `watch_variables` 发生变化 | `sprite`, `variable`, `old_value`, `new_value` |
| 13 | `vm.error` | VM 运行时异常 | `opcode`, `sprite`, `message` |
| 14 | `approval.requested` | 高风险动作等待人工审批 | `approval_id`, `echo`, `action`, `reason`, `timeout_ms` |
| 15 | `approval.resolved` | 审批完成或超时 | `approval_id`, `echo`, `decision` (`approved` \| `rejected` \| `expired`) |

注：`approval.requested` 与 `approval.resolved` 构成审批事件对，均**必须**回传原始动作请求的 `echo`（保持原始 `string` 或 `integer` 类型），便于客户端关联此前返回的 `status: "async"` 请求。

## 3. 首帧 `meta.connected` 规范载荷

```json
{
  "event_id": "evt_01J9XK10000000000000000001",
  "seq": 1,
  "time": "2026-12-24T13:31:49.000Z",
  "type": "meta.connected",
  "data": {
    "protocol_version": "1.0.0",
    "heartbeat_interval_ms": 30000,
    "capabilities": [
      "project.git_layout",
      "script.scratch_ir",
      "diff.visual_blocks",
      "checkpoint.rollback",
      "completion.ghost_blocks"
    ],
    "scopes": ["read", "write", "execute", "diff"],
    "implementation": {
      "name": "agentwarp",
      "version": "1.0.0",
      "mode": "desktop"
    }
  }
}
```

必填字段：`protocol_version`、`heartbeat_interval_ms`、`capabilities`、`scopes`、`implementation`（其中 `name`、`version`、`mode` 均必填）。

## 4. 事件订阅过滤 (`event.subscribe`)

默认建连后服务端仅推送 `meta.*` 与 `approval.*` 事件。客户端需调用 `event.subscribe`（`read` Scope）声明需要接收的业务事件与变量监控列表：

```json
{
  "action": "event.subscribe",
  "params": {
    "types": ["project.*", "diff.ready", "vm.started", "vm.stopped", "vm.variable_changed"],
    "watch_variables": ["score", "hp"]
  },
  "echo": "sub-001"
}
```

- `types` 支持精确类型名或 `<category>.*` 前缀通配；`meta.*` 不可取消订阅。
- `vm.variable_changed` 仅对 `watch_variables` 中声明的变量名触发，避免高频变量变更淹没 WS 通道。
