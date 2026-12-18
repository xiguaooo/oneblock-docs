# Python 与 Scratch 互转

Python 与 Scratch 互转是 OneBlock 开放协议中最核心的双向转换能力，能帮助你使用简洁可读的 Pythonic 语法编写、审阅和版本化管理 Scratch 积木脚本。

## 为什么 Python 是 Scratch-IR 最自然的双向表达

Python 的缩进结构、动态类型和装饰器语法与 Scratch 积木的语义高度契合，能帮助你以接近自然语言的方式准确表达事件、嵌套控制流和元数据。

Scratch 积木本质上是一组按顺序拼接的命令块、包裹子块的 C 型控制块以及挂在顶部的帽子块（Hat Block）。在传统的大括号语言中，额外的花括号、分号和显式类型声明会引入大量与积木无关的噪声，而在 Python 中，代码块层级直接由缩进决定，这与 Scratch 积木的垂直堆叠和嵌套槽位一一对应。

这种天然契合体现在四个方面：

- 无需显式声明类型：Python 变量与 Scratch 变量一样，都在运行时动态持有数字、字符串或布尔值，省去了类型注解擦除带来的失真。
- 装饰器适合承载元数据：帽子块触发条件（如 `@when_green_flag`）、画布坐标（`@pos`）以及积木注释（`@note`）可以清晰地附着在函数或语句上方，不会打断主逻辑阅读。
- 函数定义对应自定义积木：Python 的 `def` 函数签名可以直接映射为 Scratch 的自定义积木原型（`procedures_definition` 与 `procedures_prototype`）。
- 对代码审阅与 AI 生成友好：受限的 Pythonic DSL（`code.scratchdsl`）具有极高的信息密度和较低的语法出错率，同时易于与 Git Diff 工具结合。

关于双向无损与有损转换的整体边界，请参阅 [语言互转总览与核心原理](/interop/overview)。

## 完整语法映射对照表

语法映射表列出了 Scratch 常用积木类别与受限 Python 语法之间的标准对应关系，能帮助你快速查阅各类积木的等价写法。

### 事件帽子块与广播

| Scratch 积木语义 | Pythonic Scratch-IR 写法 | 对应操作码（opcode） |
| :--- | :--- | :--- |
| 当绿旗被点击 | `@when_green_flag()` | `event_whenflagclicked` |
| 当按下某键 | `@when_key_pressed("space")` | `event_whenkeypressed` |
| 当角色被点击 | `@when_this_sprite_clicked()` | `event_whenthisspriteclicked` |
| 当收到广播 | `@when_broadcast_received("start")` | `event_whenbroadcastreceived` |
| 广播消息 | `broadcast("game_over")` | `event_broadcast` |
| 广播消息并等待 | `broadcast_and_wait("next_level")` | `event_broadcastandwait` |

### 运动、外观、声音与侦测

| Scratch 积木类别 | Pythonic Scratch-IR 写法 | 对应操作码（opcode） |
| :--- | :--- | :--- |
| 移动步数 | `move(10)` | `motion_movesteps` |
| 右转 / 左转 | `turn_right(15)` / `turn_left(15)` | `motion_turnright` / `motion_turnleft` |
| 移动到坐标 | `go_to_xy(0, 0)` | `motion_gotoxy` |
| 碰到边缘就反弹 | `if_on_edge_bounce()` | `motion_ifonedgebounce` |
| 说出内容若干秒 | `say_for_secs("你好", 2)` | `looks_sayforsecs` |
| 切换造型 | `switch_costume("costume1")` | `looks_switchcostumeto` |
| 播放声音直至播完 | `play_sound_until_done("pop")` | `sound_playuntildone` |
| 碰到某对象 | `touching("edge")` / `touching("Goal")` | `sensing_touchingobject` |
| 按下某键 | `key_pressed("right arrow")` | `sensing_keypressed` |

### 控制流与循环

| Scratch 积木语义 | Pythonic Scratch-IR 写法 | 对应操作码（opcode） |
| :--- | :--- | :--- |
| 重复执行 | `while True:` | `control_forever` |
| 重复执行 N 次 | `for _ in range(10):` | `control_repeat` |
| 重复执行直到条件成立 | `while not (cond):` | `control_repeat_until` |
| 如果……那么 | `if cond:` | `control_if` |
| 如果……那么……否则 | `if cond: ... else: ...` | `control_if_else` |
| 等待若干秒 | `wait(0.5)` | `control_wait` |
| 停止全部脚本 | `stop("all")` | `control_stop` |

