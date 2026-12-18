# Node.js 与 TypeScript 接入示例

本文档提供基于 Node.js 与 TypeScript 的 OneBlock 开放协议接入示例，帮助你利用静态类型约束构建可靠的前端工具、CLI 脚本或后台服务。

## 环境准备

环境准备阶段用于配置 Node.js 运行时与 TypeScript 编译环境，帮助你获得完整的类型提示与原生 `fetch` 支持。

推荐使用 Node.js 18 或更高版本（自带全局 `fetch` 与 `crypto.randomUUID()`），并通过 `ws` 包建立 WebSocket 连接。在项目目录执行：

```bash
npm init -y
npm install ws
npm install -D typescript tsx @types/node @types/ws
npx tsc --init --target ES2022 --module NodeNext --moduleResolution NodeNext --strict
```

请通过环境变量注入服务地址与令牌，避免将密钥写入源码文件：

```bash
export ONEBLOCK_HTTP_BASE="http://127.0.0.1:8787/oneblock/v1"
export ONEBLOCK_WS_URL="ws://127.0.0.1:8787/oneblock/v1/ws"
export ONEBLOCK_TOKEN="ob_live_example_token_replace_with_yours"
```

关于连接握手与令牌范围的完整定义，请参阅 [传输层规范](/spec/transport) 与 [鉴权与权限](/spec/authentication)。

## 协议 TypeScript 类型声明

协议 TypeScript 类型声明用于描述请求信封、响应信封与事件载荷的数据结构，帮助你在编译期捕获字段拼写与类型不匹配问题。

将以下声明保存为 `src/types.ts`：

```typescript
/** 动作请求信封结构。 */
export interface Envelope<TParams extends Record<string, unknown> = Record<string, unknown>> {
  action: string;
  params: TParams;
  echo?: string;
}

/** 动作响应信封结构。 */
export interface ActionResponse<TData = unknown> {
  status: "ok" | "failed";
  retcode: number;
  message: string;
  data: TData;
  echo?: string | null;
}

/** 服务端推送事件的基础结构。 */
export interface OneBlockEvent<TData = unknown> {
  type: "event";
  event: string;
  seq: number;
  timestamp: string;
  data: TData;
}

export interface SpriteSummary {
  name: string;
  is_stage: boolean;
  block_count: number;
}

export interface ProjectMeta {
  project_name: string;
  format_version: string;
  sprites: SpriteSummary[];
}

export interface SpriteIRResult {
  sprite: string;
  ir: string;
  checksum: string;
}

export interface DiffSummary {
  added: number;
  removed: number;
  modified: number;
}

export interface DiffPreviewResult {
  diff_id: string;
  sprite: string;
  summary: DiffSummary;
  hunks: Array<{
    kind: "add" | "remove" | "modify";
    path: string;
    detail: string;
  }>;
}

export interface SnapshotResult {
  snapshot_id: string;
  label: string;
  created_at: string;
}

/** 封装协议层返回码异常。 */
export class OneBlockProtocolError extends Error {
  constructor(
    public readonly retcode: number,
    message: string,
    public readonly echo?: string | null,
    public readonly details?: unknown
  ) {
    super(`[${retcode}] ${message}`);
    this.name = "OneBlockProtocolError";
  }
}
```

更多字段定义与 Scratch-IR 规范请参阅 [数据类型与 Scratch-IR](/spec/data-types) 与 [错误码参考](/spec/errors)。

## HTTP 轻量调用辅助函数

HTTP 轻量调用辅助函数用于快速执行单次动作请求，帮助你以极少的代码完成状态查询、快照创建或配置读取。

将以下辅助函数保存为 `src/httpClient.ts`：

```typescript
import {
  ActionResponse,
  Envelope,
  OneBlockProtocolError,
} from "./types.js";

export interface HttpClientOptions {
  baseUrl: string;
  token: string;
  timeoutMs?: number;
}

export async function callOneBlockAction<
  TData = unknown,
  TParams extends Record<string, unknown> = Record<string, unknown>
>(
  options: HttpClientOptions,
  action: string,
  params: TParams,
  echo?: string
): Promise<ActionResponse<TData>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 15_000);

  const envelope: Envelope<TParams> = {
    action,
    params,
    ...(echo ? { echo } : {}),
  };

  try {
    const endpoint = `${options.baseUrl.replace(/\/$/, "")}/actions/${encodeURIComponent(action)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(envelope),
      signal: controller.signal,
    });

    if (response.status === 401) {
      throw new OneBlockProtocolError(1001, "访问令牌无效或已过期", echo);
    }
    if (response.status === 403) {
      throw new OneBlockProtocolError(1002, "当前令牌无权执行此动作", echo);
    }
    if (!response.ok) {
      throw new OneBlockProtocolError(5000, `HTTP 请求失败: ${response.status}`, echo);
    }

    const body = (await response.json()) as ActionResponse<TData>;
    if (body.status !== "ok" || body.retcode !== 0) {
      throw new OneBlockProtocolError(body.retcode, body.message, body.echo, body.data);
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}
```

## WebSocket 客户端类

WebSocket 客户端类用于在单一长连接上支持并发动作调用与实时事件订阅，帮助你自动完成请求超时控制、`echo` 响应匹配与断线指数退避重连。

将以下实现保存为 `src/wsClient.ts`：

```typescript
import crypto from "node:crypto";
import WebSocket from "ws";
import {
  ActionResponse,
  OneBlockEvent,
  OneBlockProtocolError,
} from "./types.js";

