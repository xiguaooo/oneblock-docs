# 一致性测试与调试

本文档定义 OneBlock 开放协议的一致性验证目标、必测用例清单与本地调试方法，帮助你确保不同语言或宿主实现的网关在行为上保持一致。

## 一致性验证目标与分级

一致性验证用于确认实现端是否严格遵守传输、鉴权、编解码与事件规范，帮助你减少外部客户端的兼容成本。

协议验证分为两个级别：

- 基础级（Core）：面向轻量脚本网关或早期原型，要求通过连接握手、鉴权拦截、参数校验、基础动作响应以及 `echo` 透传验证。
- 完整级（Full）：面向正式发布的桌面 IDE 或在线编辑器，除基础级全部项目外，还必须通过 Scratch-IR 往返无损、opcode 白名单拦截、快照创建与回滚、并发 `echo` 顺序独立性与事件 `seq` 连续性验证。

在发布新版本或调整 [实现端开发指南](/dev/implementer-guide) 中的核心模块后，建议重新执行对应级别的回归测试。

## 必测用例清单

必测用例清单列出衡量实现端是否达标的核心验证项，帮助你逐项核对预期行为与返回码。

| 用例编号 | 验证项 | 级别 | 测试步骤概述 | 预期结果 |
| --- | --- | --- | --- | --- |
| C-01 | 连接握手 | 基础级 | 携带有效令牌访问 WebSocket `/oneblock/v1/ws` 并发送 `get_project_meta` | 握手成功，返回 `status: "ok"` 与 `retcode: 0` |
| C-02 | 鉴权拦截 | 基础级 | 分别使用空令牌、无效令牌和只读令牌调用写动作 `apply_patch` | 返回 HTTP 401/403 或协议 `retcode` 为 `1001` / `1002`，工程未被修改 |
| C-03 | 参数校验 | 基础级 | 调用 `get_sprite_ir` 时省略 `sprite` 字段或传入错误类型 | 返回 `status: "failed"` 与 `retcode: 2001`，并附带清晰错误描述 |
| C-04 | Scratch-IR 往返无损 | 完整级 | 读取标准示例工程角色的 IR，不作修改直接写回并再次导出对比 | 逻辑结构、`@pos` 坐标与 `@note` 注释保持一致 |
| C-05 | opcode 白名单拦截 | 完整级 | 在待写入 IR 中注入未注册的自定义 opcode 后调用 `preview_diff` 与 `apply_patch` | 明确拦截并返回 `retcode: 3002`，原工程内容保持不变 |
| C-06 | 快照创建与回滚 | 完整级 | 创建快照 A，应用修改并验证变化后调用 `rollback_snapshot` 恢复至 A | 工程内容与快照 A 一致，且触发相应事件 |
| C-07 | 并发 `echo` 匹配 | 完整级 | 在同一 WebSocket 连接上并发发出 20 个不同 `echo` 的请求（混入慢动作与快动作） | 每个响应均携带原样 `echo`，客户端可精确配对且无串台 |
| C-08 | 事件 `seq` 连续性 | 完整级 | 连续触发 10 次工程修改与状态变更并记录推送事件的 `seq` | 单一连接生命周期内 `seq` 严格递增且无跳号、无重复 |

详细错误码语义可参阅 [错误码参考](/spec/errors)，事件字段结构可参阅 [事件模型](/spec/events)。

## 自动化测试脚本思路示例

自动化测试脚本示例演示如何用 Python 快速校验连接握手、鉴权拦截、参数校验、并发 `echo` 匹配与事件 `seq` 连续性，帮助你将其接入 CI 流水线。

