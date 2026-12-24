# Python SDK 接入示例

依赖要求：Python 3.10+，`httpx>=0.27`，`websockets>=12.0`。

```bash
pip install httpx websockets
```

## 1. 客户端实现

`OneBlockClient` 严格落实五项客户端契约：
1. `status == "async"`（`retcode == 1`）正常返回信封，不抛异常。
2. WS 建连门控在首帧 `meta.connected` 接收之后，每次重连重置 `last_seq = 0`。
3. 事件分发前严格丢弃 `seq <= last_seq` 的重复帧。
4. 以 `str(echo)` 作为 pending 键，完整保留 `str` 与 `int` 两种 `echo`。
5. 指数退避重连：base `1s`、max `60s`、`±20%` 抖动、稳定 `10s` 后重置计数，收到 `4001` / `4002` / `4003` 关闭码立即停止重连。

```python
import asyncio
import json
import random
import time
from typing import Any, Awaitable, Callable

import httpx
import websockets
from websockets.exceptions import ConnectionClosed

FATAL_CLOSE_CODES = {4001, 4002, 4003}
EventHandler = Callable[[dict[str, Any]], Awaitable[None] | None]


class OneBlockError(RuntimeError):
    def __init__(self, retcode: int, message: str, envelope: dict[str, Any]):
        super().__init__(f"[{retcode}] {message}")
        self.retcode = retcode
        self.envelope = envelope


class OneBlockClient:
    def __init__(self, host: str = "127.0.0.1", port: int = 8765, token: str = "") -> None:
        self.http_base = f"http://{host}:{port}/oneblock/v1"
        self.ws_url = f"ws://{host}:{port}/oneblock/v1/ws"
        self.token = token

        self._http = httpx.AsyncClient(timeout=15.0)
        self._ws: Any = None
        self._connected = asyncio.Event()
        self._stop = False
        self._ws_task: asyncio.Task[None] | None = None

        self._last_seq = 0
        self._pending: dict[str, asyncio.Future[dict[str, Any]]] = {}
        self._handlers: list[EventHandler] = []
        self._seq_echo = 0

    def on_event(self, handler: EventHandler) -> None:
        self._handlers.append(handler)

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        return headers

    def _next_echo(self) -> int:
        self._seq_echo += 1
        return self._seq_echo

    async def call_http(
        self,
        action: str,
        params: dict[str, Any] | None = None,
        echo: str | int | None = None,
        idempotency_key: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "action": action,
            "params": params or {},
            "echo": self._next_echo() if echo is None else echo,
        }
        if idempotency_key is not None:
            payload["idempotency_key"] = idempotency_key

        resp = await self._http.post(
            f"{self.http_base}/{action}",
            headers=self._headers(),
            content=json.dumps(payload),
        )
        env = resp.json()
        if env.get("status") in ("ok", "async") and env.get("retcode") in (0, 1):
            return env
        raise OneBlockError(env.get("retcode", 6004), env.get("message", "failed"), env)

    async def call_ws(
        self,
        action: str,
        params: dict[str, Any] | None = None,
        echo: str | int | None = None,
        timeout: float = 15.0,
    ) -> dict[str, Any]:
        await self._connected.wait()
        actual_echo = self._next_echo() if echo is None else echo
        key = str(actual_echo)
        fut: asyncio.Future[dict[str, Any]] = asyncio.get_running_loop().create_future()
        self._pending[key] = fut
        try:
            await self._ws.send(json.dumps({"action": action, "params": params or {}, "echo": actual_echo}))
            env = await asyncio.wait_for(fut, timeout=timeout)
            if env.get("status") in ("ok", "async") and env.get("retcode") in (0, 1):
                return env
            raise OneBlockError(env.get("retcode", 6004), env.get("message", "failed"), env)
        finally:
            self._pending.pop(key, None)

    async def start_ws(self, wait_timeout: float = 10.0) -> None:
        self._stop = False
        self._ws_task = asyncio.create_task(self._ws_loop())
        await asyncio.wait_for(self._connected.wait(), timeout=wait_timeout)

    async def close(self) -> None:
        self._stop = True
        if self._ws is not None:
            await self._ws.close()
        if self._ws_task is not None:
            self._ws_task.cancel()
        await self._http.aclose()

    async def _dispatch_event(self, frame: dict[str, Any]) -> None:
        seq = frame.get("seq")
        if not isinstance(seq, int) or seq <= self._last_seq:
            return
        self._last_seq = seq
        for handler in list(self._handlers):
            res = handler(frame)
            if asyncio.iscoroutine(res):
                await res

    async def _ws_loop(self) -> None:
        attempt = 0
        headers = {"Authorization": f"Bearer {self.token}"} if self.token else {}
        while not self._stop:
            self._connected.clear()
            self._last_seq = 0
            connected_at: float | None = None
            try:
                async with websockets.connect(self.ws_url, additional_headers=headers) as ws:
                    self._ws = ws
                    first = json.loads(await ws.recv())
                    if first.get("type") != "meta.connected":
                        raise RuntimeError(f"Expected meta.connected, got {first.get('type')}")
                    connected_at = time.monotonic()
                    await self._dispatch_event(first)
                    self._connected.set()

                    async for raw in ws:
                        msg = json.loads(raw)
                        if "event_id" in msg and "type" in msg:
                            await self._dispatch_event(msg)
                            continue
                        if "echo" in msg:
                            fut = self._pending.get(str(msg["echo"]))
                            if fut and not fut.done():
                                fut.set_result(msg)
            except ConnectionClosed as exc:
                if exc.code in FATAL_CLOSE_CODES:
                    self._stop = True
                    break
            except asyncio.CancelledError:
                break
            except Exception:
                pass
            finally:
                self._connected.clear()
                self._ws = None
                if connected_at is not None and (time.monotonic() - connected_at) >= 10.0:
                    attempt = 0

            if self._stop:
                break
            base_delay = min(60.0, 1.0 * (2 ** attempt))
            jitter = base_delay * random.uniform(-0.2, 0.2)
            attempt += 1
            await asyncio.sleep(max(0.2, base_delay + jitter))
```

## 2. 端到端使用示例

```python
async def main() -> None:
    client = OneBlockClient(host="127.0.0.1", port=8765, token="<TOKEN>")

    async def on_evt(evt: dict[str, Any]) -> None:
        if evt["type"] in ("approval.requested", "approval.resolved"):
            print(evt["type"], "echo=", evt["data"].get("echo"), evt["data"])
        elif evt["type"] == "project.changed":
            print("changed:", evt["data"])

    client.on_event(on_evt)
    await client.start_ws()

    await client.call_http(
        "event.subscribe",
        params={"types": ["project.changed", "diff.ready", "vm.started"], "watch_variables": ["score"]},
    )

    ir_res = await client.call_http("script.get_ir", params={"sprite": "Hero"})
    base_sha = ir_res["data"]["sha256"]
    proposed = "@pos(0, 0)\n@event.when_green_flag() {\n  motion.move_steps(steps=~10);\n}\n"

    await client.call_http("diff.preview", params={"sprite": "Hero", "proposed_ir": proposed})
    apply_res = await client.call_http(
        "script.apply_ir",
        params={"sprite": "Hero", "ir": proposed, "base_sha256": base_sha, "create_checkpoint": True},
        idempotency_key=f"py-apply-{base_sha[:12]}",
    )
    print("apply status:", apply_res["status"], apply_res["retcode"])
    await client.close()

asyncio.run(main())
```