type EventListener = (event: OneBlockEvent) => void;

interface PendingRequest {
  resolve: (value: ActionResponse<unknown>) => void;
  reject: (reason?: unknown) => void;
  timer: NodeJS.Timeout;
}

export interface WSClientOptions {
  wsUrl: string;
  token: string;
  requestTimeoutMs?: number;
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
}

export class OneBlockWSClient {
  private socket: WebSocket | null = null;
  private readonly pending = new Map<string, PendingRequest>();
  private readonly listeners = new Map<string, Set<EventListener>>();
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private closedByUser = false;
  private lastSeq: number | null = null;

  constructor(private readonly options: WSClientOptions) {}

  on(eventName: string, listener: EventListener): () => void {
    const group = this.listeners.get(eventName) ?? new Set<EventListener>();
    group.add(listener);
    this.listeners.set(eventName, group);
    return () => group.delete(listener);
  }

  connect(): Promise<void> {
    this.closedByUser = false;
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.options.wsUrl, {
        headers: {
          Authorization: `Bearer ${this.options.token}`,
        },
      });
      this.socket = ws;

      let settled = false;
      ws.once("open", () => {
        this.reconnectAttempts = 0;
        settled = true;
        resolve();
      });

      ws.once("error", (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      });

      ws.on("message", (raw) => {
        this.handleRawMessage(raw.toString("utf8"));
      });

      ws.on("close", () => {
        this.socket = null;
        this.rejectAllPending(new Error("WebSocket 连接已断开"));
        if (!this.closedByUser) {
          this.scheduleReconnect();
        }
      });
    });
  }

  close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.socket?.close();
    this.socket = null;
    this.rejectAllPending(new Error("客户端已主动关闭"));
  }

  call<
    TData = unknown,
    TParams extends Record<string, unknown> = Record<string, unknown>
  >(
    action: string,
    params: TParams,
    timeoutMs?: number
  ): Promise<ActionResponse<TData>> {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("WebSocket 尚未连接"));
    }

    const echo = crypto.randomUUID();
    const limit = timeoutMs ?? this.options.requestTimeoutMs ?? 15_000;

    return new Promise<ActionResponse<TData>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(echo);
        reject(new Error(`动作 ${action} 等待响应超时 (${limit}ms)`));
      }, limit);

      this.pending.set(echo, {
        resolve: resolve as (value: ActionResponse<unknown>) => void,
        reject,
        timer,
      });

      this.socket?.send(
        JSON.stringify({ action, params, echo }),
        (err) => {
          if (err) {
            clearTimeout(timer);
            this.pending.delete(echo);
            reject(err);
          }
        }
      );
    });
  }

  private scheduleReconnect(): void {
    const base = this.options.baseReconnectDelayMs ?? 1_000;
    const max = this.options.maxReconnectDelayMs ?? 20_000;
    const delay = Math.min(base * 2 ** this.reconnectAttempts, max);
    this.reconnectAttempts += 1;

    this.reconnectTimer = setTimeout(() => {
      void this.connect().catch(() => {
        // 下一次重连将由 close 事件继续调度
      });
    }, delay);
  }

  private handleRawMessage(text: string): void {
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return;
    }

    if (parsed.type === "event") {
      const event = parsed as unknown as OneBlockEvent;
      if (this.lastSeq !== null && event.seq !== this.lastSeq + 1) {
        console.warn(`事件 seq 不连续: 上次=${this.lastSeq}, 当前=${event.seq}`);
      }
      this.lastSeq = event.seq;
      const group = this.listeners.get(event.event);
      if (group) {
        for (const listener of group) {
          listener(event);
        }
      }
      return;
    }

    const echo = parsed.echo;
    if (typeof echo !== "string") {
      return;
    }
    const pending = this.pending.get(echo);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timer);
    this.pending.delete(echo);

    const response = parsed as unknown as ActionResponse<unknown>;
    if (response.status !== "ok" || response.retcode !== 0) {
      pending.reject(
        new OneBlockProtocolError(response.retcode, response.message, response.echo, response.data)
      );
      return;
    }
    pending.resolve(response);
  }

  private rejectAllPending(error: Error): void {
    for (const [echo, req] of this.pending.entries()) {
      clearTimeout(req.timer);
      req.reject(error);
      this.pending.delete(echo);
    }
  }
}
```

## 实战流程示例

实战流程示例演示如何批量检查所有角色的 Scratch-IR 脚本，在发现待处理项时生成差异预览并在用户确认后安全提交修改。

将以下脚本保存为 `src/batchInspect.ts` 并使用 `npx tsx src/batchInspect.ts` 运行：

```typescript
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { callOneBlockAction } from "./httpClient.js";
import { OneBlockWSClient } from "./wsClient.js";
import {
  DiffPreviewResult,
  ProjectMeta,
  SnapshotResult,
  SpriteIRResult,
} from "./types.js";

