# 事件推送（Event）参考

事件推送参考定义了 OneBlock 协议在 WebSocket 全双工连接中由实现端主动发送给客户端的实时通知格式、顺序保证机制、核心事件目录与订阅过滤方式。通过事件驱动模型，外部应用和 AI Agent 可以实时感知工程变更、虚拟机运行状态以及用户的审批决策，无需高频轮询。

关于 WebSocket 建连与心跳超时判定，请先参阅 [传输方式与连接握手](/spec/transport)。如需查看对应的请求-响应操作，请参阅 [控制指令参考](/spec/actions)。

## 统一 Event 事件信封

统一 Event 事件信封规定了每一条主动推送消息的标准顶层字段，帮助客户端将事件消息与指令响应消息清晰区分并进行统一路由。

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `event_id` | string | 是 | 单条事件的全局或实例内唯一标识符，用于去重与日志追踪。 |
| `seq` | integer | 是 | 单会话内从 `1` 开始严格单调递增的正整数序号，用于顺序校验与断线检测。 |
| `time` | string | 是 | 事件产生时间，采用 ISO 8601 UTC 毫秒精度格式。 |
| `type` | string | 是 | 事件类型名称，采用 `<category>.<name>` 格式（如 `project.changed`、`vm.started`）。 |
| `data` | object | 是 | 与该事件类型对应的具体载荷对象；无额外载荷时为空对象 `{}`。 |

标准事件信封示例：

```json
{
  "event_id": "evt-0108-project-changed",
  "seq": 108,
  "time": "2026-12-18T10:31:04.220Z",
  "type": "project.changed",
  "data": {
    "project": "SpaceShooter",
    "reason": "external_file_save",
    "changed_files": ["sprites/Hero/code.scratchdsl"]
  }
}
```

## 事件顺序保证与断线补拉

事件顺序保证机制利用递增的 `seq` 序号帮助客户端识别丢包、乱序或重复事件，并在短暂断线重连后可靠恢复同步状态。

### 序号递增规则

- 每当 WebSocket 会话建立并发送首帧 `meta.connected` 时，实现端为该会话初始化 `seq = 1`。
- 此后推送的每一条事件（包括 `meta.heartbeat` 与各类业务事件），`seq` 严格递增 `+1`。
- 客户端在内存中记录已处理的最大序号 `last_seq`。若收到的事件 `seq <= last_seq`，说明为重复投递，应直接丢弃；若 `seq > last_seq + 1`，说明中间发生缺失，客户端应主动触发状态同步。

### 断线重连与状态补拉建议

实现端可选择性在环形缓冲区中保留最近 200 条非心跳事件。如果客户端重连后发现连接中断期间可能错过了变更，建议按以下顺序同步：

1. 若实现端在 `get_capabilities` 中声明支持历史事件回放，客户端可通过附带 `last_seq` 参数请求补发缺失事件。
2. 若实现端不支持回放或缓冲已溢出，客户端应直接调用 `get_status`、`project.get_meta` 与必要角色的 `script.get_ir` 重新构建最新快照，再继续监听后续实时事件。

## 生命周期事件

生命周期事件用于通报 WebSocket 会话的建立、健康心跳以及实现端的优雅退出，帮助客户端精准管理连接状态机。

### meta.connected

`meta.connected` 在 WebSocket 握手成功后由实现端立即推送，用于正式确认协议版本、实例 ID、心跳间隔与支持的能力清单。

```json
{
  "event_id": "evt-0001-meta-connected",
  "seq": 1,
  "time": "2026-12-18T10:15:00.120Z",
  "type": "meta.connected",
  "data": {
    "protocol_version": "1.0.0",
    "instance_id": "ide-desktop-7f3a",
    "heartbeat_interval_ms": 30000,
    "capabilities": ["project.git_layout", "script.scratch_ir", "diff.visual_blocks"]
  }
}
```

### meta.heartbeat

