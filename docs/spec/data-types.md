# 数据模型与 ScratchDSL 规范 (Data Types & ScratchDSL)

规范版本：`1.0.0`。本文档定义工作区 Git 友好目录布局、内容寻址资源规则、`code.scratchdsl` 规范化 EBNF 语法及核心 JSON 数据结构。

## 1. 工作区目录布局

所有二进制资源统一存储于**工作区根目录** `assets/`，按内容 MD5 去重；角色脚本与元数据按角色拆分至 `sprites/<Name>/`：

```text
<workspace_root>/
├── project.json
├── assets/
│   └── d039e1d36e91553977673e07b152260a.svg
├── sprites/
│   ├── Stage/
│   │   ├── sprite.json
│   │   └── code.scratchdsl
│   └── Hero/
│       ├── sprite.json
│       └── code.scratchdsl
└── .oneblock/
    ├── checkpoints/
    │   └── cp_0001.json
    └── lock
```

- 资源路径**必须**为根目录 `assets/<md5>.<ext>`（32 位小写十六进制 MD5 + 小写扩展名），禁止在角色目录下复制冗余二进制。
- `sprites/<Name>/code.scratchdsl` **必须**使用 UTF-8 编码与 LF（`\n`）换行。
- 角色名 `<Name>` 禁止包含 `/`、`\`、`..` 或控制字符。

## 2. `code.scratchdsl` 规范化 EBNF 语法

`code.scratchdsl` 为花括号定界、分号结尾的 Scratch 中间表示（IR），与参考实现 [AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/) 的 `Scratch-IR` 语法完全对齐，支持无损双向往返。

```ebnf
program        = { script_unit } ;
script_unit    = [ pos_attr ] ( event_block | custom_def ) ;

pos_attr       = "@pos" "(" int "," int ")" ;

event_block    = "@event." ident "(" [ arg_list ] ")" block ;
custom_def     = "@custom.define" ident "(" [ param_list ] ")" [ "warp" ] block ;

block          = "{" { statement } "}" ;
statement      = var_stmt
               | call_stmt
               | control_stmt
               | raw_stmt ;

var_stmt       = "var" ident "=" expr ";" ;
call_stmt      = qualified_op "(" [ arg_list ] ")" ";" ;
control_stmt   = ( "control.if" "(" expr ")" block [ "else" block ] )
               | ( "control.repeat" "(" expr ")" block )
               | ( "control.forever" block ) ;
raw_stmt       = "@raw" "(" string "," json_object ")" ";" ;

qualified_op   = ident "." ident ;
arg_list       = arg { "," arg } ;
arg            = [ ident "=" ] value ;
value          = "~" expr | "#" ref_kind ":" string | expr ;
ref_kind       = "VARIABLE" | "LIST" | "BROADCAST" | "COSTUME" | "SOUND" | "SPRITE" ;
param_list     = ident { "," ident } ;
expr           = number | string | bool | ident | qualified_op "(" [ arg_list ] ")" ;
```

### 2.1 规范化示例

```scratchdsl
@pos(0, 0)
@event.when_green_flag() {
  var score = 0;
  data.set_variable(variable=#VARIABLE:"score", value=~0);
  motion.move_steps(steps=~10);
  @raw("looks_thinkforsecs", {"MESSAGE": "ready", "SECS": 1});
}

@pos(120, -40)
@custom.define jump(height) warp {
  motion.change_y(dy=~height);
}
```

- `@pos(x, y)` 仅记录画布坐标，缺失时默认 `(0, 0)`，格式非法返回 `4005 IR_METADATA_INVALID`。
- `~` 前缀标注标量/表达式输入值；`#KIND:"name"` 标注具名引用，避免与普通字符串混淆。
- `warp` 对应 Scratch 自制积木的「不刷新屏幕运行」。
- `@raw("<opcode>", {<json>});` 用于无损透传未知或第三方扩展积木；严格校验模式下未声明扩展返回 `4003 EXTENSION_NOT_DECLARED`，未知核心 opcode 返回 `4002 UNKNOWN_OPCODE`。
- 示例哈希向量（非空内容 SHA-256，禁止使用空串哈希 `e3b0c44...`）：
  - `219444975e84044e5106a60a89fa9ef37ac1102817f3e418e9a668f472a18392`
  - `365c8fd8d60d3cdd85a5db7ccef7cb702dd051c6ef065a488cc4a272ac670525`

## 3. 核心 JSON 数据结构

### 3.1 `AssetMeta`

```json
{
  "md5": "d039e1d36e91553977673e07b152260a",
  "ext": "svg",
  "path": "assets/d039e1d36e91553977673e07b152260a.svg",
  "size_bytes": 68,
  "sha256": "6a9f951e75fccbf949ce0bcd85d2ec08b954a8df1c671ae10dbc9bb2eb2d3405",
  "mime_type": "image/svg+xml"
}
```

### 3.2 `DiffResult`（`diff.preview` 返回）

```json
{
  "base_checkpoint": "cp_0001",
  "added": [
    {
      "block_id": "blk_a1",
      "opcode": "data.set_variable",
      "args": { "variable": "score", "value": 1 },
      "pos": { "x": 0, "y": 48 }
    }
  ],
  "deleted": [],
  "modified": [
    {
      "block_id": "blk_m1",
      "opcode": "motion.move_steps",
      "before": { "steps": 10 },
      "after": { "steps": 20 },
      "pos": { "x": 0, "y": 0 }
    }
  ]
}
```

`pos` 为可选字段，仅在画布坐标可用时返回。

### 3.3 `CheckpointMeta`

| 字段 | 类型 | 约束 |
| :--- | :--- | :--- |
| `checkpoint_id` | `string` | 工作区内唯一，如 `cp_0001` |
| `created_at` | `string` | ISO-8601 UTC |
| `label` | `string` | 可选描述标签 |
| `tree_sha256` | `string` | 工作区清单 SHA-256 |

### 3.4 `ImplementationInfo` 与 `capabilities`

```json
{
  "name": "agentwarp",
  "version": "1.0.0",
  "mode": "desktop"
}
```

标准点分能力标识集合：
- `project.git_layout`
- `script.scratch_ir`
- `diff.visual_blocks`
- `checkpoint.rollback`
- `completion.ghost_blocks`