async function main(): Promise<void> {
  const httpOptions = {
    baseUrl: process.env.ONEBLOCK_HTTP_BASE ?? "http://127.0.0.1:8787/oneblock/v1",
    token: process.env.ONEBLOCK_TOKEN ?? "",
  };
  const wsUrl = process.env.ONEBLOCK_WS_URL ?? "ws://127.0.0.1:8787/oneblock/v1/ws";

  // 1. 拉取工程元信息
  const metaResp = await callOneBlockAction<ProjectMeta>(httpOptions, "get_project_meta", {});
  const sprites = metaResp.data.sprites;
  console.log(`工程「${metaResp.data.project_name}」共有 ${sprites.length} 个对象`);

  // 2. 建立 WebSocket 并发读取所有角色 Scratch-IR
  const ws = new OneBlockWSClient({ wsUrl, token: httpOptions.token });
  ws.on("diff.previewed", (event) => {
    console.log(`[事件] 已生成差异预览，seq=${event.seq}`);
  });
  await ws.connect();

  const rl = readline.createInterface({ input, output });
  try {
    const irResults = await Promise.all(
      sprites.map((sprite) =>
        ws.call<SpriteIRResult>("get_sprite_ir", { sprite: sprite.name })
      )
    );

    const candidates = irResults.filter((item) => !item.data.ir.includes("@note checked"));
    if (candidates.length === 0) {
      console.log("所有角色均已完成检查，无需变更。");
      return;
    }

    // 3. 批量修改前统一创建快照
    const snap = await ws.call<SnapshotResult>("create_snapshot", {
      label: `batch-check-${Date.now()}`,
    });
    console.log(`已创建回滚快照: ${snap.data.snapshot_id}`);

    // 4. 逐个生成差异预览并等待用户确认
    for (const item of candidates) {
      const target = item.data.sprite;
      const newIr = `${item.data.ir}\n# @note checked`;

      const preview = await ws.call<DiffPreviewResult>("preview_diff", {
        sprite: target,
        new_ir: newIr,
      });
      const { added, removed, modified } = preview.data.summary;
      console.log(
        `对象「${target}」差异: +${added} -${removed} ~${modified} (diff_id=${preview.data.diff_id})`
      );

      const answer = await rl.question("是否应用此修改？(y/N): ");
      if (answer.trim().toLowerCase() === "y") {
        await ws.call("apply_patch", {
          sprite: target,
          new_ir: newIr,
          base_snapshot_id: snap.data.snapshot_id,
          diff_id: preview.data.diff_id,
        });
        console.log(`已应用到「${target}」。`);
      } else {
        console.log(`已跳过「${target}」。`);
      }
    }
  } finally {
    rl.close();
    ws.close();
  }
}

void main();
```

如需查阅完整事件清单或更多动作定义，请参阅 [事件模型](/spec/events) 与 [动作接口参考](/spec/actions)。

## 常见类型与异步问题说明

常见类型与异步问题说明总结了 TypeScript 与 Node.js 接入时的典型陷阱，帮助你保持代码健壮且易于维护。

### 泛型响应数据未做运行期校验

TypeScript 泛型仅在编译期生效，无法阻止旧版或自定义实现端返回缺少字段的对象。对于关键动作（如 `apply_patch` 与 `rollback_snapshot`），建议在使用前对核心字段（例如 `snapshot_id`、`retcode`）做基础非空判断或结合 Schema 校验库检查。

### 并发重连导致多个 socket 并存

当网络抖动频繁触发 `close` 事件时，若未清理上一轮 `reconnectTimer`，可能产生多个并存的 WebSocket 实例。请确保在 `close()` 与每次调度前都检查并清理旧定时器，同时在 `closedByUser` 为 `true` 时停止重连。

### 忽略 `Promise` 拒绝引发进程退出

在 Node.js 18+ 中，未捕获的 `Promise` 拒绝会直接导致进程终止。调用 `ws.call()` 时应始终使用 `try / catch` 或在 `Promise.allSettled()` 中统一处理单个角色的失败结果。
