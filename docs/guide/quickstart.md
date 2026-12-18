# 五分钟快速开始

本指南带你使用最基础的命令行与 WebSocket 工具连接本地 OneBlock 网关，帮助你快速完成首次状态查询、心跳监听与 Scratch-IR 脚本写入验证。

## 准备工作清单

在发起第一个协议请求前，请确认本地环境满足以下基本条件，以避免因连接地址或鉴权缺失导致测试中断。

- 已启动一个兼容 OneBlock `/oneblock/v1` 协议的本地实现端（例如支持 OneBlock 网关的桌面编辑器或本地无头运行时服务）。
- 已确认本地网关监听地址与端口。本文示例默认使用 `http://127.0.0.1:8787/oneblock/v1`（HTTP）与 `ws://127.0.0.1:8787/oneblock/v1/ws`（WebSocket）。
- 已从实现端设置面板或启动日志中获取有效的会话令牌（例如环境变量 `ONEBLOCK_TOKEN`）。有关令牌生成与权限级别，请参阅 [身份验证与权限](/spec/authentication)。
- 本地已安装 `curl`（用于 HTTP 测试）以及任意一款 WebSocket 命令行工具（如 `wscat`、`websocat`）或 Python 3 / Node.js 环境。
- 工作区内已打开一个包含默认角色（示例中使用 `Cat`）的测试工程，便于安全演练写入与差异预览。

在终端中可以先导出环境变量，方便后续命令复用：

```bash
export ONEBLOCK_HTTP="http://127.0.0.1:8787/oneblock/v1"
export ONEBLOCK_WS="ws://127.0.0.1:8787/oneblock/v1/ws"
export ONEBLOCK_TOKEN="ob_sess_example_replace_with_real_token"
```

## 连接本地网关的三种方式概览

OneBlock 协议支持多种接入方式，你可以根据当前任务对实时性与双向交互的需求选择合适入口。

| 连接方式 | 默认端点示例 | 适用场景 | 鉴权传递方式 |
| --- | --- | --- | --- |
| HTTP API | `POST /oneblock/v1/action` | 单次状态查询、脚本导出、批处理评测、CI 检查 | 请求头 `Authorization: Bearer <token>` |
| 正向 WebSocket | `ws://127.0.0.1:8787/oneblock/v1/ws` | AI 智能体持续对话、监听心跳与画布变更、接收差异确认事件 | 握手请求头 `Authorization: Bearer <token>` 或查询参数 |
| 反向 WebSocket | 由应用端监听，网关主动连入 | 多工作区统一调度或集中式代理服务场景 | 连接建立时校验共享令牌与来源标识 |

完整的连接握手与重连策略说明请参阅 [传输层与通信规范](/spec/transport)。

## 第一步：使用 curl 查询状态与读取工程

HTTP 接口适合在接入初期快速确认网关是否正常运行，并读取当前打开工作区的基础结构信息。

### 查询网关健康状态与能力列表

执行以下命令调用 `system.get_status` 指令，确认协议版本与当前实现端支持的能力：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/action" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "system.get_status",
    "params": {},
    "echo": "req-status-001"
  }'
```

网关正常响应时，会返回类似以下的 JSON 结构：

```json
{
  "status": "ok",
  "retcode": 0,
  "echo": "req-status-001",
  "data": {
    "protocol": "oneblock/v1",
    "implementation": "desktop-runtime",
    "ready": true,
    "workspace_open": true,
    "capabilities": [
      "scratch_ir",
      "visual_diff",
      "checkpoint",
      "ghost_blocks"
    ]
  }
}
```

### 读取当前工程元数据与角色列表

确认网关就绪后，调用 `project.get_info` 获取工作区工程名称、角色列表与舞台信息：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/action" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "project.get_info",
    "params": {
      "include_variables": true
    },
    "echo": "req-project-001"
  }'
```

示例响应如下：

```json
{
  "status": "ok",
  "retcode": 0,
  "echo": "req-project-001",
  "data": {
    "project_name": "DemoJumpGame",
    "format": "deconstructed-git-v1",
    "stage": {
      "name": "Stage",
      "costumes_count": 1,
      "sounds_count": 1
    },
    "sprites": [
      {
        "name": "Cat",
        "path": "sprites/Cat/code.scratchdsl",
        "block_count": 12
      }
    ]
  }
}
```

如果响应中的 `status` 为 `failed`，请根据 `retcode` 与 `message` 字段前往 [错误码与异常处理](/spec/errors) 核对原因。

## 第二步：建立 WebSocket 连接并接收心跳事件

WebSocket 连接可以让你持续接收来自实现端的生命周期通知与工程事件，非常适合构建交互式智能体或实时监控工具。

使用 `websocat` 建立带鉴权请求头的连接（若使用 `wscat`，参数语法为 `wscat -c "$ONEBLOCK_WS" -H "Authorization: Bearer $ONEBLOCK_TOKEN"`）：

