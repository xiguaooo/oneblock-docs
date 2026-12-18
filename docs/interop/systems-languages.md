# C/C++、Rust 与 Java 的转换映射

本章说明 OneBlock 协议在 C/C++、Rust 和 Java 等静态强类型与系统级语言之间执行双向转换的规范，帮助你准确理解类型、控制流与运行模型的对应关系。关于动态语言转换与协议整体架构，请先参阅 [语言互转概览](/interop/overview)、[Python 转换映射](/interop/python) 与 [JavaScript 转换映射](/interop/javascript)。

## 双向转换的整体策略

双向转换策略定义了系统级源码与 Scratch 项目模型之间的编译边界，帮助你决定哪些代码适合自动转换、哪些结构应通过接口桥接。

OneBlock 不尝试在 Scratch 虚拟机中完整复刻 C++、Rust 或 Java 的底层运行时，而是通过中间表示 Scratch-IR 建立受控的语义交集。在两个方向上，转换器遵循不同的约束原则：

- **转入 Scratch（导入方向）**：转换器先将源码解析为抽象语法树（AST），在执行静态类型检查后，仅允许符合单线程协作模型和平面数据结构的子集降级为 Scratch-IR。遇到指针运算、所有权借用或原生 I/O 时，系统按 [降级策略、诊断与转换边界](/interop/boundaries-and-lowering) 中的规则生成诊断信息或桥接桩代码。
- **从 Scratch 导出（生成方向）**：转换器以 Scratch-IR 中的角色、变量、列表与事件 hat 积木为输入，生成可读、可编译且无第三方重度依赖的目标语言源码。每个 Scratch 角色会被映射为一个独立的状态结构体或类，所有变量与列表采用明确的类型标注，以便接入本地调试器或嵌入式/桌面构建链。

| 转换方向 | 核心目标 | 类型处理原则 | 运行时依赖 | 适用场景 |
| --- | --- | --- | --- | --- |
| 转入 Scratch | 保持可视化积木结构清晰且可运行 | 静态类型收敛为 Scratch 动态标量或一维列表 | 无（生成纯 Scratch-IR） | 教学原型验证、算法可视化、逻辑导入 |
| 从 Scratch 导出 | 生成高性能、可维护的目标代码 | 按变量用途推导窄类型或回退为通用值类型 | 仅依赖轻量调度器或标准库 | 桌面打包、性能基准测试、跨平台部署 |

### 导入阶段的静态裁剪

导入阶段的静态裁剪负责在生成 Scratch-IR 前识别超出目标表达能力的语法节点，帮助你尽早定位不兼容代码。转换器会在词法与类型解析完成后执行三项检查：确认所有变量均可映射为标量或一维列表；确认事件入口不包含阻塞式系统调用；确认函数调用图不存在未受控的外部指针逃逸。

### 导出阶段的类型推导

导出阶段的类型推导根据 Scratch-IR 中的赋值与运算上下文自动推断目标语言变量类型，帮助你避免在生成代码中到处充斥低效的动态包装对象。若某变量在整个工程中仅参与整数加减与下标索引，导出器优先将其生成为 `i32` 或 `int`；若参与除法、三角函数或坐标更新，则推导为 `f64` 或 `double`；若同时接受字符串拼接与数值赋值，则生成受控的联合值类型（如 `Value` 或 `Variant`）。

## 类型系统映射对照

类型系统映射定义了 C/C++、Rust 与 Java 的基础类型及容器如何与 Scratch 动态标量、列表一一对应，帮助你预判转换后的数值范围与精度损失。更底层的数据编码规则详见 [数据类型规范](/spec/data-types)。

