# 动作规范 (Actions Reference)

规范版本：`1.0.0`。共定义 **24 个规范动作**，通过 `POST /oneblock/v1/<action>` 或 WebSocket 发送请求信封调用。

## 1. 动作总览表 (24 Actions)

| # | Action | 必需 Scope | 说明 |
| :--- | :--- | :--- | :--- |
| 1 | `get_status` | `read` | 获取宿主与工作区状态 |
| 2 | `get_version` | `read` | 获取协议与实现版本 |
| 3 | `event.subscribe` | `read` | 订阅或更新事件过滤集合 |
| 4 | `project.get_meta` | `read` | 获取当前项目元数据 |
| 5 | `project.open` | `write` | 打开指定工作区项目 |
| 6 | `project.export_sb3` | `write` | 构建并导出 `.sb3` 文件 |
| 7 | `project.get_tree` | `read` | 获取工作区目录树与哈希 |
| 8 | `sprite.list` | `read` | 列出所有角色与舞台 |
| 9 | `sprite.create` | `write` | 创建新角色 |
| 10 | `sprite.delete` | `write` | 删除指定角色 |
| 11 | `asset.list` | `read` | 列出根目录 `assets/` 清单 |
| 12 | `script.get_ir` | `read` | 读取角色 `code.scratchdsl` 与 SHA-256 |
| 13 | `script.validate_ir` | `read` | 校验 IR 语法与积木参数 |
| 14 | `script.apply_ir` | `write` | 乐观锁写入 IR 并同步 VM |
| 15 | `diff.preview` | `diff` | 预览提案 IR 的结构化积木差异 |
| 16 | `checkpoint.create` | `write` | 创建工作区检查点 |
| 17 | `checkpoint.list` | `read` | 列出所有检查点 |
| 18 | `checkpoint.rollback` | `write` + `diff` | 原子回滚磁盘与 VM 状态 |
| 19 | `vm.start` | `execute` | 启动 Scratch VM |
| 20 | `vm.stop` | `execute` | 停止 Scratch VM |
| 21 | `vm.broadcast` | `execute` | 向 VM 发送广播消息 |
| 22 | `vm.get_variables` | `read` | 读取全局或指定角色变量 |
| 23 | `vm.get_state` | `read` | 读取 VM 运行状态快照 |
| 24 | `completion.suggest_ghost` | `diff` | 基于前后缀 IR 生成幽灵块补全建议 |

## 2. 系统与订阅动作

### 2.1 `get_status` / `get_version`

- `get_status`（`read`）：无必填参数；返回 `{ "ready": true, "project_open": true, "vm_running": false, "locked": false, "active_project": "demo" }`。
- `get_version`（`read`）：无必填参数；返回 `{ "protocol_version": "1.0.0", "implementation": { "name": "agentwarp", "version": "1.0.0", "mode": "desktop" } }`。

### 2.2 `event.subscribe`

- Scope：`read`。
- `params`：`{ "types": ["project.*", "diff.ready", "vm.variable_changed"], "watch_variables"?: ["score"] }`。支持精确匹配与后缀 `.*` 通配；非法模式返回 `3002 INVALID_PARAMS`。
- 返回：`{ "subscribed": ["project.*", "diff.ready", "vm.variable_changed"], "watch_variables": ["score"] }`。

## 3. 项目、角色与资源动作

| Action | `params` | 关键返回值 (`data`) | 常见错误码 |
| :--- | :--- | :--- | :--- |
| `project.get_meta` | `{}` | `{ schema_version, name, root_path, tree_sha256, sprites }` | `3003` |
| `project.open` | `{ path }` | `{ name, tree_sha256, opened_at }` | `2005`, `5001`, `5003` |
| `project.export_sb3` | `{ output_path? }` | `{ sb3_path, size_bytes, sha256 }` | `2003`, `2005`, `3003`, `5003` |
| `project.get_tree` | `{}` | `{ files: [{ path, sha256, size_bytes }] }` | `3003`, `5003` |
| `sprite.list` | `{}` | `{ sprites: [{ name, is_stage, sha256 }] }` | `3003` |
| `sprite.create` | `{ name, costume_md5? }` | `{ name, path, sha256 }` | `3002`, `3003`, `3006`, `5001` |
| `sprite.delete` | `{ name }` | `{ deleted: true, name }` | `3003`, `3004`, `5001` |
| `asset.list` | `{}` | `{ assets: [AssetMeta] }` | `3003` |

