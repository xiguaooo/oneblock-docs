# 一致性测试矩阵与校验脚本 (Conformance)

用于验收任意 OneBlock Protocol v1.0 宿主实现。运行前准备已打开测试工程的服务实例与两个令牌：全权限令牌（`read,write,execute,diff`）和仅含 `read` 的受限令牌。

## 1. 环境变量

```bash
export ONEBLOCK_HTTP_BASE="http://127.0.0.1:8765/oneblock/v1"
export ONEBLOCK_WS_URL="ws://127.0.0.1:8765/oneblock/v1/ws"
export ONEBLOCK_TOKEN="<read+write+execute+diff>"
export ONEBLOCK_READONLY_TOKEN="<read-only>"
export ONEBLOCK_SPRITE="Hero"
```

## 2. 测试矩阵（C-01 至 C-14）

| 用例 | 覆盖项 | 预期结果 |
| :--- | :--- | :--- |
| C-01 | WS 首帧 `meta.connected` | 第一帧 `type == "meta.connected"`，含 `implementation` 对象、`capabilities`、`heartbeat_interval_ms == 30000` |
| C-02 | 无令牌鉴权 | HTTP 返回 `retcode == 2001`（`UNAUTHORIZED`） |
| C-03 | Scope 隔离 | 用 `read` 令牌调用 `script.apply_ir` 返回 `2003`（`FORBIDDEN_SCOPE`） |
| C-04 | 回环 Origin 校验 | 非白名单 `Origin` 访问返回 `2006`（`ORIGIN_NOT_ALLOWED`） |
| C-05 | 幂等冲突 | 同一 `idempotency_key` 发送不同 `params`，第二次返回 `1007`（`IDEMPOTENCY_CONFLICT`） |
| C-06 | 动作不匹配 | URL 为 `/oneblock/v1/get_status` 但 body `action` 为 `project.get_meta`，返回 `1003`（`ACTION_MISMATCH`） |
| C-07 | 非法 JSON / 信封 | 损坏 JSON 返回 `1001`，缺失 `params` 返回 `1002` |
| C-08 | IR 语法错误 | `script.validate_ir` 传入语法损坏 IR 返回 `4001`（`IR_SYNTAX_ERROR`） |
| C-09 | 未知 opcode | `script.validate_ir` 传入未注册 opcode 返回 `4002`（`UNKNOWN_OPCODE`） |
| C-10 | 乐观锁冲突 | `script.apply_ir` 传入错误 `base_sha256` 返回 `5002`（`VERSION_CONFLICT`） |
| C-11 | `diff.preview` → `apply` → `rollback` | 预览返回 `base_checkpoint`/`added`/`deleted`/`modified`；回滚后 `sha256` 与原始一致 |
| C-12 | `event.subscribe` | 传入 `types` 与 `watch_variables` 返回 `ok` 或 `async`（`retcode` 为 `0` 或 `1`） |
| C-13 | `echo` 类型保真 | 字符串 `"str-42"` 回显为 `str`，整数 `42` 回显为 `int` |
| C-14 | `vm.start` / `vm.stop` | 接受 `turbo_mode`，返回 `0` 或 `1` |

## 3. 可运行校验脚本（pytest + httpx + websockets）

保存为 `test_oneblock_conformance.py`，运行 `pytest -v test_oneblock_conformance.py`：

