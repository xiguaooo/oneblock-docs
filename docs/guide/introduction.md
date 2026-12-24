# OneBlock 协议简介

OneBlock 是面向块编程（Scratch 生态）的本地控制与互操作协议，默认监听 `127.0.0.1:8765`。它将单体 `.sb3` 压缩包拆解为可 diff、可版本控制的目录结构与确定性文本 IR（`code.scratchdsl`），并通过统一的 HTTP/WebSocket 信封向 IDE、CI 脚本、编译器与 AI Agent 暴露只读查询、静态校验、积木级差异预览、原子写入、检查点回滚和运行时控制能力。

## 为什么不直接操作 `.sb3`

| 痛点 | `.sb3` 单体 zip | OneBlock 规范 |
| :--- | :--- | :--- |
| 版本控制 | `project.json` 单行压缩，Git diff 不可读 | 按角色拆分为 `sprites/<Name>/code.scratchdsl` 与 `sprite.json`，支持行级 diff |
| 资产去重 | 相同图片/音频随副本重复打包 | 根目录内容寻址 `assets/<md5>.<ext>` |
| 并发写入 | 无版本校验，整包覆盖易丢修改 | `script.apply_ir` 强制校验 `base_sha256` 并支持 `idempotency_key` |
| 变更审查 | 缺少修改前的块级预览与人工审批 | `diff.preview` 产出 `diff.ready`，高危动作可触发 `approval.requested` |
| 回滚恢复 | 依赖外部手动备份 | 内置 `.oneblock/checkpoints/` 检查点与 `checkpoint.rollback` |
| 扩展兼容 | 非标积木易在转换时丢失 | `code.scratchdsl` 支持 `@raw("ext_opcode", {...});` 无损透传 |

## 协议中立与生态关系

OneBlock 协议本身保持实现中立：任何符合 [传输规范](/spec/transport)、[数据类型](/spec/data-types) 与 [动作定义](/spec/actions) 的宿主都可作为服务端。

- **参考实现**：[AgentWarp Docs](https://xiguaooo.github.io/agentwarp-docs/) 是 OneBlock 协议的参考实现文档，其 `code.scratchdsl` 语法与本规范保持一致。服务端在 `meta.connected` 事件中通过 `implementation` 与 `capabilities` 字段声明自身实现和能力集合。
- **生态编译器**：`oneblock-cc` 是生态内的原生编译工具链，目标后端覆盖：
  - **Python 后端**：Python 3 + `pygame` + PyInstaller
  - **C++ 后端**：C++17 + Raylib + `OBValue`（30 FPS 定帧运行时）
  - 编译时输出 `lowering-report.json`，使用 `BLOCK` / `LOWER` / `STUB` / `BRIDGE` 四类判定与 `4101–4108` 诊断码（见 [边界与降级](/interop/boundaries-and-lowering)）。

## 标准能力清单

服务端在 WebSocket 握手后的首帧 `meta.connected` 中声明以下点分能力标识：

| 能力标识 | 说明 |
| :--- | :--- |
| `project.git_layout` | 提供规范化的 Git 友好目录布局与内容寻址资产 |
| `script.scratch_ir` | 支持 `code.scratchdsl` 读写、校验与无损 `@raw` 透传 |
| `diff.visual_blocks` | 支持积木级差异预览并广播 `diff.ready` |
| `checkpoint.rollback` | 支持项目快照创建与原子回滚 |
| `completion.ghost_blocks` | 支持独立低延迟通道的幽灵积木补全 |

## 五个独立权限域

OneBlock 采用 5 个相互正交的 Scope，不存在隐式包含关系：

| Scope | 覆盖范围 | 典型动作 |
| :--- | :--- | :--- |
| `read` | 读取状态、元数据、IR、资源与订阅事件 | `get_status`, `project.get_meta`, `script.get_ir`, `script.validate_ir`, `event.subscribe` |
| `write` | 修改脚本 IR、角色、导出与管理检查点 | `script.apply_ir`, `project.export_sb3`, `checkpoint.create`, `checkpoint.rollback` |
| `execute` | 控制虚拟机启停与广播 | `vm.start`, `vm.stop`, `vm.broadcast` |
| `diff` | 生成积木级差异预览、幽灵补全与回滚确认 | `diff.preview`, `completion.suggest_ghost`, `checkpoint.rollback` |
| `native` | 桥接本地原生 I/O 与扩展编译能力 | 声明 `native` 能力的扩展动作 |

完整鉴权规则见 [认证与权限](/spec/authentication)。

## 文档导航

- **协议导读**：[快速开始](/guide/quickstart) · [核心概念](/guide/concepts) · [系统架构](/guide/architecture)
- **正式规范**：[传输规范](/spec/transport) · [鉴权与权限](/spec/authentication) · [数据类型](/spec/data-types) · [动作参考](/spec/actions) · [事件参考](/spec/events) · [错误码](/spec/errors)
- **互操作与编译**：[互操作总览](/interop/overview) · [Python](/interop/python) · [JavaScript](/interop/javascript) · [系统语言](/interop/systems-languages) · [边界与降级](/interop/boundaries-and-lowering) · [Scratch 积木参考](/interop/scratch-blocks-reference)
- **实现与接入**：[实现指南](/dev/implementer-guide) · [一致性测试](/dev/conformance) · [Python 示例](/dev/examples-python) · [Node 示例](/dev/examples-node) · [FAQ 与路线图](/dev/faq-and-roadmap)