## 4. 脚本 IR 与差异预览动作

### 4.1 `script.get_ir`

- Scope：`read`；`params`：`{ "sprite": "Hero" }`。
- 返回：`{ "sprite": "Hero", "ir": "...", "sha256": "219444975e84044e5106a60a89fa9ef37ac1102817f3e418e9a668f472a18392" }`。
- 错误：`3003 PROJECT_NOT_OPEN`、`3004 SPRITE_NOT_FOUND`。

### 4.2 `script.validate_ir`

- Scope：`read`；`params`：`{ "sprite": "Hero", "ir": "<scratchdsl>" }`。
- 返回：`{ "valid": true, "blocks_count": 4, "warnings": [] }`。
- 语法或语义错误返回 `4001`–`4005`；降级编译警告在 `warnings` 中携带 `4101`–`4108`。

### 4.3 `script.apply_ir`

- Scope：`write`。
- `params`：`sprite`（必填）、`ir`（必填）、`base_sha256`（必填）、`create_checkpoint`（可选，默认 `true`）。
- 返回：`{ "sprite": "Hero", "sha256": "...", "checkpoint_id": "cp_0002" }`。
- 锁与原子性约束：
  - 工作区被其他写事务占用时**必须**立即返回 `5001 WORKSPACE_LOCKED`。
  - `base_sha256` 与当前磁盘文件不匹配时**必须**返回 `5002 VERSION_CONFLICT`。
  - 磁盘写入成功但 VM 热重载失败时**必须**回滚磁盘至写入前状态；若回滚亦失败，返回 `5005 ATOMIC_ROLLBACK_FAILED`。

### 4.4 `diff.preview`

- Scope：`diff`；`params`：`{ "sprite": "Hero", "proposed_ir": "<scratchdsl>" }`。
- 返回 `DiffResult`：`{ "base_checkpoint", "added", "deleted", "modified" }`（条目含可选 `pos`），并**应当**广播 `diff.ready` 事件。

## 5. 检查点与原子回滚动作

- `checkpoint.create`（`write`）：`params: { "label"?: "before-refactor" }`，返回 `CheckpointMeta`，失败返回 `5004 CHECKPOINT_FAILED`。
- `checkpoint.list`（`read`）：`params: {}`，返回 `{ "checkpoints": [CheckpointMeta] }`。
- `checkpoint.rollback`（**必须同时持有 `write` + `diff`**）：`params: { "checkpoint_id": "cp_0001" }`。
  1. 获取工作区独占写锁（冲突返回 `5001`）。
  2. 校验 `checkpoint_id` 存在（缺失返回 `3005`）。
  3. 暂存当前磁盘与 VM 快照，写入目标检查点并重载 VM。
  4. 任一步骤失败时**必须**同时恢复磁盘与 VM；恢复失败返回 `5005 ATOMIC_ROLLBACK_FAILED` 并锁定工作区。

## 6. VM 控制与幽灵补全动作

| Action | Scope | `params` | 关键返回值 (`data`) | 常见错误码 |
| :--- | :--- | :--- | :--- | :--- |
| `vm.start` | `execute` | `{ turbo_mode?: boolean }` | `{ running: true, turbo_mode }` | `3003`, `6001` |
| `vm.stop` | `execute` | `{}` | `{ running: false }` | `6001` |
| `vm.broadcast` | `execute` | `{ message: string }` | `{ broadcast: true, message }` | `3002`, `6001`, `6002` |
| `vm.get_variables` | `read` | `{ sprite?: string }` | `{ variables: { [name]: value } }` | `3003`, `3004` |
| `vm.get_state` | `read` | `{}` | `{ running, turbo_mode, fps, active_threads }` | `3003` |
| `completion.suggest_ghost` | `diff` | `{ sprite, prefix_ir, suffix_ir, max_blocks? }` | `{ ir_snippet, confidence, latency_ms }` | `1006`, `3003`, `3004`, `6003` |

`completion.suggest_ghost` **必须**运行在独立低延迟通道，不得申请工作区写锁；客户端取消请求时服务端**必须**中止推理并返回 `6003 COMPLETION_CANCELLED`（或关闭连接）。
