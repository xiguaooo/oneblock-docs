# 返回码与错误处理

返回码与错误处理规范定义了 OneBlock 协议统一的响应状态语义、分段错误码表、诊断信息格式以及客户端重试退避策略。通过确定性的错误分类，客户端与 AI Agent 能够准确区分“可以自动重试的瞬时故障”与“需要人工或模型修正参数的永久错误”。

请结合 [数据结构与 Scratch-IR 编码](/spec/data-types) 中的统一响应信封与 [身份验证与安全边界](/spec/authentication) 阅读本页。

## status 与 retcode 语义分工

`status` 与 `retcode` 的语义分工提供了两层互补的结果判断机制：顶层 `status` 供程序做快速分支处理，细分的整数 `retcode` 用于精确定位具体原因与恢复策略。

| `status` 值 | `retcode` 范围 | 含义 | 客户端标准处理 |
| :--- | :--- | :--- | :--- |
| `ok` | `0` | 指令已同步执行成功 | 正常读取 `data` 字段并继续流程 |
| `async` | `1` | 指令已受理并在后台执行，结果稍后通过事件推送 | 记录任务 ID，监听对应完成事件（如 `diff.ready`） |
| `failed` | `1000`–`6999` | 指令执行失败，未达到预期结果 | 根据 `retcode` 分段决定重试、修正参数或提示用户 |

在 HTTP POST 模式下，除非请求在传输或鉴权网关层即被拦截（如 HTTP `401`、`403`、`413`、`429`），实现端仍应尽量返回 HTTP `200` 并在 JSON 响应体中携带标准的 `status: "failed"` 与对应 `retcode`，以确保与 WebSocket 模式的错误处理逻辑完全一致。

## 分段返回码对照表

分段返回码按故障所属层次划分为六个千位区间，帮助你仅凭数字前缀就能快速判断问题来自网络传输、权限安全、参数校验还是虚拟机内部。

### 1xxx 传输与协议错误

1xxx 错误码表示请求在协议信封、版本协商、消息体积或调用频率层面不符合传输规范。

| retcode | 名称 | 说明 | 可否自动重试 |
| :--- | :--- | :--- | :--- |
| `1001` | `INVALID_JSON` | 请求体不是合法的 UTF-8 JSON 文本 | 否，需修正序列化逻辑 |
| `1002` | `INVALID_ENVELOPE` | 缺少必填信封字段（如 `action` 或 `params`）或字段类型错误 | 否 |
| `1003` | `ACTION_MISMATCH` | HTTP URL 路径中的指令名与请求体 `action` 字段不一致 | 否 |
| `1004` | `PROTOCOL_VERSION_UNSUPPORTED` | 客户端请求的协议主版本不受当前实现端支持 | 否，需升级客户端或宿主 |
| `1005` | `PAYLOAD_TOO_LARGE` | 请求体超过 `max_request_bytes` 体积上限 | 否，需拆分或改用路径引用 |
| `1006` | `RATE_LIMITED` | 触发令牌桶限流，响应 `data.retry_after_ms` 给出等待时间 | 是，按建议等待后重试 |
| `1007` | `REQUEST_TIMEOUT` | 指令处理超过实现端内部等待时限 | 仅幂等操作可退避重试 |

### 2xxx 身份验证与权限错误

2xxx 错误码表示请求未通过令牌校验、权限作用域检查、用户确认或工作区路径边界防护。

| retcode | 名称 | 说明 | 可否自动重试 |
| :--- | :--- | :--- | :--- |
| `2001` | `UNAUTHORIZED` | 缺失访问令牌、令牌格式非法或签名无效 | 否，需检查令牌配置 |
| `2002` | `TOKEN_EXPIRED` | 访问令牌已超过有效期或已被轮换吊销 | 否，需重新签发令牌 |
| `2003` | `FORBIDDEN_SCOPE` | 当前令牌缺少执行该指令所需的权限作用域（如 `write`、`execute`） | 否，需申请更高权限令牌 |
| `2004` | `APPROVAL_REJECTED` | 需用户显式确认的高危操作被拒绝或确认超时 | 否，需尊重用户决策 |
| `2005` | `PATH_TRAVERSAL_DENIED` | 路径参数越出工程根目录、包含 `..` 或指向受禁隐藏目录 | 否，需修正为合法相对路径 |
| `2006` | `ORIGIN_NOT_ALLOWED` | WebSocket 握手 `Origin` 不在受信任白名单内 | 否 |

