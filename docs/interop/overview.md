# 语言互操作总览

OneBlock 互操作体系严格区分**双向无损 IR 往返**与**受限子集导入 / 原生编译导出**，避免把「Scratch 语义可表达」误述为「任意通用语言可无损互转」。

## 三类通道边界对比

| 通道 | 表达能力 | 是否无损 | 主要用途 |
| :--- | :--- | :--- | :--- |
| `code.scratchdsl` (+ `@raw`) | 完整 Scratch 积木树 + `@pos` 坐标 + 未知扩展透传 | 是（双向无损） | Git 版本控制、Diff 审查、Agent 精准编辑、协议级读写 |
| 受限子集导入（Python / JS / C++ / Rust -> IR） | 确定性控制流、基础算术、变量、列表与标准事件子集 | 否（超界结构触发拒绝或诊断） | 用文本语言编写受限逻辑后导入块项目 |
| 原生导出与编译（IR -> `oneblock-cc` 目标） | 将 IR 降级至目标运行时，无法等价映射的积木按规则标注 | 视降级判定而定（见 `lowering-report.json`） | 独立可执行文件打包、脱离浏览器运行 |

## 生态编译器 `oneblock-cc` 目标矩阵

`oneblock-cc` 是生态内的原生编译工具链，消费 Scratch-IR 并输出 `lowering-report.json`（采用 `BLOCK` / `LOWER` / `STUB` / `BRIDGE` 四类判定与诊断码 `4101–4108`）：

| 目标后端 | 运行时栈 | 帧率 / 值模型 | 典型产物 |
| :--- | :--- | :--- | :--- |
| Python | Python 3 + `pygame` + PyInstaller | Python 动态类型 | 跨平台脚本或单文件可执行包 |
| C++ | C++17 + Raylib + `OBValue` | 30 FPS 定帧循环 + `OBValue` 动态值封装 | 高性能原生二进制 |

详细降级规则见 [边界与降级](/interop/boundaries-and-lowering)。

## 跨语言必须对齐的五项 Scratch 运行时语义

1. **取模 `operator_mod`**：Scratch 使用**向下取整取模（floored modulo）**，结果符号与除数一致。Python `%` 与之一致；JavaScript、C/C++、Rust 的 `%` 均为向零截断余数，负数操作数下必须使用 `((a % b) + b) % b` 等价函数。
2. **30 FPS 协作式调度**：普通循环每帧让出控制权；`warp` 自定义积木在单帧内连续执行，不得在 `warp` 内插入阻塞等待。
3. **动态弱类型转换**：同一变量可先后保存数字、字符串或布尔值；数值运算对空串或非法数字字符串通常按 `0` 处理。
4. **1-based 列表索引**：Scratch 列表从 `1` 开始索引，Python / JS / C++ / Rust 为 `0-based`，转换时需统一偏移与越界保护。
5. **标准事件命名**：跨语言文档与示例统一使用 `@event.when_green_flag` 与 `@event.when_broadcast_received`。

## 各语言文档索引

- [Python 互操作](/interop/python)
- [JavaScript / TypeScript 互操作](/interop/javascript)
- [系统语言互操作（C++ / Rust）](/interop/systems-languages)
- [边界与降级](/interop/boundaries-and-lowering)
- [Scratch 积木参考](/interop/scratch-blocks-reference)