```python
import json
import os
import uuid
import pytest
import httpx
import websockets

HTTP_BASE = os.getenv("ONEBLOCK_HTTP_BASE", "http://127.0.0.1:8765/oneblock/v1").rstrip("/")
WS_URL = os.getenv("ONEBLOCK_WS_URL", "ws://127.0.0.1:8765/oneblock/v1/ws")
TOKEN = os.getenv("ONEBLOCK_TOKEN", "")
READONLY_TOKEN = os.getenv("ONEBLOCK_READONLY_TOKEN", "")
SPRITE = os.getenv("ONEBLOCK_SPRITE", "Hero")


def auth_headers(token: str | None = None, extra: dict | None = None) -> dict:
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if extra:
        headers.update(extra)
    return headers


def post_action(
    client: httpx.Client,
    action: str,
    params: dict | None = None,
    echo: str | int = "test",
    token: str | None = TOKEN,
    idempotency_key: str | None = None,
    url_action: str | None = None,
    extra_headers: dict | None = None,
) -> dict:
    body: dict = {"action": action, "params": params or {}, "echo": echo}
    if idempotency_key is not None:
        body["idempotency_key"] = idempotency_key
    target = url_action or action
    resp = client.post(
        f"{HTTP_BASE}/{target}",
        headers=auth_headers(token, extra_headers),
        content=json.dumps(body),
    )
    return resp.json()


@pytest.fixture(scope="module")
def http() -> httpx.Client:
    with httpx.Client(timeout=15.0) as client:
        yield client


@pytest.mark.asyncio
async def test_c01_ws_meta_connected():
    headers = {"Authorization": f"Bearer {TOKEN}"} if TOKEN else {}
    async with websockets.connect(WS_URL, additional_headers=headers) as ws:
        frame = json.loads(await ws.recv())
        assert frame["type"] == "meta.connected"
        assert isinstance(frame["seq"], int)
        data = frame["data"]
        assert isinstance(data.get("implementation"), dict)
        assert isinstance(data.get("capabilities"), list)
        assert data.get("heartbeat_interval_ms") == 30000


def test_c02_unauthorized(http: httpx.Client):
    res = post_action(http, "get_status", token=None)
    assert res["status"] == "failed" and res["retcode"] == 2001


def test_c03_forbidden_scope(http: httpx.Client):
    if not READONLY_TOKEN:
        pytest.skip("未设置 ONEBLOCK_READONLY_TOKEN")
    res = post_action(
        http,
        "script.apply_ir",
        params={"sprite": SPRITE, "ir": "", "base_sha256": "0" * 64, "create_checkpoint": False},
        token=READONLY_TOKEN,
    )
    assert res["status"] == "failed" and res["retcode"] == 2003


def test_c04_origin_not_allowed(http: httpx.Client):
    res = post_action(http, "get_status", extra_headers={"Origin": "https://evil.example.invalid"})
    assert res["status"] == "failed" and res["retcode"] == 2006


def test_c05_idempotency_conflict(http: httpx.Client):
    key = f"idem-{uuid.uuid4().hex}"
    r1 = post_action(http, "project.get_meta", params={}, idempotency_key=key)
    assert r1["retcode"] in (0, 1)
    r2 = post_action(http, "project.get_meta", params={"extra": True}, idempotency_key=key)
    assert r2["status"] == "failed" and r2["retcode"] == 1007


def test_c06_action_mismatch(http: httpx.Client):
    res = post_action(http, "project.get_meta", url_action="get_status")
    assert res["status"] == "failed" and res["retcode"] == 1003


def test_c07_invalid_json_and_envelope(http: httpx.Client):
    bad_json = http.post(f"{HTTP_BASE}/get_status", headers=auth_headers(TOKEN), content="{broken")
    assert bad_json.json()["retcode"] == 1001
    bad_env = http.post(f"{HTTP_BASE}/get_status", headers=auth_headers(TOKEN), content=json.dumps({"action": "get_status"}))
    assert bad_env.json()["retcode"] == 1002


def test_c08_ir_syntax_error(http: httpx.Client):
    res = post_action(http, "script.validate_ir", params={"sprite": SPRITE, "ir": "@event.when_green_flag( {"})
    assert res["status"] == "failed" and res["retcode"] == 4001


def test_c09_unknown_opcode(http: httpx.Client):
    ir = "@event.when_green_flag() {\n  unknown_cat.nonexistent_op();\n}\n"
    res = post_action(http, "script.validate_ir", params={"sprite": SPRITE, "ir": ir})
    assert res["status"] == "failed" and res["retcode"] == 4002


def test_c10_version_conflict(http: httpx.Client):
    current = post_action(http, "script.get_ir", params={"sprite": SPRITE})
    assert current["retcode"] == 0
    res = post_action(
        http,
        "script.apply_ir",
        params={"sprite": SPRITE, "ir": current["data"]["ir"], "base_sha256": "deadbeef" * 8, "create_checkpoint": False},
    )
    assert res["status"] == "failed" and res["retcode"] == 5002


def test_c11_diff_apply_rollback_cycle(http: httpx.Client):
    origin = post_action(http, "script.get_ir", params={"sprite": SPRITE})
    orig_ir, orig_sha = origin["data"]["ir"], origin["data"]["sha256"]

    ckpt = post_action(http, "checkpoint.create", params={"label": "conformance"})
    ckpt_id = ckpt["data"]["checkpoint_id"]

    proposed_ir = "@pos(0, 0)\n@event.when_green_flag() {\n  motion.move_steps(steps=~15);\n}\n"
    diff = post_action(http, "diff.preview", params={"sprite": SPRITE, "proposed_ir": proposed_ir})
    assert diff["retcode"] == 0
    for field in ("base_checkpoint", "added", "deleted", "modified"):
        assert field in diff["data"]

    applied = post_action(
        http,
        "script.apply_ir",
        params={"sprite": SPRITE, "ir": proposed_ir, "base_sha256": orig_sha, "create_checkpoint": False},
    )
    assert applied["retcode"] in (0, 1)

    rb = post_action(http, "checkpoint.rollback", params={"checkpoint_id": ckpt_id})
    assert rb["retcode"] == 0
    after = post_action(http, "script.get_ir", params={"sprite": SPRITE})
    assert after["data"]["sha256"] == orig_sha


def test_c12_event_subscribe(http: httpx.Client):
    res = post_action(
        http,
        "event.subscribe",
        params={"types": ["project.changed", "vm.started", "vm.stopped"], "watch_variables": ["score"]},
    )
    assert res["status"] in ("ok", "async") and res["retcode"] in (0, 1)


def test_c13_echo_type_preservation(http: httpx.Client):
    r_str = post_action(http, "get_status", echo="str-42")
    assert r_str["echo"] == "str-42" and isinstance(r_str["echo"], str)
    r_int = post_action(http, "get_status", echo=42)
    assert r_int["echo"] == 42 and type(r_int["echo"]) is int


def test_c14_vm_start_stop(http: httpx.Client):
    assert post_action(http, "vm.start", params={"turbo_mode": True})["retcode"] in (0, 1)
    assert post_action(http, "vm.stop", params={})["retcode"] in (0, 1)
```