### 3xxx 参数与资源不存在错误

3xxx 错误码表示指令名称未知、参数不符合契约要求，或请求操作的目标工程、角色、资源与快照不存在。

| retcode | 名称 | 说明 | 可否自动重试 |
| :--- | :--- | :--- | :--- |
| `3001` | `UNKNOWN_ACTION` | 请求的 `action` 不存在或当前实现端未实现该可选指令 | 否 |
| `3002` | `INVALID_PARAMS` | 缺少必填参数、参数类型错误或枚举取值越界 | 否，需修正参数 |
| `3003` | `PROJECT_NOT_OPEN` | 当前会话尚未打开任何活动工程 | 否，需先调用 `project.open` |
| `3004` | `SPRITE_NOT_FOUND` | 指定的角色名称在当前工程中不存在 | 否 |
| `3005` | `ASSET_NOT_FOUND` | 指定的造型或声音资源不存在 | 否 |
| `3006` | `CHECKPOINT_NOT_FOUND` | 指定的 `checkpoint_id` 不存在或已被清理 | 否 |
| `3007` | `ALREADY_EXISTS` | 尝试创建的角色或资源名称已存在 | 否 |

### 4xxx Scratch-IR 校验与 opcode 白名单错误

4xxx 错误码专门用于反馈 Scratch-IR 解析、双向编译与 opcode 白名单校验中的问题，帮助 AI Agent 自动读取行号与建议并完成自我修复。

| retcode | 名称 | 说明 | 可否自动重试 |
| :--- | :--- | :--- | :--- |
| `4001` | `IR_SYNTAX_ERROR` | Scratch-IR 存在缩进错误、括号不匹配或未知语法结构 | 否，需根据行号修正文本 |
| `4002` | `UNKNOWN_OPCODE` | 使用了不在标准白名单内的虚构或不受支持 opcode | 否，需替换为建议的合法 opcode |
| `4003` | `EXTENSION_NOT_DECLARED` | 脚本引用了尚未在 `project.meta.json` 中声明的扩展积木 | 否，需先声明并授权扩展 |
| `4004` | `INVALID_BLOCK_ARGS` | 积木参数槽位数量不匹配、枚举非法或变量引用未定义 | 否，需修正参数 |
| `4005` | `IR_METADATA_INVALID` | `@pos` 坐标或 `@note` 注释装饰器格式不合法 | 否 |

### 5xxx 文件系统、快照与差异冲突错误

5xxx 错误码反映本地磁盘读写失败、乐观锁版本冲突或 Git 目录解构异常，帮助你避免静默覆盖人类用户的并发编辑。

| retcode | 名称 | 说明 | 可否自动重试 |
| :--- | :--- | :--- | :--- |
| `5001` | `IO_ERROR` | 磁盘读写失败、权限不足或磁盘空间已满 | 否，需排查宿主环境 |
| `5002` | `VERSION_CONFLICT` | `script.apply_ir` 传入的 `base_sha256` 与当前文件不一致 | 否，需重新拉取并合并 |
| `5003` | `DIFF_COMPUTE_FAILED` | Visual Block Diff 引擎计算差异时发生异常 | 否 |
| `5004` | `CHECKPOINT_CORRUPTED` | 目标检查点快照文件损坏或校验和不匹配 | 否 |
| `5005` | `SB3_EXPORT_FAILED` | 打包导出 `.sb3` 文件失败 | 否 |

### 6xxx 运行时 VM 与内部执行错误

6xxx 错误码表示虚拟机运行时故障或实现端未捕获的内部异常，出现此类错误时通常建议收集日志并排查宿主状态。