`meta.heartbeat` 由实现端按约定周期定期发送，用于维持连接活性并同步工程与虚拟机的简要运行摘要。

```json
{
  "event_id": "evt-0042-heartbeat",
  "seq": 42,
  "time": "2026-12-18T10:15:30.125Z",
  "type": "meta.heartbeat",
  "data": {
    "uptime_ms": 30005,
    "active_project": "SpaceShooter",
    "vm_running": true,
    "pending_approvals": 0
  }
}
```

### meta.shutdown

`meta.shutdown` 在实现端即将主动关闭或重启前发送，帮助你提前保存上下文、提示用户并避免在关闭窗口期内发起无意义的重试风暴。

```json
{
  "event_id": "evt-0999-shutdown",
  "seq": 999,
  "time": "2026-12-18T12:00:00.000Z",
  "type": "meta.shutdown",
  "data": {
    "reason": "user_quit",
    "grace_period_ms": 2000
  }
}
```

## 工程与文件事件

工程与文件事件在工作区打开、外部文件保存、角色更新或积木差异计算完成时触发，帮助外部 Agent 及时刷新内部索引与上下文缓存。

### project.opened

`project.opened` 在新工程成功加载到编辑器与虚拟机后触发，包含工程名称、布局类型与角色数量。

```json
{
  "event_id": "evt-0010-project-opened",
  "seq": 10,
  "time": "2026-12-18T10:16:00.000Z",
  "type": "project.opened",
  "data": {
    "name": "SpaceShooter",
    "layout": "git_deconstructed",
    "sprites_count": 4
  }
}
```

### project.changed

`project.changed` 在工程元数据或任意角色文件发生变更（无论是人类在界面操作、Git 切换分支还是其他客户端写入）时触发。

```json
{
  "event_id": "evt-0108-project-changed",
  "seq": 108,
  "time": "2026-12-18T10:31:04.220Z",
  "type": "project.changed",
  "data": {
    "project": "SpaceShooter",
    "reason": "git_checkout",
    "changed_files": ["project.meta.json", "sprites/Hero/code.scratchdsl"]
  }
}
```

### sprite.updated

`sprite.updated` 在单个角色的属性、脚本 IR 或造型声音资源发生变化时触发，附带最新脚本哈希以便客户端判断是否需要重新拉取。

```json
{
  "event_id": "evt-0112-sprite-updated",
  "seq": 112,
  "time": "2026-12-18T10:32:00.510Z",
  "type": "sprite.updated",
  "data": {
    "sprite": "Hero",
    "fields": ["code.scratchdsl"],
    "new_sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4"
  }
}
```

### diff.ready

`diff.ready` 在后台或异步计算的 Visual Block Diff 准备就绪时触发，帮助你向用户推送可审阅的高亮变更提示。

```json
{
  "event_id": "evt-0120-diff-ready",
  "seq": 120,
  "time": "2026-12-18T10:33:15.000Z",
  "type": "diff.ready",
  "data": {
    "diff_id": "diff-20261218-004",
    "sprite": "Hero",
    "summary": { "added": 1, "deleted": 1, "modified": 1 }
  }
}
```

## 运行态事件

运行态事件用于实时报告 Scratch 虚拟机的启动、停止、变量数值变化以及运行日志输出，帮助你构建自动化测试断言与调试控制台。

### vm.started 与 vm.stopped

`vm.started` 与 `vm.stopped` 分别在虚拟机开始执行或全部线程终止时推送，帮助客户端同步运行按钮状态与计时器。

```json
{
  "event_id": "evt-0130-vm-started",
  "seq": 130,
  "time": "2026-12-18T10:34:00.000Z",
  "type": "vm.started",
  "data": { "turbo_mode": false }
}
```

```json
{
  "event_id": "evt-0145-vm-stopped",
  "seq": 145,
  "time": "2026-12-18T10:34:18.400Z",
  "type": "vm.stopped",
  "data": { "reason": "stop_all_block", "runtime_ms": 18400 }
}
```

