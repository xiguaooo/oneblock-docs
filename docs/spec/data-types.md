# 数据结构与 Scratch-IR 编码

数据结构与 Scratch-IR 编码规范定义了 OneBlock 协议在网络传输与本地磁盘存储中使用的标准 JSON 信封、工程目录布局、文本化积木语法以及差异描述格式。通过统一的数据契约，实现端、AI Agent 与版本控制工具可以无损交换 Scratch 工程结构与积木逻辑。

建议结合 [控制指令参考](/spec/actions) 与 [事件推送参考](/spec/events) 阅读本页，以了解这些数据结构在具体消息中的组合方式。

## 统一 Action 请求信封

统一 Action 请求信封规定了客户端向实现端发送控制指令时的标准 JSON 结构，帮助实现端以一致的路由逻辑解析不同传输模式下的请求。

无论使用 HTTP POST 还是 WebSocket，请求信封都包含以下四个字段：

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `action` | string | 是 | 控制指令名称，采用 `<module>.<verb>` 或顶层保留名格式（如 `get_meta`、`script.apply_ir`）。 |
| `params` | object | 是 | 指令参数对象；无参数指令必须传入空对象 `{}`，不得省略或设为 `null`。 |
| `echo` | string / integer | WebSocket 必填 | 调用方提供的回声标识符，实现端会在响应信封中原样返回，用于匹配异步并发请求。 |
| `idempotency_key` | string | 写操作推荐 | 幂等键（推荐 UUID v4），防止重试机制导致重复创建角色或重复应用补丁。 |

标准请求信封示例：

```json
{
  "action": "script.apply_ir",
  "params": {
    "sprite": "Hero",
    "ir": "@pos(120, 80)\non_flag():\n    x = 0\n    y = 0\n",
    "create_checkpoint": true
  },
  "echo": "req-apply-0042",
  "idempotency_key": "550e8400-e29b-41d4-a716-446655440000"
}
```

## 统一响应信封

统一响应信封规定了实现端回复每一条控制指令时的标准结构，帮助你通过统一的错误处理路径判断指令是否成功执行。

响应信封包含以下五个字段：

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `status` | string | 是 | 执行状态摘要：`ok`（同步成功）、`async`（异步已受理）或 `failed`（执行失败）。 |
| `retcode` | integer | 是 | 细分结果码：`0` 表示成功，`1` 表示异步已受理，其余为分段错误码（详见 [返回码与错误处理](/spec/errors)）。 |
| `data` | object / array / null | 是 | 成功时携带业务数据；异步受理时携带任务 ID；失败时可为 `null` 或附带辅助诊断字段。 |
| `message` | string | 是 | 面向开发者或日志的可读说明文本；成功时为空字符串 `""` 或简要描述。 |
| `echo` | string / integer | 对应请求有值时必填 | 从原请求信封原样透传的回声标识符。 |

