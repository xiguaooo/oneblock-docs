# JavaScript 与 TypeScript 互转

JavaScript 与 TypeScript 互转面向 Web 开发者与自动化脚本场景，能帮助你用熟悉的事件驱动语法编写、审阅和转换 Scratch 逻辑。

## 互转定位与适用场景

JS/TS 互转定位于“受限子集双向同步 + 通用脚本有损导入导出”，能帮助你在前端工程、自动化工具和 Scratch 积木程序之间建立清晰桥梁。

与 Python 相比，JavaScript 和 TypeScript 在 Web 生态与编辑器工具链中应用更广，但通用 JS/TS 语法包含大量面向浏览器和 Node.js 运行时的概念（如 DOM 操作、原型链、事件循环微任务、闭包状态共享与异步 Promise 链）。因此，OneBlock 不试图把完整的 ECMAScript 规范塞进 Scratch 虚拟机，而是明确区分两种定位：

- 受限脚本互转：只使用 Scratch 语义对应的事件监听、基础控制流、变量、列表和辅助函数，可直接转换为合规的 Scratch-IR 并经 `script.validate_ir` 校验后写回工程。
- 已有逻辑迁移与只读导出：将 Scratch 积木导出为带 TypeScript 类型标注的参考代码，供文档阅读或算法分析；或将简单的 JS/TS 纯逻辑片段降维为积木脚本草案，再由人工在 Diff 视图中确认。

关于转换等级与管线阶段，请参阅 [语言互转总览与核心原理](/interop/overview)。

## 语法与概念映射表

语法映射表展示了常见 JavaScript 与 TypeScript 写法如何对应到 Scratch-IR 与 Scratch 积木概念，能帮助你在编写受限脚本时避开不支持的语言习惯。

| JS/TS 语法或概念 | Scratch-IR 等价概念 | 映射说明与限制 |
| :--- | :--- | :--- |
| `onGreenFlag(() => { ... })` | `@when_green_flag()` | 作为帽子块入口；函数体须放在角色顶层。 |
| `onKeyPressed("space", () => { ... })` | `@when_key_pressed("space")` | 按键名需符合 Scratch 规范（如 `"left arrow"`）。 |
| `onBroadcast("hit", () => { ... })` | `@when_broadcast_received("hit")` | 接收广播时启动新的协作式脚本线程。 |
| `await broadcastAndWait("next")` | `broadcast_and_wait("next")` | 仅允许在事件顶层调用该受限原语；通用 `Promise` 不支持。 |
| `for (let i = 0; i < n; i++)` | `for _ in range(n):` | 仅当循环体内不修改计数器 `i` 时可无损映射为 `control_repeat`。 |
| `while (cond) { ... }` | `while not (not cond):` | 映射为 `control_repeat_until`，转换器自动对条件取反。 |
| `arr.forEach(item => { ... })` | 索引循环 + 列表取值 | 降维为使用临时索引变量遍历 1 基列表；禁止嵌套闭包捕获。 |
| 箭头函数 `() => {}` | 事件回调或自定义积木体 | 不支持作为一等公民返回值或在变量间传递。 |
| `arr.push(x)` / `arr.length` | 列表添加项 / 列表项目数 | 对应 `data_addtolist` 与 `data_lengthoflist`。 |
| 扁平对象 `state.score` | 变量 `score` | 仅支持编译期已知的简单扁平字段拆分为独立变量。 |

## 完整转换示例

下面通过一个包含“角色巡逻、按键控制、碰撞检测与计分”的小型示例，对比 TypeScript 受限写法与对应的 Scratch-IR（`code.scratchdsl`），能帮助你掌握事件驱动逻辑的落地方式。

### TypeScript 源脚本

```ts
// 声明映射为全局变量与角色变量的状态
let score: number = 0;
let speed: number = 4;

// @pos(60, 40)
onGreenFlag(() => {
  score = 0;
  goToXY(-120, 0);
  pointInDirection(90);

  while (true) {
    move(speed);
    if (touching("edge")) {
      ifOnEdgeBounce();
    }
    if (touching("Star")) {
      score += 1;
      broadcast("collect");
    }
  }
});

// @pos(60, 320)
onKeyPressed("up arrow", () => {
  changeYBy(10);
});

// @pos(280, 320)
onKeyPressed("down arrow", () => {
  changeYBy(-10);
});

// @pos(500, 320)
onBroadcast("collect", () => {
  sayForSecs("得分 +1", 0.5);
});
```

### 等价 Scratch-IR（`code.scratchdsl`）

上述 TypeScript 经过语法解析、静态类型擦除和能力检查后，会生成以下标准 Scratch-IR 文本：

