# Python 接入示例

本文档提供基于 Python 的 OneBlock 开放协议接入方案，帮助你快速构建可连接桌面 IDE、在线编辑器或自动化运行时的外部客户端与工具脚本。

## 环境准备

环境准备阶段用于确认 Python 运行版本与网络依赖库，帮助你避免因异步接口或类型标注差异导致的运行错误。

建议使用 Python 3.10 或更高版本。同步 HTTP 调用使用 `httpx`，异步 WebSocket 通信使用 `websockets`。在虚拟环境中执行以下命令完成安装：

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install "httpx>=0.27" "websockets>=12.0"
```

在接入前，请确认目标 OneBlock 网关已完成启动，并获取有效的访问令牌与服务地址。相关连接参数与鉴权方式可参阅 [传输层规范](/spec/transport) 和 [鉴权与权限](/spec/authentication)。

环境变量建议如下：

```bash
export ONEBLOCK_HTTP_BASE="http://127.0.0.1:8787/oneblock/v1"
export ONEBLOCK_WS_URL="ws://127.0.0.1:8787/oneblock/v1/ws"
export ONEBLOCK_TOKEN="ob_live_example_token_replace_with_yours"
```

请勿将包含写权限的令牌直接提交到代码仓库或公共镜像中。

## 同步 HTTP 客户端封装

同步 HTTP 客户端封装用于以请求-响应模式调用 OneBlock 动作接口，帮助你统一处理请求头、访问令牌、`retcode` 校验和异常映射。

以下实现定义了协议异常类 `OneBlockError` 以及轻量客户端 `OneBlockHTTPClient`，所有返回非零 `retcode` 的响应都会自动抛出结构化异常，便于上层业务统一捕获：

```python
from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import httpx


class OneBlockError(RuntimeError):
    """表示 OneBlock 协议调用返回业务错误或传输异常。"""

    def __init__(
        self,
        retcode: int,
        message: str,
        *,
        echo: str | None = None,
        data: Any = None,
    ) -> None:
        super().__init__(f"[{retcode}] {message}")
        self.retcode = retcode
        self.message = message
        self.echo = echo
        self.data = data


@dataclass(slots=True)
class OneBlockResponse:
    """封装 OneBlock 动作响应的标准信封结构。"""

    status: str
    retcode: int
    message: str
    data: Any
    echo: str | None = None


class OneBlockHTTPClient:
    """用于同步调用 OneBlock HTTP 动作接口的客户端。"""

    def __init__(
        self,
        base_url: str,
        token: str,
        *,
        timeout: float = 15.0,
    ) -> None:
        self._base_url = base_url.rstrip("/")
        self._client = httpx.Client(
            base_url=self._base_url,
            timeout=timeout,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )

    def close(self) -> None:
        """关闭底层 HTTP 连接池。"""
        self._client.close()

    def __enter__(self) -> OneBlockHTTPClient:
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    def call(
        self,
        action: str,
        params: dict[str, Any] | None = None,
        *,
        echo: str | None = None,
    ) -> OneBlockResponse:
        """调用指定动作并校验协议返回码。"""
        payload: dict[str, Any] = {
            "action": action,
            "params": params or {},
        }
        if echo is not None:
            payload["echo"] = echo

        response = self._client.post(f"/actions/{action}", json=payload)
        if response.status_code == 401:
            raise OneBlockError(1001, "访问令牌无效或已过期", echo=echo)
        if response.status_code == 403:
            raise OneBlockError(1002, "当前令牌缺少执行该动作所需的权限", echo=echo)
        response.raise_for_status()

        body = response.json()
        parsed = OneBlockResponse(
            status=body.get("status", "failed"),
            retcode=int(body.get("retcode", 5000)),
            message=body.get("message", "未知错误"),
            data=body.get("data"),
            echo=body.get("echo"),
        )
        if parsed.status != "ok" or parsed.retcode != 0:
            raise OneBlockError(
                parsed.retcode,
                parsed.message,
                echo=parsed.echo,
                data=parsed.data,
            )
        return parsed
