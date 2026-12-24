# 错误码与诊断码规范 (Errors & Diagnostics)

规范版本：`1.0.0`。本文档定义响应信封 `retcode` 分段编码、编译降级诊断码 `4101–4108` 与客户端标准重试策略。

## 1. 状态与返回码映射

| `status` | `retcode` | 含义 |
| :--- | :--- | :--- |
| `"ok"` | `0` | 同步执行成功 |
| `"async"` | `1` | 请求已受理（如等待人工审批），最终结果通过事件通知，**客户端不得视为异常** |
| `"failed"` | `1001–6004` | 执行失败，按千位分段定位故障域 |

## 2. 分段错误码对照表

### `1xxx` 传输与协议层

| `retcode` | 符号名 | 触发条件 | 可重试 |
| :--- | :--- | :--- | :--- |
| `1001` | `INVALID_JSON` | 请求体不是合法 UTF-8 JSON | 否 |
| `1002` | `INVALID_ENVELOPE` | 缺少 `action`/`params`/`echo` 或类型非法 | 否 |
| `1003` | `ACTION_MISMATCH` | HTTP URL `<action>` 与请求体 `action` 不一致 | 否 |
| `1004` | `UNSUPPORTED_VERSION` | 路径版本不受支持 | 否 |
| `1005` | `PAYLOAD_TOO_LARGE` | 请求体超过上限（默认 `16 MiB`） | 否 |
| `1006` | `RATE_LIMITED` | 触发限流，按 `Retry-After` 退避 | 是 |
| `1007` | `IDEMPOTENCY_CONFLICT` | 同一 `idempotency_key` 传入了不同的 `action` 或 `params` | 否 |

### `2xxx` 鉴权与安全层

| `retcode` | 符号名 | 触发条件 | 可重试 |
| :--- | :--- | :--- | :--- |
| `2001` | `UNAUTHORIZED` | 缺少或无效的 Bearer Token | 否（需换凭据） |
| `2002` | `TOKEN_EXPIRED` | Token 已过期或被吊销 | 否（需刷新） |
| `2003` | `FORBIDDEN_SCOPE` | 缺少动作所需的独立 Scope | 否 |
| `2004` | `APPROVAL_REJECTED` | 人工审批拒绝或审批超时 | 否 |
| `2005` | `PATH_TRAVERSAL_DENIED` | 检测到路径穿越或符号链接逃逸 | 否 |
| `2006` | `ORIGIN_NOT_ALLOWED` | 请求 `Origin` 未命中白名单 | 否 |

### `3xxx` 参数与资源层

| `retcode` | 符号名 | 触发条件 | 可重试 |
| :--- | :--- | :--- | :--- |
| `3001` | `UNKNOWN_ACTION` | 未注册的 `action` 名称 | 否 |
| `3002` | `INVALID_PARAMS` | 参数缺失、类型错误或取值越界 | 否 |
| `3003` | `PROJECT_NOT_OPEN` | 当前工作区未打开任何项目 | 否 |
| `3004` | `SPRITE_NOT_FOUND` | 指定角色不存在 | 否 |
| `3005` | `CHECKPOINT_NOT_FOUND` | 指定 `checkpoint_id` 不存在 | 否 |
| `3006` | `ASSET_NOT_FOUND` | 指定 `<md5>.<ext>` 资源不存在 | 否 |

### `4xxx` Scratch-IR 与 Opcode 校验层

| `retcode` | 符号名 | 触发条件 | 可重试 |
| :--- | :--- | :--- | :--- |
| `4001` | `IR_SYNTAX_ERROR` | `code.scratchdsl` 词法或语法解析失败 | 否 |
| `4002` | `UNKNOWN_OPCODE` | 使用了未注册的核心 opcode | 否 |
| `4003` | `EXTENSION_NOT_DECLARED` | 使用了未在项目中声明的扩展积木 | 否 |
| `4004` | `INVALID_BLOCK_ARGS` | 积木实参个数、名称或值类型不合法 | 否 |
| `4005` | `IR_METADATA_INVALID` | `@pos` 等元数据格式非法 | 否 |

### `41xx` 编译器与语言降级诊断码（`oneblock-cc` / 互操作专用）

`4101–4108` 与核心协议 `4001–4005` 严格分段隔离，用于 `lowering-report.json` 与 `script.validate_ir` 的 `warnings` 列表：

| 诊断码 | 符号名 | 说明 |
| :--- | :--- | :--- |
| `4101` | `UNSUPPORTED_POINTER_OP` | 源码包含指针算术或手动内存管理 |
| `4102` | `UNSUPPORTED_CONCURRENCY` | 源码包含操作系统线程、锁或抢占式并发 |
| `4103` | `UNSUPPORTED_REFLECTION` | 源码包含动态反射、元编程或 `eval` |
| `4104` | `PRECISION_LOSS_RISK` | 64 位整数或高精度浮点在 Scratch IEEE-754 双精度下存在精度损失 |
| `4105` | `DEEP_NESTING_LOWERING` | 控制流或表达式嵌套过深已触发扁平化改写 |
| `4106` | `UNDECLARED_NATIVE_IO` | 源码调用了未声明桥接契约的本地文件/网络 I/O |
| `4107` | `EXCEPTION_LOWERED` | `try/catch` 异常处理已降级为错误标志变量分支 |
| `4108` | `STUB_GENERATED` | 无法等价映射的结构已生成 `STUB` 占位块 |

### `5xxx` 工作区、并发与持久化层

| `retcode` | 符号名 | 触发条件 | 可重试 |
| :--- | :--- | :--- | :--- |
| `5001` | `WORKSPACE_LOCKED` | 工作区写锁被其他事务占用 | 是（短退避） |
| `5002` | `VERSION_CONFLICT` | `base_sha256` 与当前文件不一致 | 否（需重读合并） |
| `5003` | `FS_IO_ERROR` | 磁盘读写或权限异常 | 视情况 |
| `5004` | `CHECKPOINT_FAILED` | 快照创建失败 | 是 |
| `5005` | `ATOMIC_ROLLBACK_FAILED` | 磁盘与 VM 原子回滚失败，工作区进入保护态 | 否（需人工介入） |

### `6xxx` 运行时与内部异常层

| `retcode` | 符号名 | 触发条件 | 可重试 |
| :--- | :--- | :--- | :--- |
| `6001` | `VM_NOT_READY` | Scratch VM 尚未初始化完成 | 是 |
| `6002` | `VM_EXECUTION_ERROR` | VM 执行期内部错误 | 否 |
| `6003` | `COMPLETION_CANCELLED` | 幽灵补全请求被客户端取消或抢占 | 否 |
| `6004` | `INTERNAL_ERROR` | 未分类的服务端内部异常 | 有限重试 |

## 3. 错误响应示例

```json
{
  "status": "failed",
  "retcode": 5002,
  "data": {
    "sprite": "Hero",
    "expected_sha256": "365c8fd8d60d3cdd85a5db7ccef7cb702dd051c6ef065a488cc4a272ac670525",
    "actual_sha256": "219444975e84044e5106a60a89fa9ef37ac1102817f3e418e9a668f472a18392"
  },
  "message": "base_sha256 does not match current sprites/Hero/code.scratchdsl",
  "echo": "apply-009"
}
```