| Scratch 模型 | C/C++ 推荐类型 | Rust 推荐类型 | Java 推荐类型 | 转换与精度说明 |
| --- | --- | --- | --- | --- |
| 动态数值（整数上下文） | `int32_t` / `uint32_t` | `i32` / `u32` | `int` | Scratch 运行时统一使用 IEEE 754 双精度浮点数存储，精确整数安全范围为 $-2^{53}+1$ 至 $2^{53}-1$；超出 32 位整数范围的 `i32`/`u32` 在导出时需校验溢出。 |
| 动态数值（浮点上下文） | `double` | `f64` | `double` | 与 Scratch 内部表示完全一致，支持小数坐标、角度与三角函数运算。`float`/`f32` 转入时会自动提升为双精度。 |
| 布尔值 | `bool` | `bool` | `boolean` | 仅用于条件判断积木与布尔报告积木。Scratch 允许数字 `0` 或空字符串视为假，导出代码应通过辅助函数显式完成真值转换。 |
| 动态文本 | `std::string` | `String` | `String` | 统一采用 UTF-8 编码。Scratch 字符串下标从 1 开始，转换器在生成索引访问时自动执行减 1 偏移并处理越界返回空串的语义。 |
| 一维列表 | `std::vector<T>` | `Vec<T>` | `List<T>` 或 `int[]` | 导出时若列表元素类型一致则使用具体元素类型；混合类型使用 `std::vector<Value>`、`Vec<Value>` 或 `List<Object>`。列表索引同样需完成 1-based 与 0-based 转换。 |
| 通用动态标量 | `std::variant<double, std::string, bool>` | `Value` 枚举 | `Object` | 用于在 Scratch 中混存数字与文本的变量，保留原始值并在算术或比较时按 Scratch 规则转换。 |

### 数值精度与边界处理

数值精度与边界处理规定了整数溢出、除零与非数字（NaN）值在跨语言映射时的行为，帮助你保持计算结果一致。在 C/C++ 与 Rust 中，有符号整数溢出或除以零可能导致未定义行为或运行时恐慌（panic）；而 Scratch 遵循 JavaScript 浮点语义，除零产生 `Infinity` 或 `NaN`。因此，导出器在生成除法表达式时应保留浮点运算路径，或使用 `checked_div` 等安全封装。

```cpp
// 将 Scratch 1-based 列表下标安全转换为 C++ 0-based 访问
template <typename T>
T scratch_list_at(const std::vector<T>& list, double index_1based) {
    int64_t idx = static_cast<int64_t>(index_1based) - 1;
    if (idx < 0 || static_cast<size_t>(idx) >= list.size()) {
        return T{};
    }
    return list[static_cast<size_t>(idx)];
}
```

### 字符串与集合索引对齐

字符串与集合索引对齐负责统一 Scratch 的从 1 开始索引与系统级语言的从 0 开始索引，帮助你消除常见的“差一错误”。在导入方向，转换器对 `vec[i]`、`list.get(i)` 和 `arr[i]` 自动插入 `i + 1` 偏移；在导出方向，转换器将 Scratch 的“列表第 `n` 项”转换为 `n - 1` 并附带边界检查，确保越界访问不引发进程崩溃。

## 控制流与并发模型映射

控制流与并发模型映射说明了 Scratch 的多脚本协作调度与广播机制如何转换为系统级语言的执行结构，帮助你避免引入竞态条件或界面卡顿。相关协议事件模型见 [事件规范](/spec/events)。

Scratch 虚拟机采用单线程、协作式时间片调度：多个“当绿旗被点击”或“当接收到消息”的脚本按帧（通常 30 FPS）轮流执行，直到遇到循环末尾、`等待` 积木或阻塞动作时主动让出执行权。这与操作系统的抢占式多线程有本质区别：

| Scratch 机制 | C/C++ 映射方式 | Rust 映射方式 | Java 映射方式 |
| --- | --- | --- | --- |
| 绿旗多脚本并行 | 协作调度循环（每帧依次调用 `step()`） | 状态机枚举或 `tokio` 单线程 `LocalSet` | 事件循环（`ScheduledExecutorService` 单线程调度） |
| `广播消息` | 向事件队列压入消息 ID，下一帧派发 | 通过 `mpsc` 通道或事件队列分发枚举 | 发布事件对象至单线程事件总线 |
| `广播并等待` | 挂起调用者状态，待所有订阅者完成后恢复 | `await` 所有子任务对应的 `oneshot` 信号 | 挂起当前协程/状态步骤，待回调计数归零 |
| `重复执行` + 让出 | 状态机 `switch (pc)` 并在循环尾返回 | `async fn` 中 `yield_now().await` 或显式 `match state` | `switch (state)` 分步状态机 |
| `等待 n 秒` | 记录目标时间戳并在 `step()` 中比较 `now` | `tokio::time::sleep` 或记录唤醒时间戳 | 对比 `System.nanoTime()` 目标时间 |

### C/C++ 协作调度循环

C/C++ 协作调度循环使用固定帧率主循环和显式状态变量驱动所有角色脚本，帮助你以零线程锁开销在桌面端或嵌入式设备上复现 Scratch 的确定性执行顺序。