```

如果你需要确认各动作的参数格式与返回码含义，可参阅 [动作接口参考](/spec/actions) 与 [错误码参考](/spec/errors)。

## 异步 WebSocket 客户端封装

异步 WebSocket 客户端封装用于在长连接通道上并发发送动作请求并持续接收服务端事件，帮助你完成 `echo` 并发匹配、心跳监听、事件回调分发和断线自动重连。

下面的 `OneBlockWSClient` 使用 `asyncio.Future` 维护待确认的 `echo` 映射表，并在独立后台任务中负责读取消息与重连：

```python
from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections.abc import Awaitable, Callable
from typing import Any
import websockets
from websockets.asyncio.client import ClientConnection

logger = logging.getLogger("oneblock.ws")
EventHandler = Callable[[dict[str, Any]], Awaitable[None] | None]


class OneBlockWSClient:
    """支持 echo 并发匹配、心跳监听与自动重连的异步 WebSocket 客户端。"""

    def __init__(
        self,
        ws_url: str,
        token: str,
        *,
        request_timeout: float = 15.0,
        heartbeat_timeout: float = 45.0,
        reconnect_base_delay: float = 1.0,
        reconnect_max_delay: float = 20.0,
    ) -> None:
        self._ws_url = ws_url
        self._token = token
        self._request_timeout = request_timeout
        self._heartbeat_timeout = heartbeat_timeout
        self._reconnect_base_delay = reconnect_base_delay
        self._reconnect_max_delay = reconnect_max_delay

        self._ws: ClientConnection | None = None
        self._pending: dict[str, asyncio.Future[dict[str, Any]]] = {}
        self._handlers: dict[str, list[EventHandler]] = {}
        self._connected = asyncio.Event()
        self._closing = False
        self._runner_task: asyncio.Task[None] | None = None
        self._last_seq: int | None = None
        self._last_heartbeat: float = 0.0

    def on(self, event_name: str, handler: EventHandler) -> None:
        """注册指定事件名称的回调函数。"""
        self._handlers.setdefault(event_name, []).append(handler)

    async def start(self) -> None:
        """启动连接循环并等待首次握手完成。"""
        self._closing = False
        self._runner_task = asyncio.create_task(self._connection_loop())
        await self._connected.wait()

    async def close(self) -> None:
        """主动关闭连接并取消所有待处理请求。"""
        self._closing = True
        self._connected.clear()
        if self._ws is not None:
            await self._ws.close()
        if self._runner_task is not None:
            self._runner_task.cancel()
            try:
                await self._runner_task
            except asyncio.CancelledError:
                pass
        self._fail_all_pending(ConnectionError("客户端已主动关闭"))

    async def call(
        self,
        action: str,
        params: dict[str, Any] | None = None,
        *,
        echo: str | None = None,
        timeout: float | None = None,
    ) -> dict[str, Any]:
        """发送动作请求并等待匹配的 echo 响应。"""
        await self._connected.wait()
        if self._ws is None:
            raise ConnectionError("WebSocket 连接尚未就绪")

        req_echo = echo or str(uuid.uuid4())
        loop = asyncio.get_running_loop()
        future: asyncio.Future[dict[str, Any]] = loop.create_future()
        self._pending[req_echo] = future

        message = {
            "action": action,
            "params": params or {},
            "echo": req_echo,
        }
        try:
            await self._ws.send(json.dumps(message, ensure_ascii=False))
            response = await asyncio.wait_for(
                future,
                timeout=timeout or self._request_timeout,
            )
        finally:
            self._pending.pop(req_echo, None)

        if response.get("status") != "ok" or int(response.get("retcode", 5000)) != 0:
            raise OneBlockError(
                int(response.get("retcode", 5000)),
                response.get("message", "动作执行失败"),
                echo=req_echo,
                data=response.get("data"),
            )
        return response

    async def _connection_loop(self) -> None:
        delay = self._reconnect_base_delay
        headers = {"Authorization": f"Bearer {self._token}"}

        while not self._closing:
            try:
                async with websockets.connect(
                    self._ws_url,
                    additional_headers=headers,
                    ping_interval=20,
                    ping_timeout=20,
                ) as ws:
                    self._ws = ws
                    self._last_heartbeat = asyncio.get_running_loop().time()
                    self._connected.set()
                    delay = self._reconnect_base_delay
                    logger.info("已连接到 OneBlock WebSocket 网关")

                    watchdog = asyncio.create_task(self._heartbeat_watchdog(ws))
                    try:
                        async for raw in ws:
                            await self._handle_message(raw)
                    finally:
                        watchdog.cancel()
                        try:
                            await watchdog
                        except asyncio.CancelledError:
                            pass
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("WebSocket 连接中断: %s，%.1f 秒后重试", exc, delay)
            finally:
                self._connected.clear()
                self._ws = None
                self._fail_all_pending(ConnectionError("连接已断开"))

            if not self._closing:
                await asyncio.sleep(delay)
                delay = min(delay * 2, self._reconnect_max_delay)

    async def _heartbeat_watchdog(self, ws: ClientConnection) -> None:
        while not self._closing:
            await asyncio.sleep(5)
            elapsed = asyncio.get_running_loop().time() - self._last_heartbeat
            if elapsed > self._heartbeat_timeout:
                logger.warning("超过 %.1f 秒未收到心跳事件，主动重连", elapsed)
                await ws.close()
                return

    async def _handle_message(self, raw: str | bytes) -> None:
        payload = json.loads(raw)
        if payload.get("type") == "event":
            event_name = payload.get("event", "")
            seq = payload.get("seq")
            if isinstance(seq, int):
                if self._last_seq is not None and seq != self._last_seq + 1:
                    logger.warning(
                        "检测到事件序号跳变: 上次=%s, 当前=%s",
                        self._last_seq,
                        seq,
                    )
                self._last_seq = seq
            if event_name == "heartbeat":
                self._last_heartbeat = asyncio.get_running_loop().time()
            await self._dispatch_event(event_name, payload)
            return

        echo = payload.get("echo")
        if isinstance(echo, str) and echo in self._pending:
            future = self._pending[echo]
            if not future.done():
                future.set_result(payload)

    async def _dispatch_event(self, event_name: str, payload: dict[str, Any]) -> None:
        for handler in self._handlers.get(event_name, []):
            result = handler(payload)
            if asyncio.iscoroutine(result):
                await result

    def _fail_all_pending(self, error: Exception) -> None:
        for future in list(self._pending.values()):
            if not future.done():
                future.set_exception(error)
        self._pending.clear()