```python
@var(scope="global", name="score", default=0)
@var(scope="sprite", name="speed", default=4)

@pos(60, 40)
@when_green_flag()
def on_start():
    set_var("score", 0)
    go_to_xy(-120, 0)
    point_in_direction(90)
    while True:
        move(get_var("speed"))
        if touching("edge"):
            if_on_edge_bounce()
        if touching("Star"):
            change_var("score", 1)
            broadcast("collect")

@pos(60, 320)
@when_key_pressed("up arrow")
def on_up():
    change_y_by(10)

@pos(280, 320)
@when_key_pressed("down arrow")
def on_down():
    change_y_by(-10)

@pos(500, 320)
@when_broadcast_received("collect")
def on_collect():
    say_for_secs("得分 +1", 0.5)
```

在提交该转换结果时，应先调用 `script.validate_ir` 确认操作码均在允许范围内，再通过 `diff.preview` 检查新增与修改的积木块。关于完整调用代码，请参阅 [Node.js 示例](/dev/examples-node)。

## TypeScript 静态类型擦除与 Scratch 弱类型规则

类型转换规则定义了 TypeScript 的编译期类型标注如何映射到 Scratch 的运行时动态值，能帮助你避免比较结果与预期不符。

Scratch 虚拟机在运行时只有三种基础标量类型：双精度浮点数（number）、字符串（string）和布尔值（boolean），且操作符会在需要时自动进行弱类型转换。TypeScript 的类型标注仅在前端解析阶段用于辅助静态检查，生成 Scratch-IR 时会被全部擦除。

### 常见边界行为

- 数值与字符串拼接：在 JavaScript 中 `"1" + 2` 的结果是字符串 `"12"`，而 Scratch 的加法积木（`operator_add`）始终尝试把两侧转为数值并相加（结果为 `3`）。转换器遇到对字符串变量使用 `+` 时，会提示改用 `join(a, b)`（对应 `operator_join`）。
- 严格相等 `===` 与松散相等：Scratch 的 `operator_equals` 不区分数字 `10` 与字符串 `"10"`，也不区分字母大小写（`"a" == "A"` 为真）。当 TypeScript 代码依赖 `===` 进行区分时，转换器必须发出精度损失警告。
- 数组下标偏移：JavaScript 数组从 `0` 开始，Scratch 列表从 `1` 开始。对 `list[0]` 这类字面量访问，转换器会自动加 1 或在严格模式下要求显式使用 1 基索引。
- `undefined` 与 `null`：Scratch 变量没有独立的 `undefined` 或 `null` 类型，未初始化或清空的值通常表现为空字符串 `""` 或数值 `0`，转换器会拒绝依赖 `typeof x === "undefined"` 的分支逻辑。
- `union` 类型与 `interface`：联合类型（如 `string | number`）可直接擦除，但包含复杂嵌套方法或泛型的 `interface` / `type` 仅作文档标注，无法在 Scratch 中生成运行时对象。

更多跨语言的降维与警告策略，请参阅 [语言边界与降维策略](/interop/boundaries-and-lowering)。

## 与 TurboWarp 自定义 JS 扩展的职责区分

区分互转脚本与自定义 JS 扩展的职责边界，能帮助你决定某项功能应该编译为普通 Scratch 积木，还是封装为外部扩展插件。

许多开发者容易混淆“把 JS 代码转成 Scratch 积木”与“编写 TurboWarp 自定义 JS 扩展（Extension）”。两者在运行位置、安全模型和可移植性上完全不同：

| 对比维度 | JS/TS 与 Scratch 互转 | TurboWarp 自定义 JS 扩展 |
| :--- | :--- | :--- |
| 运行载体 | Scratch 虚拟机原生积木树（`project.json`） | 浏览器或桌面宿主中的 JavaScript 扩展模块 |
| 能否访问 DOM、网络或系统 API | 不能，受限于 Scratch 原生操作码白名单 | 可以（无沙箱扩展需用户明确授权后加载） |
| 跨平台兼容性 | 100% 兼容标准 `.sb3` 与 Scratch 播放器 | 仅在支持对应扩展的 TurboWarp 或兼容宿主中运行 |
| 典型用途 | 角色控制、计分、碰撞逻辑、算法与自动化编辑 | 接入蓝牙硬件、自定义 WebGL 渲染、外部 API 调用 |
| 协议交互方式 | 通过 `script.get_ir`、`script.validate_ir`、`script.apply_ir` 操作 | 作为扩展能力注册，与普通脚本积木解耦 |

如果你只需要编写游戏逻辑或自动化生成标准 Scratch 项目，应优先使用语言互转并保持在原生操作码范围内；只有在确实需要访问宿主环境能力时，才应将其封装为自定义扩展，并在加载前通过明确的授权提示告知用户权限范围。

### 进一步阅读

- [Node.js 示例](/dev/examples-node)：在 Node.js / TypeScript 环境中连接 OneBlock WebSocket 服务并操作 Scratch-IR。
- [核心动作参考](/spec/actions)：查阅 `script.validate_ir`、`diff.preview` 与 `script.apply_ir` 的协议规范。
- [系统语言互转](/interop/systems-languages)：了解 C/C++、Rust 和 Java 的有损降维与导出边界。