```cpp
struct SpriteRuntime {
    double x = 0.0;
    double y = 0.0;
    int32_t score = 0;
    int32_t step_state = 0;
    virtual void step(double dt) = 0;
    virtual ~SpriteRuntime() = default;
};

void run_scheduler(std::vector<SpriteRuntime*>& sprites, int frames) {
    constexpr double kFrameDt = 1.0 / 30.0;
    for (int f = 0; f < frames; ++f) {
        for (auto* sprite : sprites) {
            sprite->step(kFrameDt);
        }
    }
}
```

### Rust 状态机与 `tokio` 异步任务

Rust 映射支持两种模式：面向无异步运行时环境的显式状态机，以及面向工程化服务的 `tokio` 单线程 `LocalSet` 任务。两者均避免使用 `Arc<Mutex<T>>`，帮助你保持借用检查器友好并杜绝数据竞争。

### Java 事件循环与线程模型

Java 映射默认使用单线程调度器按 33 ms 周期推进所有角色的 `tick()` 方法，帮助你避免多线程共享角色坐标时的同步开销。若宿主应用已使用 Swing 或 JavaFX，可直接将 `tick()` 挂载至 UI 事件分发线程（EDT），仅在明确使用受控扩展桥接时才将耗时任务分派到后台线程池。

## 完整对照案例：角色巡逻、边界反弹与计分

本案例通过“角色巡逻、边界反弹与计分”演示同一逻辑在 Scratch-IR、C++、Rust 与 Java 中的成对实现，帮助你直观比对数据组织、边界判断与事件广播的差异。

案例规则如下：角色从 `(0, 0)` 出发，初始速度 `vx = 10`；每帧水平移动 `vx`；当 `x > 220` 或 `x < -220` 时将 `vx` 取反（边界反弹），将 `score` 加 1，并广播 `bounce` 消息。

### Scratch-IR 表示

Scratch-IR 是 OneBlock 协议中用于连接前端积木与后端语言的统一 JSON 结构，帮助你以语言无关的方式描述脚本、变量与广播。

```json
{
  "schemaVersion": "1.0",
  "sprite": "PatrolBot",
  "variables": {
    "vx": { "type": "number", "value": 10 },
    "score": { "type": "integer", "value": 0 }
  },
  "events": [
    {
      "trigger": "on_frame",
      "body": [
        { "op": "change_x", "args": { "dx": "$vx" } },
        {
          "op": "if",
          "cond": {
            "op": "or",
            "left": { "op": "gt", "a": "$x", "b": 220 },
            "right": { "op": "lt", "a": "$x", "b": -220 }
          },
          "then": [
            { "op": "set_var", "name": "vx", "value": { "op": "mul", "a": "$vx", "b": -1 } },
            { "op": "change_var", "name": "score", "delta": 1 },
            { "op": "broadcast", "event": "bounce" }
          ]
        }
      ]
    }
  ]
}
```

### C++17 实现

C++17 实现将角色状态封装为值语义结构体，并通过函数回调转发广播事件，帮助你获得确定性的内存布局与低延迟执行。

```cpp
#include <functional>
#include <iostream>
#include <string>

struct PatrolBot {
    double x = 0.0;
    double vx = 10.0;
    int32_t score = 0;

    void on_frame(const std::function<void(const std::string&)>& broadcast) {
        x += vx;
        if (x > 220.0 || x < -220.0) {
            vx = -vx;
            score += 1;
            broadcast("bounce");
        }
    }
};

int main() {
    PatrolBot bot;
    auto broadcast = [](const std::string& event) {
        std::cout << "event=" << event << '\n';
    };
    for (int i = 0; i < 60; ++i) {
        bot.on_frame(broadcast);
    }
    std::cout << "x=" << bot.x << " score=" << bot.score << '\n';
    return 0;
}
```

### Rust 实现

Rust 实现通过可变借用 `&mut self` 更新状态，并使用枚举或闭包处理广播事件，帮助你在编译期保证无悬空引用与状态一致性。

```rust
struct PatrolBot {
    x: f64,
    vx: f64,
    score: i32,
}

impl PatrolBot {
    fn new() -> Self {
        Self { x: 0.0, vx: 10.0, score: 0 }
    }

    fn on_frame<F>(&mut self, mut broadcast: F)
    where
        F: FnMut(&str),
    {
        self.x += self.vx;
        if self.x > 220.0 || self.x < -220.0 {
            self.vx = -self.vx;
            self.score += 1;
            broadcast("bounce");
        }
    }
}

fn main() {
    let mut bot = PatrolBot::new();
    for _ in 0..60 {
        bot.on_frame(|event| println!("event={event}"));
    }
    println!("x={} score={}", bot.x, bot.score);
}
```

