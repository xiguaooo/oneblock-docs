# 服务端实现指南 (Implementer Guide)

本文档面向实现 OneBlock Protocol v1.0 宿主服务端的工程师，定义传输层、工程目录、权限模型、并发锁、原子回滚与低延迟补全通道的硬性契约。参考实现见 [AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/)。

## 1. 传输端点与信封约束

默认监听 `127.0.0.1:8765`，禁止默认绑定 `0.0.0.0`。

| 通道 | 地址 | 硬性约束 |
| :--- | :--- | :--- |
| HTTP 动作 | `POST http://127.0.0.1:8765/oneblock/v1/<action>` | 保留点号不做 URL 编码；URL 与 body `action` 不一致返回 `1003` |
| 二进制资源 | `POST /oneblock/v1/assets/upload` · `GET /oneblock/v1/assets/<md5>.<ext>` | 分别校验 `write` / `read` Scope，越界返回 `2005` |
| 正向 WS | `ws://127.0.0.1:8765/oneblock/v1/ws` | 首帧必须为 `meta.connected`（含 `implementation: { name, version, mode }`） |
| 反向 WS | 宿主连向外部 URL | 握手必须携带 `Authorization` 与 `X-OneBlock-Self-ID` |

- `echo` 支持 `string` 或 `integer`，必须原样保留类型回显。
- 异步审批动作返回 `status: "async"`、`retcode: 1`，后续通过 `approval.requested` 与 `approval.resolved` 回传原始 `echo`。

## 2. 规范工程目录布局

```text
<project-root>/
├── project.json
├── assets/
│   └── <md5>.<ext>
├── sprites/
│   └── <Name>/
│       ├── sprite.json
│       └── code.scratchdsl
└── .oneblock/
    └── checkpoints/
```

所有路径参数拼接后**必须**做 `realpath` 校验，越界立即返回 `2005 PATH_TRAVERSAL_DENIED`。未打开项目时，除 `get_status`、`get_version`、`project.open` 与 `event.subscribe` 外均返回 `3003 PROJECT_NOT_OPEN`。

## 3. 五独立 Scope 与安全防线

五个 Scope（`read`、`write`、`execute`、`diff`、`native`）互不继承：

| Scope | 覆盖范围 | 特别约束 |
| :--- | :--- | :--- |
| `read` | 查询元数据/IR/资源/状态、`event.subscribe` | 缺权限返回 `2003` |
| `write` | `project.open`、`project.export_sb3`、`sprite.create/delete`、`script.apply_ir`、`checkpoint.create`、资源上传 | `export_sb3` 写磁盘必须要求 `write` |
| `execute` | `vm.start`、`vm.stop`、`vm.broadcast` | 不包含读或写权限 |
| `diff` | `diff.preview`、`completion.suggest_ghost` | `checkpoint.rollback` 需同时持有 `write` + `diff` |
| `native` | 宿主原生 I/O 与扩展桥接 | 默认关闭，建议开启人工审批 |

- 回环 `127.0.0.1` 同样**必须**校验 `Origin` 白名单（未授权返回 `2006` / WS 关闭码 `4003`）。
- 鉴权类 WS 终态关闭码固定为 `4001`（未授权）、`4002`（过期）、`4003`（权限/Origin 拒绝）。

## 4. 写锁、乐观锁与两阶段原子回滚

1. **工作区独占写锁（`5001`）**：`script.apply_ir`、`checkpoint.create`、`checkpoint.rollback`、`sprite.create/delete` 获取写锁失败时立即返回 `5001 WORKSPACE_LOCKED`，禁止长时间阻塞 HTTP 连接。
2. **乐观锁（`5002`）**：`script.apply_ir` 落盘前重新计算磁盘 `sprites/<Name>/code.scratchdsl` 的 SHA-256，与 `base_sha256` 不一致立即返回 `5002 VERSION_CONFLICT`。
3. **两阶段落盘与原子回滚（`5005`）**：
   - 同目录写临时文件并 `fsync` → 原子 `rename` 替换 → 触发 Scratch VM 热重载。
   - 若 VM 热重载失败，立即用写前快照恢复磁盘文件并回置 VM；仅当恢复步骤也失败时返回 `5005 ATOMIC_ROLLBACK_FAILED` 并将工作区置为只读保护态。

## 5. Ghost Blocks 低延迟隔离通道

- `completion.suggest_ghost` 必须运行在独立工作池，**禁止申请工作区写锁**，避免被 `script.apply_ir` 或 `vm.start` 阻塞。
- 客户端中止请求（如 `AbortController`）时，服务端必须在下一推理边界取消任务并返回 `6003 COMPLETION_CANCELLED`（或释放连接槽位）。
- 单请求超限返回 `1005`，触发限流返回 `1006`。

## 6. 实现端上线前自检表

- [ ] URL `<action>` 点号原样保留，与 body `action` 不一致返回 `1003`
- [ ] `echo` 整数类型不被强转为字符串
- [ ] 5 分钟 `idempotency_key` 缓存已启用，同键异参返回 `1007`
- [ ] WS 第一帧固定为 `meta.connected` 且含 `implementation` 对象与 `heartbeat_interval_ms: 30000`
- [ ] 通过 [一致性测试矩阵](/dev/conformance) 的全部 14 项用例