```

### 事件回调与序号校验

事件回调与序号校验机制用于监听工程变更、运行时状态变化以及心跳信号，帮助你及时发现网络丢包或乱序问题。

当检测到 `seq` 跳变时，客户端应记录告警日志并在必要时通过 HTTP 接口重新拉取最新工程元信息与快照列表，以确保本地缓存状态一致。事件数据结构详见 [事件模型](/spec/events)。

## 实战流程示例

实战流程示例串联读取工程元信息、获取角色 Scratch-IR、创建快照、预览差异、应用修改和启动运行六个步骤，帮助你理解一次完整的受控编辑闭环。

```python
import asyncio
import os


async def run_safe_edit_workflow() -> None:
    http_base = os.environ["ONEBLOCK_HTTP_BASE"]
    ws_url = os.environ["ONEBLOCK_WS_URL"]
    token = os.environ["ONEBLOCK_TOKEN"]

    # 1. 使用同步 HTTP 客户端读取工程元信息
    with OneBlockHTTPClient(http_base, token) as http:
        meta_resp = http.call("get_project_meta")
        meta = meta_resp.data
        print(f"当前工程: {meta['project_name']} (角色数: {len(meta['sprites'])})")

        target_sprite = meta["sprites"][0]["name"]

        # 2. 获取目标角色的 Scratch-IR 表示
        ir_resp = http.call("get_sprite_ir", {"sprite": target_sprite})
        original_ir = ir_resp.data["ir"]

        # 3. 修改前创建可回滚快照
        snap_resp = http.call(
            "create_snapshot",
            {"label": f"before-edit-{target_sprite}"},
        )
        snapshot_id = snap_resp.data["snapshot_id"]
        print(f"已创建快照: {snapshot_id}")

        # 4. 构造待应用的修改并预览结构化差异
        updated_ir = original_ir + "\n# @note 已通过 Python 客户端检查"
        diff_resp = http.call(
            "preview_diff",
            {
                "sprite": target_sprite,
                "new_ir": updated_ir,
            },
        )
        summary = diff_resp.data["summary"]
        print(
            f"差异预览: 新增 {summary['added']} 处，"
            f"删除 {summary['removed']} 处，修改 {summary['modified']} 处"
        )

        # 5. 应用修改（传入 snapshot_id 便于服务端绑定回滚点）
        http.call(
            "apply_patch",
            {
                "sprite": target_sprite,
                "new_ir": updated_ir,
                "base_snapshot_id": snapshot_id,
            },
        )
        print("修改已成功应用")

    # 6. 通过异步 WebSocket 客户端启动运行并监听状态事件
    ws_client = OneBlockWSClient(ws_url, token)

    def on_runtime_state(event: dict) -> None:
        state = event.get("data", {}).get("state")
        print(f"[事件] 运行时状态变更为: {state}")

    ws_client.on("runtime.state_changed", on_runtime_state)
    await ws_client.start()
    try:
        await ws_client.call("start_runtime", {"mode": "green_flag"})
        await asyncio.sleep(3)
    finally:
        await ws_client.close()