同步成功响应示例：

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "sprite": "Hero",
    "blocks_count": 14,
    "checkpoint_id": "ckpt-20261218-009"
  },
  "message": "",
  "echo": "req-apply-0042"
}
```

## 通用时间与路径约定

通用时间与路径约定消除了跨操作系统与跨时区协作时的格式歧义，确保所有实现端生成的数据在排序、比较与 Git 提交时保持一致。

### 时间格式

协议中所有人类可读的时间戳字段（如 `time`、`created_at`、`updated_at`）统一采用 ISO 8601 UTC 字符串并保留毫秒精度，例如 `"2026-12-18T10:15:30.125Z"`。用于衡量耗时的间隔字段（如 `duration_ms`、`uptime_ms`、`heartbeat_interval_ms`）统一采用非负整数毫秒。

### 路径格式

所有协议消息与元数据中的文件路径一律使用相对于工程根目录的正斜杠（`/`）相对路径，例如 `"sprites/Hero/costumes/idle.svg"`。禁止在协议数据中输出宿主机的绝对路径或 Windows 反斜杠（`\`），路径穿越防护规则见 [身份验证与安全边界](/spec/authentication)。

## 工程元数据对象

工程元数据对象（`project.meta.json`）保存了整个 Scratch 工程的全局标识、画布配置、扩展声明以及角色索引，帮助你快速了解工程结构而无需一次性加载全部积木与造型资源。

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `schema_version` | string | 是 | 工程目录布局版本，当前规范为 `"1.0"`。 |
| `name` | string | 是 | 工程显示名称。 |
| `stage_size` | object | 是 | 舞台尺寸，含 `width`（默认 `480`）与 `height`（默认 `360`）。 |
| `fps` | integer | 否 | 目标运行帧率，默认 `30`（支持高帧率模式如 `60`）。 |
| `turbo_mode` | boolean | 否 | 是否默认启用加速模式。 |
| `extensions` | array[string] | 是 | 工程依赖的积木扩展 ID 列表（如 `pen`、`music`）。 |
| `sprites` | array[string] | 是 | 角色目录名有序列表，索引顺序对应图层叠加顺序。 |
| `created_at` | string | 是 | 创建时间（ISO 8601 UTC）。 |
| `updated_at` | string | 是 | 最近修改时间（ISO 8601 UTC）。 |

`project.meta.json` 示例：

```json
{
  "schema_version": "1.0",
  "name": "SpaceShooter",
  "stage_size": {
    "width": 480,
    "height": 360
  },
  "fps": 60,
  "turbo_mode": false,
  "extensions": ["pen"],
  "sprites": ["Stage", "Hero", "Asteroid", "ScoreHUD"],
  "created_at": "2026-12-01T08:00:00.000Z",
  "updated_at": "2026-12-18T10:15:30.125Z"
}
```

## Git 解构目录结构

Git 解构目录结构将原本封闭的 `.sb3` 二进制压缩包拆解为可阅读、可对比、可合并的纯文本目录，帮助你借助 Git 进行精细化的分支管理、代码审查与增量回滚。

```text
SpaceShooter/
  project.meta.json
  sprites/
    Stage/
      sprite.json
      code.scratchdsl
      costumes/
        space-bg.svg
      sounds/
        bgm.wav
    Hero/
      sprite.json
      code.scratchdsl
      costumes/
        ship-idle.svg
        ship-thrust.svg
      sounds/
        laser.wav
    Asteroid/
      sprite.json
      code.scratchdsl
      costumes/
        rock.svg
```

各核心文件职责如下：

- `project.meta.json`：全局工程设置、扩展清单与角色图层排序。
- `sprites/<Name>/sprite.json`：保存单个角色的非逻辑属性（坐标 `x`/`y`、方向 `direction`、缩放 `size`、显示状态 `visible`、私有变量初始值、造型与声音资源清单）。
- `sprites/<Name>/code.scratchdsl`：保存该角色全部脚本的 Scratch-IR Pythonic 文本表示，是 AI Agent 读写与 Git 行级 Diff 的主要对象。
- `costumes/` 与 `sounds/`：直接存放原始 SVG/PNG 造型文件与 WAV/MP3 音频文件，避免 Base64 膨胀。

## Scratch-IR Pythonic 文本语法

Scratch-IR 是一种专为 Scratch 积木树设计的无损、类 Python 缩进文本语法（文件扩展名 `.scratchdsl`），帮助你用紧凑清晰的文本表达积木逻辑，同时在双向编译时完整保留编辑器坐标与注释信息。

### 语法要素

- 装饰器 `@pos(x, y)`：记录顶层帽子块（Hat Block）在工作区画布中的绝对坐标，确保转回可视化积木时不发生重叠错乱。
- 装饰器 `@note("文本")`：记录附着在顶层脚本或指定积木上的便签注释内容。
- 事件帽子块：以装饰器或事件函数头表示（如 `on_flag():`、`on_key_pressed("space"):`、`on_message("game_over"):`），冒号后通过 4 空格缩进表达顺序堆叠。
- 控制流：使用 `if ...:`、`elif ...:`、`else:`、`repeat(n):`、`forever:`、`repeat_until(...):` 映射 C 型容器积木。
- 变量与表达式：使用 `var_set("score", 0)`、`var_change("score", 1)` 或约定的简写赋值，并支持原生算数与比较表达式。

### 完整语法示例

```python
@pos(80, 60)
@note("初始化玩家飞船并监听移动输入")
def on_flag():
    looks.switch_costume("ship-idle")
    motion.goto_xy(0, -120)
    data.set_var("score", 0)
    data.set_var("alive", True)
    control.forever():
        if sensing.key_pressed("left arrow"):
            motion.change_x(-6)
        if sensing.key_pressed("right arrow"):
            motion.change_x(6)
        if sensing.key_pressed("space"):
            event.broadcast("fire_laser")
            control.wait(0.18)