```bash
websocat -H="Authorization: Bearer $ONEBLOCK_TOKEN" "$ONEBLOCK_WS"
```

连接成功后，网关会主动推送连接就绪事件，并在设定的心跳间隔内持续发送 `meta.heartbeat` 事件：

```json
{
  "type": "event",
  "event": "meta.lifecycle.connected",
  "timestamp": 1797588800,
  "data": {
    "protocol": "oneblock/v1",
    "session_role": "editor_write"
  }
}
```

```json
{
  "type": "event",
  "event": "meta.heartbeat",
  "timestamp": 1797588815,
  "data": {
    "interval_ms": 15000,
    "workspace_open": true,
    "ready": true
  }
}
```

看到 `meta.heartbeat` 正常到达，说明长连接通道、鉴权校验与事件总线均已工作正常。

## 第三步：写入 Scratch-IR 脚本并查看差异预览

向角色写入 Scratch-IR 脚本可以让你以安全可控的方式更新积木逻辑，并在正式覆盖前通过视觉差异预览确认变更内容。

以下示例调用 `sprite.apply_ir`，在 `Cat` 角色中写入一段带有 `@pos` 坐标和 `@note` 注释的脚本，并将 `preview_only` 设为 `true` 以先获取差异预览：

```bash
curl -sS -X POST "$ONEBLOCK_HTTP/action" \
  -H "Authorization: Bearer $ONEBLOCK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "action": "sprite.apply_ir",
    "params": {
      "sprite_name": "Cat",
      "create_checkpoint": true,
      "preview_only": true,
      "source_ir": "@pos(120, 80)\n@note(\"点击绿旗后向右移动并打招呼\")\nwhen flag_clicked:\n    move_steps(10)\n    say_for_secs(\"你好，OneBlock\", 2)\n"
    },
    "echo": "req-ir-preview-001"
  }'
```

网关会先完成 opcode 白名单校验与差异计算，返回快照 ID 与结构化 Diff 摘要：

```json
{
  "status": "ok",
  "retcode": 0,
  "echo": "req-ir-preview-001",
  "data": {
    "applied": false,
    "preview_only": true,
    "checkpoint_id": "chk_20261218_001",
    "target_path": "sprites/Cat/code.scratchdsl",
    "diff_summary": {
      "added": 3,
      "removed": 0,
      "modified": 0
    },
    "changes": [
      {
        "kind": "added",
        "opcode": "event_whenflagclicked",
        "label": "当绿旗被点击"
      },
      {
        "kind": "added",
        "opcode": "motion_movesteps",
        "label": "移动 10 步"
      },
      {
        "kind": "added",
        "opcode": "looks_sayforsecs",
        "label": "说 你好，OneBlock 2 秒"
      }
    ]
  }
}
```

在编辑器界面确认预览结果（新增积木通常以绿色高亮显示）符合预期后，将 `preview_only` 改为 `false` 再次发送请求即可正式写入。若需撤销该次写入，可依据 `checkpoint_id` 调用回滚指令。

## 验证与常见启动问题排查

下表整理了首次联调时最常遇到的五类问题及其快速排查方向，帮助你迅速定位连接或写入失败的原因。

| 现象或错误提示 | 可能原因 | 建议排查步骤 |
| --- | --- | --- |
| 连接被拒绝（Connection refused） | 本地网关未启动，或端口配置不一致 | 确认实现端已开启 OneBlock 网关开关，核对监听地址与端口 |
| HTTP 401 或鉴权失败 | 会话令牌缺失、过期或粘贴时包含多余空格 | 重新从实现端复制 `ONEBLOCK_TOKEN`，检查 `Authorization: Bearer ` 格式 |
| HTTP 403 权限不足 | 当前令牌为只读权限，尝试执行 `sprite.apply_ir` | 使用具备写入权限的会话令牌，或仅执行只读查询指令 |
| WebSocket 连接建立后立即断开 | 握手阶段未携带令牌，或未响应协议心跳策略 | 在握手请求头中补充令牌，并检查实现端允许的来源限制 |
| Scratch-IR 编译校验失败 | 脚本中使用了不在白名单内的 opcode 或缩进语法错误 | 检查响应中的具体行号与错误码，对照 [通用数据类型](/spec/data-types) 修正脚本 |

## 下一步阅读

- 深入了解工作区解构目录、opcode 白名单、快照与幽灵积木：阅读 [核心概念说明](/guide/concepts)。
- 使用正式 SDK 或脚本语言接入：查看 [Python 接入示例](/dev/examples-python) 与 [Node.js 接入示例](/dev/examples-node)。
- 查看全部标准指令与事件定义：浏览 [控制指令（Actions）](/spec/actions) 与 [事件推送（Events）](/spec/events)。