### vm.variable_changed

`vm.variable_changed` 在被监听或关键运行态变量的值发生变化时推送，实现端应对高频变化变量进行节流合并（建议默认不超过 20 次/秒），以防拥塞 WebSocket 通道。

```json
{
  "event_id": "evt-0136-var-changed",
  "seq": 136,
  "time": "2026-12-18T10:34:05.120Z",
  "type": "vm.variable_changed",
  "data": {
    "scope": "Stage",
    "name": "score",
    "old_value": 20,
    "new_value": 30
  }
}
```

### vm.log

`vm.log` 用于向外部调试器输出虚拟机运行时警告、扩展日志或错误堆栈，帮助你快速定位积木逻辑异常。

```json
{
  "event_id": "evt-0140-vm-log",
  "seq": 140,
  "time": "2026-12-18T10:34:09.000Z",
  "type": "vm.log",
  "data": {
    "level": "warn",
    "sprite": "Asteroid",
    "message": "造型名称 meteor-red 不存在，已忽略切换操作"
  }
}
```

## 用户交互与审批事件

用户交互与审批事件连接了宿主界面中的人类决策与自动化 Agent 工作流，确保高危操作和 AI 补全反馈能够及时回传。

### approval.requested

`approval.requested` 在高风险操作（如未沙盒扩展加载、删除非空角色）被实现端挂起等待人类确认时发送，通知客户端展示等待状态与操作摘要。

```json
{
  "event_id": "evt-0160-approval-req",
  "seq": 160,
  "time": "2026-12-18T10:36:00.000Z",
  "type": "approval.requested",
  "data": {
    "approval_id": "apr-7721",
    "action": "sprite.delete",
    "target": "Asteroid",
    "risk_level": "medium",
    "summary": "删除包含 18 个积木的角色 Asteroid",
    "expires_at": "2026-12-18T10:38:00.000Z"
  }
}
```

### approval.resolved

`approval.resolved` 在用户于宿主界面完成批准、拒绝或请求超时后推送，帮助挂起的 Agent 流程立即恢复或终止。

```json
{
  "event_id": "evt-0162-approval-res",
  "seq": 162,
  "time": "2026-12-18T10:36:14.800Z",
  "type": "approval.resolved",
  "data": {
    "approval_id": "apr-7721",
    "decision": "rejected",
    "decided_by": "local_user"
  }
}
```

### ghost.accepted

`ghost.accepted` 在用户按下 `Tab` 键采纳了由 `completion.suggest_ghost` 提供的内联 Ghost Blocks 补全建议时触发，帮助客户端收集采纳指标并更新局部编辑状态。

```json
{
  "event_id": "evt-0175-ghost-accepted",
  "seq": 175,
  "time": "2026-12-18T10:38:22.000Z",
  "type": "ghost.accepted",
  "data": {
    "suggestion_id": "gh-88412",
    "sprite": "Hero",
    "blocks_inserted": 2
  }
}
```

## 客户端订阅过滤（event.subscribe）

客户端订阅过滤允许你在连接建立后按需声明关注的事件类型与变量名，帮助你减少不必要的高频事件流量并降低客户端解析开销。

若客户端未调用 `event.subscribe`，默认接收除高频 `vm.variable_changed` 以外的全部标准事件。调用时支持精确匹配与通配符前缀（如 `project.*`）：

```json
{
  "action": "event.subscribe",
  "params": {
    "types": [
      "meta.*",
      "project.*",
      "approval.*",
      "vm.started",
      "vm.stopped",
      "vm.variable_changed"
    ],
    "watch_variables": ["score", "alive"]
  },
  "echo": "sub-001"
}
```

成功响应后，实现端仅向该连接推送匹配的事件类型（`meta.connected` 与 `meta.shutdown` 始终保留投递以确保连接生命周期完整）。关于异常状态的处理与重试，请继续阅读 [返回码与错误处理](/spec/errors)。