if __name__ == "__main__":
    asyncio.run(run_safe_edit_workflow())
```

在执行自动化批处理时，建议始终保留第 3 步的快照创建与第 4 步的差异预览，不要在未校验 `opcode` 白名单的情况下直接写入 Scratch-IR。

## 常见集成问题排查

常见集成问题排查汇总了 Python 接入过程中最常遇到的连接、鉴权与并发异常，帮助你快速定位并恢复服务。

### 连接返回 401 或 403

当网关返回 `401` 或 `403` 状态码时，通常表示访问令牌缺失、过期或权限范围不足，你可以按以下步骤核查：

1. 确认请求头名称为 `Authorization`，格式为 `Bearer <token>` 且不包含多余引号或换行符。
2. 检查令牌是否具有 `project:read`、`project:write` 或 `runtime:control` 等目标动作所需的最小权限。
3. 如果使用反向代理转发 WebSocket，确认代理未剥离 `Authorization` 请求头。

### WebSocket 握手成功但调用超时

握手成功但 `call()` 超时，多由 `echo` 字段未按原样回传或事件循环阻塞引起，你可以重点排查以下两项：

- 确保在异步回调中不要执行耗时同步 I/O（例如大文件读写或 `time.sleep`），应改为异步操作或线程池执行。
- 开启 `logging.getLogger("oneblock.ws").setLevel(logging.DEBUG)`，核对发出与收到的 `echo` 字符串是否完全一致。

### Scratch-IR 写回失败（retcode 3002 或 3003）

出现 `3002`（opcode 不在白名单）或 `3003`（Scratch-IR 解析失败）时，说明提交的代码包含了受限积木或语法错误，你可以采取以下措施：

1. 调用 `preview_diff` 查看服务端返回的行列号与具体报错字段。
2. 核对 [数据类型与 Scratch-IR](/spec/data-types) 中的积木白名单与注释约定，确保保留原有 `@pos` 坐标与 `@note` 标记。
3. 若需要了解 Node.js 或 TypeScript 环境下的对照实现，可继续阅读 [Node.js 与 TypeScript 接入示例](/dev/examples-node)。