@pos(460, 60)
def on_broadcast("hit_asteroid"):
    data.change_var("score", 10)
    sound.play("laser")
    if data.get_var("score") >= 100:
        looks.say_for_secs("任务完成！", 2)
        control.stop("all")
```

该语法支持从 `.sb3` 内的 `project.json` 双向无损编译：编译器通过确定性的块 ID 映射与 `@pos`、`@note` 元数据保留视觉排版，避免重复导入导出导致画布乱序。

## opcode 白名单校验规则

opcode 白名单校验规则在将 Scratch-IR 编译为虚拟机可执行积木树之前，逐一核验所有出现的指令操作码（opcode），帮助你防止 AI 模型产生虚构积木（幻觉）或注入未经授权的扩展指令。

实现端在执行 `script.validate_ir` 或 `script.apply_ir` 时，必须按以下步骤执行校验：

1. **核心内置积木校验**：所有 `motion_*`、`looks_*`、`sound_*`、`event_*`、`control_*`、`sensing_*`、`operator_*`、`data_*` 及合法自定义过程（`procedures_*`）操作码，必须存在于当前目标虚拟机版本导出的标准 opcode 清单中。
2. **已声明扩展校验**：若脚本引用了扩展积木（如 `pen_clear`），该扩展 ID 必须已列在 `project.meta.json` 的 `extensions` 数组中；否则返回错误码 `4003`。
3. **参数槽位与类型校验**：核验输入槽位数量、必填下拉菜单枚举值（如按键名、停止范围 `"all"`/`"this script"`）及变量作用域引用是否合法；参数不匹配时返回错误码 `4004`。
4. **严格拒绝未知 opcode**：任何不在标准白名单及已授权扩展列表中的 opcode，必须立即中止编译并返回错误码 `4002`，同时在 `data.diagnostics` 中给出行号、列号与最接近的合法 opcode 建议。

## Visual Block Diff 差异对象格式

Visual Block Diff 差异对象用结构化的 JSON 描述两次快照或编辑前后积木树的精确变化，帮助 IDE 在画布上以直观颜色（新增绿色、删除红色、修改黄色）高亮渲染变更，也方便 AI Agent 自我核对修改范围。

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `sprite` | string | 是 | 发生变更的角色名称。 |
| `base_checkpoint` | string / null | 是 | 对比基准快照 ID；与未提交状态对比时可为 `null`。 |
| `summary` | object | 是 | 变更统计计数，含 `added`、`deleted`、`modified` 三个整数。 |
| `added` | array[object] | 是 | 新增积木条目列表（UI 默认以绿色高亮）。 |
| `deleted` | array[object] | 是 | 删除积木条目列表（UI 默认以红色高亮）。 |
| `modified` | array[object] | 是 | 修改积木条目列表（UI 默认以黄色高亮），含 `before` 与 `after` 快照。 |

Visual Block Diff JSON 示例：

```json
{
  "sprite": "Hero",
  "base_checkpoint": "ckpt-20261218-008",
  "summary": {
    "added": 1,
    "deleted": 1,
    "modified": 1
  },
  "added": [
    {
      "block_id": "blk-901",
      "opcode": "control_wait",
      "line": 15,
      "pos": { "x": 80, "y": 420 },
      "ir_snippet": "control.wait(0.18)"
    }
  ],
  "deleted": [
    {
      "block_id": "blk-312",
      "opcode": "motion_turnright",
      "line": 9,
      "pos": { "x": 80, "y": 240 },
      "ir_snippet": "motion.turn_right(15)"
    }
  ],
  "modified": [
    {
      "block_id": "blk-204",
      "opcode": "motion_changexby",
      "line": 11,
      "pos": { "x": 80, "y": 300 },
      "before": "motion.change_x(4)",
      "after": "motion.change_x(6)"
    }
  ]
}
```

当 `diff.preview` 返回该结构时，客户端可以直接将其提交给画布叠加层进行可视化审阅，待用户确认后再调用 `script.apply_ir` 正式写入工程。接下来你可以前往 [控制指令参考](/spec/actions) 查看所有指令的详细参数。