### Java 17 实现

Java 17 实现使用类封装字段，并通过 `Consumer<String>` 函数式接口触发广播通知，帮助你无缝集成至现有 JVM 工具链或测试框架。

```java
import java.util.function.Consumer;

public class PatrolBot {
    private double x = 0.0;
    private double vx = 10.0;
    private int score = 0;

    public void onFrame(Consumer<String> broadcast) {
        x += vx;
        if (x > 220.0 || x < -220.0) {
            vx = -vx;
            score += 1;
            broadcast.accept("bounce");
        }
    }

    public static void main(String[] args) {
        PatrolBot bot = new PatrolBot();
        for (int i = 0; i < 60; i++) {
            bot.onFrame(event -> System.out.println("event=" + event));
        }
        System.out.println("x=" + bot.x + " score=" + bot.score);
    }
}
```

### 关键差异分析

关键差异分析总结了四份实现之间的语义与工程特征，帮助你在实际项目中选择最合适的转换目标或校验策略。

| 对比维度 | Scratch-IR | C++17 | Rust | Java 17 |
| --- | --- | --- | --- | --- |
| 变量可变性 | 默认全局或角色可变 | 字段默认可变，可通过 `const` 限制 | 必须显式 `&mut self` | 字段默认可变，可通过 `final` 限制 |
| 广播回调 | 协议内置 `broadcast` 指令 | `std::function` 或模板回调 | 零成本泛型闭包 `F: FnMut(&str)` | `Consumer<String>` 接口 |
| 数值边界 | 双精度浮点，无整数溢出异常 | `int32_t` 溢出为未定义行为 | Debug 模式溢出触发 panic，Release 回绕 | `int` 固定 32 位补码回绕 |
| 内存管理 | 由虚拟机统一托管 | 栈对象自动析构（RAII） | 编译期所有权与借用检查 | 垃圾回收（GC）托管 |

## 系统级特性的限制与处理方式

本节说明指针、所有权、泛型、反射与原生 I/O 在互转过程中的支持边界，帮助你提前规避不可转换的代码模式。完整的降级规则与错误码见 [降级策略、诊断与转换边界](/interop/boundaries-and-lowering) 和 [错误码参考](/spec/errors)。

| 语言特性 | 支持状态 | 处理方式 | 推荐替代写法 |
| --- | --- | --- | --- |
| 裸指针与指针算术（C/C++） | 不支持 | 阻断报错（返回 `4xxx` 校验错误） | 使用 `std::vector` 与整数索引 |
| 所有权与生命周期标注（Rust） | 局部兼容 | 转入时校验无逃逸并擦除生命周期标记；导出时自动生成值语义或索引引用 | 使用角色字段和列表下标传递共享状态 |
| 泛型与模板（C++ / Rust / Java） | 有条件支持 | 仅支持有限具象化；若在导入阶段可静态展开为具体类型则降级生成独立自定义积木 | 显式声明 `int`/`double`/`String` 函数签名 |
| 运行时反射（Java） | 不支持 | 阻断报错或生成注释占位保留 | 改用显式 `switch` 或消息名称分派表 |
| 原生文件、网络与设备 I/O | 不支持直转 | 降级为受控原生扩展桥接（通过 [动作规范](/spec/actions) 调用宿主能力） | 封装为协议允许的插件动作 |

### 处理指针与内存别名

指针与内存别名处理确保 Scratch-IR 不引入共享可变内存引用，帮助你维持积木逻辑的可预测性。对于 C++ 中的引用参数（例如 `void swap(int& a, int& b)`），转换器仅在调用点与函数体均可静态内联时执行语义降级展开；若引用被存入容器或跨帧保留，则触发诊断阻断。

### 处理受控原生 I/O

受控原生 I/O 通过协议层声明把文件读写、串口通信或 HTTP 请求隔离在宿主环境中，帮助你既能保留系统级工程能力，又不破坏 Scratch 运行时的沙盒安全。转换器会将标记了桥接注解的方法映射为 OneBlock 标准动作调用，详见 [传输层规范](/spec/transport) 与 [实现者指南](/dev/implementer-guide)。
