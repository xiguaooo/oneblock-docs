# 语言边界与降级策略

当源码在通用语言、`code.scratchdsl` 与原生目标（`oneblock-cc`）之间转换时，凡无法 1:1 映射的结构均**禁止静默丢弃**，必须按四级策略判定并写入 `lowering-report.json`。

## 四级降级判定 (`BLOCK` / `LOWER` / `STUB` / `BRIDGE`)

| 判定等级 | 含义 | 编译/导入是否继续 | 典型触发场景 |
| :--- | :--- | :--- | :--- |
| `BLOCK` | 语义不可表达且无法安全近似，硬阻断 | 否（中止输出） | 原始指针算术、操作系统线程、动态 `eval` 反射 |
| `LOWER` | 通过语义等价或有界近似改写实现 | 是（附告警） | `while (cond)` → `repeat_until(not cond)`、`try/catch` 降级为错误标志、嵌套扁平化 |
| `STUB` | 生成显式占位积木/空桩函数保留结构 | 是（需人工确认） | 未知第三方扩展 `@raw(...)` 在无原生实现的目标后端 |
| `BRIDGE` | 通过显式声明的宿主/原生桥接接口转发 | 是（需 `native` Scope） | 声明了桥接契约的本地文件、串口或硬件 I/O 扩展 |

## 编译降级诊断码（`4101–4108`）

该码段与核心协议 IR 校验码（`4001–4005`）严格分离，详见 [错误码与诊断码规范](/spec/errors)。

| 诊断码 | 符号名 | 默认判定 | 触发原因 |
| :--- | :--- | :--- | :--- |
| `4101` | `UNSUPPORTED_POINTER_OP` | `BLOCK` | 指针算术、裸地址解引用或手动内存管理 |
| `4102` | `UNSUPPORTED_CONCURRENCY` | `BLOCK` | 抢占式多线程、互斥锁或原子内存序 |
| `4103` | `UNSUPPORTED_REFLECTION` | `BLOCK` | 运行时反射、动态代码生成或 `eval` |
| `4104` | `PRECISION_LOSS_RISK` | `LOWER` | 64 位整数超过 $2^{53}-1$ 触发 IEEE-754 精度损失 |
| `4105` | `DEEP_NESTING_LOWERING` | `LOWER` | 表达式或分支嵌套超过阈值，已自动拆分为临时变量 |
| `4106` | `UNDECLARED_NATIVE_IO` | `BLOCK` | 调用了未在清单中声明 `BRIDGE` 契约的本地 I/O |
| `4107` | `EXCEPTION_LOWERED` | `LOWER` | 异常捕获结构已改写为显式错误码分支 |
| `4108` | `STUB_GENERATED` | `STUB` | 未知扩展或非标积木已生成占位桩 |

## `lowering-report.json` 规范结构

所有字段严格采用 `snake_case`，供 IDE 诊断面板与 CI 门禁消费：

```json
{
  "protocol_version": "1.0.0",
  "compiler": "oneblock-cc",
  "target": "cpp17-raylib-obvalue",
  "can_emit_output": true,
  "summary": {
    "block": 0,
    "lower": 1,
    "stub": 1,
    "bridge": 0
  },
  "diagnostics": [
    {
      "code": 4105,
      "symbol": "DEEP_NESTING_LOWERING",
      "decision": "LOWER",
      "sprite": "Hero",
      "line": 14,
      "source_construct": "nested_if_chain",
      "message": "Nested condition depth 7 flattened into temporary boolean variables"
    },
    {
      "code": 4108,
      "symbol": "STUB_GENERATED",
      "decision": "STUB",
      "sprite": "Hero",
      "line": 28,
      "source_construct": "@raw(\"ext_hardware_led\")",
      "message": "No native bridge registered for ext_hardware_led; emitted stub"
    }
  ]
}
```

只要 `summary.block > 0`，`can_emit_output` **必须**为 `false`，且编译器以非零退出码终止。
