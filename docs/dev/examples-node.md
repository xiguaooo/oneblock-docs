# Node.js / TypeScript SDK 接入示例

依赖要求：Node.js 20+（内置 `fetch` 与 `AbortController`），`ws>=8.18`。

```bash
npm install ws
npm install -D @types/ws typescript
```

## 1. TypeScript 客户端实现

`OneBlockClient` 严格遵循五项客户端契约：
1. 类型定义显式包含 `status: "ok" | "async" | "failed"`，`retcode === 1` 不抛异常。
2. `connect()` 门控在首帧 `meta.connected` 到达之后，每次重连重置 `lastSeq = 0`。
3. 事件分发前严格丢弃 `seq <= lastSeq` 的重复帧。
4. 以 `String(echo)` 作为 Map 键，完整支持 `string | number` 两种 `echo`。
5. 退避重连：base `1s`、max `60s`、`±20%` 抖动、稳定 `10s` 后重置计数，收到 `4001` / `4002` / `4003` 立即停止。

```ts
import WebSocket from "ws";

export type EchoId = string | number;

export interface OneBlockResponse<T = Record<string, unknown>> {
  status: "ok" | "async" | "failed";
  retcode: number;
  data: T | null;
  message: string;
  echo: EchoId;
}

export interface OneBlockEvent<T = Record<string, unknown>> {
  event_id: string;
  seq: number;
  time: string;
  type: string;
  data: T;
}

const FATAL_CLOSE_CODES = new Set([4001, 4002, 4003]);

export class OneBlockError extends Error {
  constructor(
    public readonly retcode: number,
    message: string,
    public readonly envelope: OneBlockResponse<unknown>,
  ) {
    super(`[${retcode}] ${message}`);
  }
}

export class OneBlockClient {
  private readonly httpBase: string;
  private readonly wsUrl: string;
  private readonly token: string;

  private ws: WebSocket | null = null;
  private stopped = false;
  private attempt = 0;
  private lastSeq = 0;
  private seqEcho = 0;

  private readonly pending = new Map<string, (env: OneBlockResponse<any>) => void>();
  private readonly handlers = new Set<(evt: OneBlockEvent) => void>();

  constructor(options?: { host?: string; port?: number; token?: string }) {
    const host = options?.host ?? "127.0.0.1";
    const port = options?.port ?? 8765;
    this.httpBase = `http://${host}:${port}/oneblock/v1`;
    this.wsUrl = `ws://${host}:${port}/oneblock/v1/ws`;
    this.token = options?.token ?? "";
  }

  onEvent(handler: (evt: OneBlockEvent) => void): () => void {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  private nextEcho(): number {
    this.seqEcho += 1;
    return this.seqEcho;
  }

  async callHttp<T = Record<string, unknown>>(
    action: string,
    params: Record<string, unknown> = {},
    opts?: { echo?: EchoId; idempotencyKey?: string; signal?: AbortSignal },
  ): Promise<OneBlockResponse<T>> {
    const payload: Record<string, unknown> = {
      action,
      params,
      echo: opts?.echo ?? this.nextEcho(),
    };
    if (opts?.idempotencyKey) payload.idempotency_key = opts.idempotencyKey;

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    // 点号必须原样保留在路径中，禁止使用 encodeURIComponent(action)
    const res = await fetch(`${this.httpBase}/${action}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: opts?.signal,
    });
    const env = (await res.json()) as OneBlockResponse<T>;
    if ((env.status === "ok" || env.status === "async") && (env.retcode === 0 || env.retcode === 1)) {
      return env;
    }
    throw new OneBlockError(env.retcode, env.message, env);
  }

  connect(): Promise<OneBlockEvent> {
    this.stopped = false;
    return new Promise((resolve, reject) => {
      this.openSocket(resolve, reject);
    });
  }

  close(): void {
    this.stopped = true;
    this.ws?.close(1000, "client close");
    this.ws = null;
  }

  private dispatchEvent(evt: OneBlockEvent): void {
    if (typeof evt.seq !== "number" || evt.seq <= this.lastSeq) return;
    this.lastSeq = evt.seq;
    for (const fn of this.handlers) fn(evt);
  }

  private openSocket(
    onFirstConnected?: (evt: OneBlockEvent) => void,
    onFirstError?: (err: Error) => void,
  ): void {
    this.lastSeq = 0;
    let connectedAt: number | null = null;
    let gotFirstFrame = false;

    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const ws = new WebSocket(this.wsUrl, { headers });
    this.ws = ws;

    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString("utf8"));
      if (!gotFirstFrame) {
        gotFirstFrame = true;
        if (msg.type !== "meta.connected") {
          const err = new Error(`Expected meta.connected, got ${msg.type}`);
          onFirstError?.(err);
          ws.close(1002);
          return;
        }
        connectedAt = Date.now();
        this.dispatchEvent(msg as OneBlockEvent);
        onFirstConnected?.(msg as OneBlockEvent);
        return;
      }

      if ("event_id" in msg && "type" in msg) {
        this.dispatchEvent(msg as OneBlockEvent);
        return;
      }
      if ("echo" in msg) {
        const key = String(msg.echo);
        const resolver = this.pending.get(key);
        if (resolver) {
          this.pending.delete(key);
          resolver(msg as OneBlockResponse<any>);
        }
      }
    });

    ws.on("close", (code) => {
      this.ws = null;
      if (connectedAt !== null && Date.now() - connectedAt >= 10_000) {
        this.attempt = 0;
      }
      if (this.stopped || FATAL_CLOSE_CODES.has(code)) {
        this.stopped = true;
        return;
      }
      const base = Math.min(60_000, 1000 * 2 ** this.attempt);
      const jitter = base * (Math.random() * 0.4 - 0.2);
      this.attempt += 1;
      setTimeout(() => this.openSocket(), Math.max(200, base + jitter));
    });
  }
}
```

## 2. Ghost Blocks 可取消调用示例

```ts
const client = new OneBlockClient({ host: "127.0.0.1", port: 8765, token: "<TOKEN>" });
await client.connect();

const controller = new AbortController();
setTimeout(() => controller.abort(), 300);

const ghost = await client.callHttp<{ ir_snippet: string }>(
  "completion.suggest_ghost",
  {
    sprite: "Hero",
    prefix_ir: "@event.when_green_flag() {\n  motion.move_steps(steps=~10);\n",
    suffix_ir: "}\n",
    max_blocks: 3,
  },
  { signal: controller.signal },
);
console.log(ghost.data?.ir_snippet);
```
