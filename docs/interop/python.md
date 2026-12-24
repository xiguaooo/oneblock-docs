# Python 互操作

本页说明 Python 与 OneBlock 之间的数据通道、语义对齐规则与标准 `snake_case` 线协议调用方式。

## 通道边界

- **双向无损通道**：通过 OneBlock 协议直接读写 `code.scratchdsl`（含 `@pos` 与 `@raw("ext_opcode", {...});`）。Python 仅作客户端，不改变 Scratch IR 语义，可完整往返。
- **受限子集导入（Python -> IR）**：仅支持确定性控制流、基础算术、变量与列表基本操作以及 `@event.when_green_flag` / `@event.when_broadcast_received` 风格处理器；类继承、生成器、异常处理、第三方库导入不在支持范围内。
- **原生导出（`oneblock-cc` Python 目标）**：生态编译器 `oneblock-cc` 将 IR 编译为 **Python 3 + `pygame` + PyInstaller** 工程，并生成 `lowering-report.json`（`BLOCK` / `LOWER` / `STUB` / `BRIDGE` 与 `4101–4108` 诊断码）。

## 语义对齐

| 主题 | Scratch / `code.scratchdsl` | Python 3 对应行为 | 注意事项 |
| :--- | :--- | :--- | :--- |
| 取模 `operator_mod` | 向下取整取模（floored modulo） | `%` 运算符 | **完全一致**：例如 `-1 % 5 == 4` |
| 绿旗事件 | `@event.when_green_flag()` | 入口协程/回调注册 | 同一角色可存在多个并行入口 |
| 广播事件 | `@event.when_broadcast_received(broadcast_input=#BROADCAST:"tick")` | 事件总线订阅函数 | 动态广播名在编译导出时可能触发降级 |
| 列表索引 | 1-based | 0-based | 读写前执行 `index - 1` 与越界保护 |
| 原子过程 | `@custom.define jump(h) warp { ... }` | 单帧同步函数 | 禁止在 `warp` 内插入阻塞 I/O 或 `time.sleep` |
| 未知积木 | `@raw("ext_opcode", {...});` | 不直接执行 | 导出时按扩展支持情况标记为 `STUB` / `BRIDGE` / `BLOCK` |

## 标准线协议调用示例（`snake_case`）

以下仅使用 Python 标准库演示 `script.get_ir` → `script.validate_ir` → `diff.preview` → `script.apply_ir` 闭环：

```python
import json
import urllib.request

BASE_URL = "http://127.0.0.1:8765/oneblock/v1"


def call_action(action: str, params: dict, echo: str, token: str, idempotency_key: str | None = None) -> dict:
    payload: dict = {"action": action, "params": params, "echo": echo}
    if idempotency_key:
        payload["idempotency_key"] = idempotency_key

    req = urllib.request.Request(
        f"{BASE_URL}/{action}",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode("utf-8"))


def safe_update_sprite(sprite: str, proposed_ir: str, token: str) -> dict:
    current = call_action("script.get_ir", {"sprite": sprite}, echo="py-get", token=token)
    base_sha256 = current["data"]["sha256"]

    validation = call_action(
        "script.validate_ir",
        {"sprite": sprite, "ir": proposed_ir},
        echo="py-validate",
        token=token,
    )
    if validation["status"] != "ok":
        return validation

    preview = call_action(
        "diff.preview",
        {"sprite": sprite, "proposed_ir": proposed_ir},
        echo="py-diff",
        token=token,
    )
    if preview["status"] != "ok":
        return preview

    return call_action(
        "script.apply_ir",
        {
            "sprite": sprite,
            "ir": proposed_ir,
            "base_sha256": base_sha256,
            "create_checkpoint": True,
        },
        echo="py-apply",
        token=token,
        idempotency_key=f"py-{sprite}-{base_sha256[:12]}",
    )
```

`validation["data"]["blocks_count"]` 返回解析后的积木数，可直接用于 CI 变更阈值检查。完整异步 WS 客户端见 [Python 示例](/dev/examples-python)。
