# 核心概念

OneBlock 围绕四个基础设计展开：Git 友好目录布局、无损文本 IR（`code.scratchdsl`）、基于哈希与检查点的并发安全模型，以及五独立权限域。

## 规范化项目目录布局

```text
<project-root>/
├── project.json                  # 项目级元数据、舞台变量、扩展列表与角色索引
├── assets/
│   └── <md5>.<ext>               # 根目录内容寻址资产（造型、背景、音频）
├── sprites/
│   └── <Name>/
│       ├── sprite.json           # 角色属性（位置、方向、造型/音频引用）
│       └── code.scratchdsl       # 角色脚本 IR
└── .oneblock/
    └── checkpoints/              # 本地检查点快照目录
```

- `assets/<md5>.<ext>` 按内容 MD5 去重，多个角色引用同一素材时仅存储一份文件。
- `sprites/<Name>/code.scratchdsl` 与 `sprite.json` 分离，修改脚本逻辑不会污染造型或坐标元数据，降低多人与多 Agent 合并冲突。
- `.oneblock/checkpoints/` 属于本地运行时快照目录，通常加入 `.gitignore`。

## `code.scratchdsl` 语法规范

`code.scratchdsl` 是与 [AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/) 完全一致的花括号块级 DSL，支持与 Scratch 积木树双向无损往返：

```scratchdsl
@pos(40, 80)
@event.when_green_flag() {
  var score = 0;
  data.set_variable(variable=#VARIABLE:"score", value=~0);
  motion.move_steps(steps=~10);
}

@custom.define jump(h) warp {
  motion.change_y(dy=~h);
}

@raw("ext_opcode", {"inputs": {}, "fields": {}});
```

- `@pos(x, y)`：记录脚本在画布中的坐标，保证往返后布局不漂移。
- `~` 前缀：标注标量或表达式输入值；`#VARIABLE:"score"` 等 `#KIND:"name"` 形式标注具名引用，避免与普通字符串混淆。
- `warp`：对应 Scratch 自制积木的「不刷新屏幕运行」。
- `@raw("ext_opcode", {...});`：面向未知扩展积木或非标 opcode 的无损透传指令。

完整 EBNF 定义见 [数据类型与 ScratchDSL](/spec/data-types)，积木映射表见 [Scratch 积木参考](/interop/scratch-blocks-reference)。

## 乐观并发、写锁与幂等写入

- **工作区写锁（`5001`）**：同一时刻仅允许一个写事务修改工作区，并发写请求立即失败返回 `5001 WORKSPACE_LOCKED`。
- **乐观锁（`5002`）**：`script.apply_ir` 必须携带读取时得到的 `base_sha256`；磁盘文件变更时拒绝覆写并返回 `5002 VERSION_CONFLICT`。
- **幂等键（`idempotency_key`）**：服务端缓存至少 5 分钟；同键同摘要直接重放原响应，同键异参返回 `1007 IDEMPOTENCY_CONFLICT`。

## 检查点、原子回滚与审批门控

- **检查点与原子回滚**：`script.apply_ir` 支持 `create_checkpoint: true` 写前自动落盘快照；若磁盘写入成功但 VM 重载失败，服务端必须自动回滚磁盘（失败则返回 `5005 ATOMIC_ROLLBACK_FAILED`）。
- **审批门控**：高风险动作可由宿主转为异步审批，立即返回 `status: "async"`（`retcode: 1`）并推送 `approval.requested`（携带原始 `echo`），审批结束后推送 `approval.resolved`。

## 独立权限域

`read`、`write`、`execute`、`diff`、`native` 五个 Scope 相互独立、互不包含。客户端应按最小权限申请令牌，详见 [鉴权与权限](/spec/authentication)。