| retcode | 名称 | 说明 | 可否自动重试 |
| :--- | :--- | :--- | :--- |
| `6001` | `VM_NOT_READY` | 虚拟机尚未完成初始化，暂时无法执行运行态指令 | 是，等待 `1s` 后重试一次 |
| `6002` | `VM_EXECUTION_ERROR` | 虚拟机运行或触发广播过程中发生异常 | 否，需检查 `vm.log` |
| `6003` | `GHOST_CHANNEL_BUSY` | 内联补全快速通道繁忙或已被新的请求取消 | 否，直接丢弃旧建议 |
| `6004` | `INTERNAL_ERROR` | 实现端未预期的内部错误（不向外部泄露敏感堆栈） | 可限次退避重试一次 |

## 典型错误响应 JSON 示例

以下示例展示了限流与 Scratch-IR 白名单拦截两类高频错误的标准结构，帮助客户端解析 `data` 中的辅助诊断字段。

### 触发限流（1006）

```json
{
  "status": "failed",
  "retcode": 1006,
  "data": {
    "retry_after_ms": 1200,
    "limit_scope": "action.write"
  },
  "message": "请求过于频繁，请稍后重试",
  "echo": "ir-009"
}
```

### opcode 白名单校验失败（4002）

```json
{
  "status": "failed",
  "retcode": 4002,
  "data": {
    "sprite": "Hero",
    "diagnostics": [
      {
        "line": 4,
        "column": 5,
        "opcode": "motion_teleport",
        "message": "未知操作码 motion_teleport",
        "suggestion": "motion.goto_xy(x, y)"
      }
    ]
  },
  "message": "Scratch-IR 包含未授权或不存在的操作码",
  "echo": "ir-010"
}
```

### 乐观锁版本冲突（5002）

```json
{
  "status": "failed",
  "retcode": 5002,
  "data": {
    "sprite": "Hero",
    "expected_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "actual_sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4"
  },
  "message": "角色脚本已被其他操作修改，请先重新读取最新代码",
  "echo": "ir-011"
}
```

## 客户端重试与退避策略

客户端重试策略帮助你对瞬时故障实现稳健的自愈，同时避免对参数错误或权限拒绝进行无效的重复轰炸。

1. **严格区分可重试错误**：仅对 `1006`（限流）、`1007`（幂等超时）、`6001`（虚拟机未就绪）以及网络层断流执行自动重试；所有 `2xxx`、`3xxx`、`4xxx` 错误必须立即中止重试并向上层反馈。
2. **优先尊重 `retry_after_ms`**：遇到 `1006` 时，直接等待 `data.retry_after_ms` 加上 `0`–`200` 毫秒随机抖动。
3. **写操作携带幂等键**：对 `sprite.create`、`script.apply_ir` 等写操作发起重试前，务必保持与首次请求完全一致的 `idempotency_key`。
4. **设置最大重试上限**：单次指令建议最多重试 `3` 次，总耗时上限不超过原始请求超时时间的 `3` 倍，防止任务长时间挂起。

## 错误排障对照表

当你或 AI Agent 在集成过程中遇到高频错误时，可参考下表快速定位原因与处置步骤。

| 错误表现 | 常见 retcode | 优先检查项 | 推荐解决方式 |
| :--- | :--- | :--- | :--- |
| 连接被拒绝或超时 | 网络错误 | 宿主是否启动、监听地址是否为 `127.0.0.1` | 核对端口与模式配置，参阅 [传输方式与连接握手](/spec/transport) |
| 升级 WebSocket 失败 | `2001` / `2006` | `Authorization` 请求头与 `Origin` 白名单 | 更新有效令牌或添加受信任 Origin |
| 写操作被拦截 | `2003` / `2004` | 令牌作用域列表与桌面端确认弹窗 | 为令牌补充最小所需权限，或引导用户在宿主确认 |
| AI 生成代码反复报错 | `4001` / `4002` | `data.diagnostics` 中的行号与 `suggestion` | 将诊断列表回传给模型执行定向修正 |
| 应用补丁提示冲突 | `5002` | 人类或 Git 刚刚修改了同一角色文件 | 重新调用 `script.get_ir` 拉取最新代码与哈希后重算差异 |

完成协议规范六篇文档的阅读后，你可以继续查看 [Python 接入示例](/dev/examples-python)、[Node.js 接入示例](/dev/examples-node) 或 [实现端开发指南](/dev/implementer-guide) 开始实际集成。
