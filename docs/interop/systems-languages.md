# 系统语言互操作（C++ / Rust / Java）

对于 C/C++、Rust、Java 等静态类型系统语言，OneBlock 的定位是**原生编译导出为主，受限子集导入为辅**。通用系统语言源码无法与 Scratch 积木树实现双向无损互转。

## 方向定位与 `oneblock-cc` 后端

| 方向 | 支持范围 | 说明 |
| :--- | :--- | :--- |
| 原生编译导出（主路径） | `code.scratchdsl` → `oneblock-cc` → **C++17 + Raylib + `OBValue`（30 FPS）** / **Python 3 + `pygame` + PyInstaller** | 将 Scratch 动态值、造型、广播与协作式循环编译为独立原生程序，同步输出 `lowering-report.json` |
| 受限子集导入（辅助路径） | 仅限纯标量算术、静态数组、无指针/无线程的确定性函数 | 遇到指针算术、手动内存管理、多线程或反射时，直接以 `4101–4108` 诊断码拦截或降级 |

## 静态类型与 Scratch 语义冲突清单

| 冲突点 | 系统语言（C++ / Rust） | Scratch / `code.scratchdsl` | 导出/导入处理策略 |
| :--- | :--- | :--- | :--- |
| 动态值模型 | 强静态类型 | 运行时动态标量（数字/字符串/布尔） | 导出至 C++17 时统一封装为 `OBValue` 值类型 |
| 负数取模 `%` | 向零截断余数（`-1 % 5 == -1`） | 向下取整取模（`-1 mod 5 == 4`） | 导出生成 `ob_mod(a, b)` 辅助函数；导入时提示符号差异 |
| 64 位整数 | `int64_t` / `i64` 精确整数 | IEEE-754 `f64`（安全整数上限 $2^{53}-1$） | 导入时触发 `4104 PRECISION_LOSS_RISK` 告警 |
| 指针与借用 | 原始指针、引用、堆分配 | 无内存地址模型 | 导入时触发 `4101 UNSUPPORTED_POINTER_OP` 阻断 |
| 线程与锁 | `std::thread` / `Mutex` / 通道 | 单线程 30 FPS 协作式调度 | 导入时触发 `4102 UNSUPPORTED_CONCURRENCY` 阻断 |

## `oneblock-cc` C++17 运行时骨架示例

下例展示一段简单移动逻辑经 `oneblock-cc` 导出到 `C++17 + Raylib + OBValue` 30 FPS 定帧循环后的目标结构（非线协议格式，仅作编译器后端参考）：

```cpp
// 目标后端：C++17 + Raylib + OBValue (30 FPS)
#include "ob_runtime.hpp"

void SpriteHero::on_green_flag(OBRuntime& rt) {
  OBValue score = OBValue::number(0);
  rt.set_var("score", score);
  for (int i = 0; i < 60; ++i) {
    this->x += 10.0;
    if (std::abs(this->x) > 220.0) {
      rt.broadcast("bounce");
      score = score + OBValue::number(1);
    }
    rt.yield_frame(); // 对齐 30 FPS 协作式帧调度
  }
}
```

降级判定分级与 `lowering-report.json` 完整结构见 [边界与降级](/interop/boundaries-and-lowering)。