### 变量、列表、自定义积木与元数据

| Scratch 概念 | Pythonic Scratch-IR 写法 | 说明 |
| :--- | :--- | :--- |
| 设定变量 | `score = 0` 或 `set_var("score", 0)` | 角色变量与全局变量由头部声明区分 |
| 增加变量 | `score += 1` 或 `change_var("score", 1)` | 对应 `data_changevariableby` |
| 向列表添加项 | `items.append("apple")` | 对应 `data_addtolist` |
| 获取列表第 N 项（1 基） | `items[1]` | Scratch 列表下标从 1 开始 |
| 自定义积木 | `@custom_block(warp=True)` + `def reset(x, y):` | `warp=True` 表示“运行时不刷新屏幕” |
| 积木画布坐标 | `@pos(120, 80)` | 写入顶部积木的 `x`、`y` 字段 |
| 积木注释 | `@note("初始化位置与得分")` | 写入角色 `comments` 字典并绑定块 ID |

## 完整成对对照示例

下面通过同一段“角色移动、碰边反弹并计分”的逻辑，分别展示 Python 源码、Scratch-IR（`code.scratchdsl`）以及等价的 `project.json` 核心片段，能帮助你直观理解三层结构如何一一对应。

### 示例一：受限 Python 源码

```python
score = 0  # 全局变量：当前得分

@pos(80, 60)
@note("主循环：移动角色，碰到边缘反弹并加分")
@when_green_flag()
def on_start():
    global score
    score = 0
    go_to_xy(0, 0)
    while True:
        move(10)
        if touching("edge"):
            score += 1
            if_on_edge_bounce()
```

### 示例二：Scratch-IR（`code.scratchdsl`）

Scratch-IR 在受限 Python 的基础上显式规范了作用域声明、变量操作与元数据绑定，确保实现端可以直接进行白名单校验与往返生成：

```python
@var(scope="global", name="score", default=0)

@pos(80, 60)
@note("主循环：移动角色，碰到边缘反弹并加分")
@when_green_flag()
def on_start():
    set_var("score", 0)
    go_to_xy(0, 0)
    while True:
        move(10)
        if touching("edge"):
            change_var("score", 1)
            if_on_edge_bounce()
```

### 示例三：等价 `project.json` 核心结构片段

以下 JSON 片段展示上述 Scratch-IR 编译后在目标角色 `blocks` 与 `comments` 中的核心映射结果（省略无关造型与舞台资源字段）：

```json
{
  "blocks": {
    "b_hat": {
      "opcode": "event_whenflagclicked",
      "next": "b_set",
      "parent": null,
      "inputs": {},
      "fields": {},
      "topLevel": true,
      "x": 80,
      "y": 60,
      "comment": "c_main"
    },
    "b_set": {
      "opcode": "data_setvariableto",
      "next": "b_goto",
      "parent": "b_hat",
      "inputs": {
        "VALUE": [1, [10, "0"]]
      },
      "fields": {
        "VARIABLE": ["score", "v_score"]
      },
      "topLevel": false
    },
    "b_goto": {
      "opcode": "motion_gotoxy",
      "next": "b_forever",
      "parent": "b_set",
      "inputs": {
        "X": [1, [4, "0"]],
        "Y": [1, [4, "0"]]
      },
      "fields": {},
      "topLevel": false
    },
    "b_forever": {
      "opcode": "control_forever",
      "next": null,
      "parent": "b_goto",
      "inputs": {
        "SUBSTACK": [2, "b_move"]
      },
      "fields": {},
      "topLevel": false
    },
    "b_move": {
      "opcode": "motion_movesteps",
      "next": "b_if",
      "parent": "b_forever",
      "inputs": {
        "STEPS": [1, [4, "10"]]
      },
      "fields": {},
      "topLevel": false
    },
    "b_if": {
      "opcode": "control_if",
      "next": null,
      "parent": "b_move",
      "inputs": {
        "CONDITION": [2, "b_touch"],
        "SUBSTACK": [2, "b_chg"]
      },
      "fields": {},
      "topLevel": false
    },
    "b_touch": {
      "opcode": "sensing_touchingobject",
      "next": null,
      "parent": "b_if",
      "inputs": {
        "TOUCHINGOBJECTMENU": [1, "b_touch_menu"]
      },
      "fields": {},
      "topLevel": false
    },
    "b_touch_menu": {
      "opcode": "sensing_touchingobjectmenu",
      "next": null,
      "parent": "b_touch",
      "inputs": {},
      "fields": {
        "TOUCHINGOBJECTMENU": ["_edge_", null]
      },
      "shadow": true,
      "topLevel": false
    },
    "b_chg": {
      "opcode": "data_changevariableby",
      "next": "b_bounce",
      "parent": "b_if",
      "inputs": {
        "VALUE": [1, [4, "1"]]
      },
      "fields": {
        "VARIABLE": ["score", "v_score"]
      },
      "topLevel": false
    },
    "b_bounce": {
      "opcode": "motion_ifonedgebounce",
      "next": null,
      "parent": "b_chg",
      "inputs": {},
      "fields": {},
      "topLevel": false
    }
  },
  "comments": {
    "c_main": {
      "blockId": "b_hat",
      "x": 320,
      "y": 60,
      "width": 220,
      "height": 80,
      "minimized": false,
      "text": "主循环：移动角色，碰到边缘反弹并加分"
    }
  }
}
```