```python
from __future__ import annotations

import asyncio
import json
import os
import httpx
import websockets


async def verify_conformance() -> None:
    http_base = os.environ["ONEBLOCK_HTTP_BASE"].rstrip("/")
    ws_url = os.environ["ONEBLOCK_WS_URL"]
    token = os.environ["ONEBLOCK_TOKEN"]

    headers = {"Authorization": f"Bearer {token}"}

    # 1. C-02 鉴权拦截检查
    async with httpx.AsyncClient(base_url=http_base, timeout=10.0) as client:
        unauth = await client.post(
            "/actions/get_project_meta",
            json={"action": "get_project_meta", "params": {}},
        )
        assert unauth.status_code == 401 or unauth.json().get("retcode") == 1001, (
            f"鉴权拦截失败: {unauth.status_code} {unauth.text}"
        )

        # 2. C-03 参数校验检查
        bad_param = await client.post(
            "/actions/get_sprite_ir",
            headers=headers,
            json={"action": "get_sprite_ir", "params": {}},
        )
        assert bad_param.json().get("retcode") == 2001, (
            f"参数校验未返回 2001: {bad_param.text}"
        )

    # 3. C-07 并发 echo 匹配与 C-08 事件 seq 连续性检查
    async with websockets.connect(ws_url, additional_headers=headers) as ws:
        expected_echos = {f"echo-{i}" for i in range(10)}
        for echo in expected_echos:
            await ws.send(
                json.dumps(
                    {
                        "action": "get_project_meta",
                        "params": {},
                        "echo": echo,
                    }
                )
            )

        received_echos: set[str] = set()
        last_seq: int | None = None

        while received_echos != expected_echos:
            raw = await asyncio.wait_for(ws.recv(), timeout=10.0)
            msg = json.loads(raw)
            if msg.get("type") == "event":
                seq = msg["seq"]
                if last_seq is not None:
                    assert seq == last_seq + 1, f"seq 不连续: {last_seq} -> {seq}"
                last_seq = seq
                continue

            echo = msg.get("echo")
            assert echo in expected_echos, f"收到未预期的 echo: {echo}"
            assert msg.get("retcode") == 0, f"动作失败: {msg}"
            received_echos.add(echo)

    print("基础一致性验证通过。")


if __name__ == "__main__":
    asyncio.run(verify_conformance())
```

在完整级测试中，建议额外准备一组包含嵌套循环、自定义积木、变量、广播与注释的基准 `.sb3` 样例，自动执行 C-04 与 C-05 断言。

## 本地调试抓包与日志字段规范

本地调试与日志规范用于统一网关运行日志的关键字段，帮助你快速复现问题并避免敏感信息泄漏。

### 抓包调试建议

本地开发阶段可通过 `127.0.0.1` 回路观察 HTTP 与 WebSocket 报文：

- 使用浏览器开发者工具或桌面抓包代理查看 `/oneblock/v1/actions/*` 请求体与响应状态。
- 使用 `websocat` 直接测试握手与单条指令：

```bash
websocat -H "Authorization: Bearer $ONEBLOCK_TOKEN" "$ONEBLOCK_WS_URL"
```

### 结构化日志字段规范

实现端输出的每条请求日志建议采用 JSON 格式并包含以下字段：

```json
{
  "timestamp": "2026-12-18T10:15:30.120Z",
  "level": "info",
  "request_id": "req_9f3a2c1b",
  "echo": "echo-0",
  "transport": "ws",
  "action": "preview_diff",
  "retcode": 0,
  "duration_ms": 42,
  "token_hint": "ob_live_****9a1f"
}
```

严禁在日志、错误堆栈或调试报告中记录完整的访问令牌、用户私钥或未脱敏的工程敏感路径。

## 常见不兼容现象与定位方法

常见不兼容现象汇总了跨实现端联调时最容易出现的问题，帮助你按症状快速缩小排查范围。

### 响应丢失或类型不一致的 `echo`

若客户端一直等待超时而网关日志显示已返回结果，请检查实现端是否将 `echo` 置空、改写或强转为数字。按照 [传输层规范](/spec/transport)，服务端必须按原始类型和内容原样回传 `echo`。

### 往返转换后画布积木重叠

如果 Scratch-IR 写回后功能正常但所有积木堆积在左上角，通常表明编解码层未保留 `@pos` 坐标标记，或在重新序列化 `project.json` 时丢失了顶层块坐标字段。

### 事件推送出现重复或跳号

当多个并发任务各自递增局部计数器时，容易出现 `seq` 乱序或重复。应由单个连接会话或统一事件总线负责原子递增 `seq`，并在客户端端到端测试中验证连续性。

### 回滚后运行状态仍停留在旧脚本

调用 `rollback_snapshot` 后若文件已恢复但画面行为未变化，多半是因为文件层回滚未同步通知 `scratch-vm` 重新加载目标角色。请确保回滚动作完成磁盘恢复后同步触发运行时重载与 `project.modified` 事件。