需要注意 `sensing_touchingobject` 中边缘参数的规范化细节：在源码与 Scratch-IR 中可以书写 `"edge"`，编译器在生成 `project.json` 时会将其转换为 Scratch 内部菜单值 `"_edge_"`；反向导出时再还原为 `"edge"`。

## 双向往返不丢失坐标与注释的机制

元数据保留机制通过在文本层与 JSON 层之间建立稳定的双向锚点，能帮助你避免每次回写代码后积木堆叠成一团或注释被清空。

1. 画布坐标（`@pos`）：在 `project.json` 中，只有 `topLevel: true` 的积木具有有效的 `x`、`y` 坐标。正向编译时，`@pos(x, y)` 写入对应帽子块的 `x`、`y`；如果脚本未声明 `@pos`，编译器按垂直步长自动排布以免重叠。反向导出时，读取 `x`、`y` 并输出回 `@pos(x, y)`。
2. 积木注释（`@note`）：注释在 `project.json` 中独立存放在 `comments` 字典里，并通过 `blockId` 与目标积木关联。正向编译时，转换器创建或复用对应注释记录并保持 `minimized` 状态；反向导出时，根据 `blockId` 将注释文本放回对应语句上方的 `@note("...")`。
3. 列表下标约定：Scratch 的列表索引从 1 开始，而常规 Python 列表从 0 开始。在 `code.scratchdsl` 严格模式下，所有索引统一使用 1 基语义，并在诊断信息中提示开发者避免混用 0 基切片。

## 不支持特性的降级与提示

能力边界检查会在转换阶段识别 Scratch 虚拟机无法直接执行的 Python 特性，能帮助你提前修正逻辑或显式确认降级方式。

| Python 特性 | 处理策略 | 诊断提示与推荐替代写法 |
| :--- | :--- | :--- |
| 字典（`dict`） | 严格模式报错；宽松模式可降级 | 拆分为两个平行列表（`keys` 与 `values`），通过 `item_num_of` 按下标查找。 |
| 类与面向对象（`class`） | 拒绝直接转换 | 将对象属性改为角色变量，方法改为自定义积木；多实例场景使用克隆体（`create_clone`）。 |
| 异常处理（`try/except`） | 拒绝直接转换 | Scratch 没有异常捕获机制，建议改为前置条件判断（`if` / `else`）防止除零或越界。 |
| 异步语法（`async/await`） | 严格模式报错 | 使用 `broadcast_and_wait("event")` 与 `@when_broadcast_received("event")` 替代协程等待。 |
| 第三方库 `import` | 拒绝直接转换 | 仅允许内置标准语义函数；涉及网络或硬件能力应通过 TurboWarp 扩展并经用户授权后接入。 |

在严格校验模式下调用 `script.validate_ir` 时，上述不支持的特性会返回结构化诊断对象（包含行号、列号、规则代码和建议），详情请参阅 [错误码参考](/spec/errors) 与 [语言边界与降维策略](/interop/boundaries-and-lowering)。

### 进一步阅读

- [Python 示例](/dev/examples-python)：查看使用 Python 通过 OneBlock 协议读取、校验并回写 Scratch-IR 的完整客户端代码。
- [JavaScript 与 TypeScript 互转](/interop/javascript)：了解 JS/TS 在同一协议下的映射与类型擦除规则。
