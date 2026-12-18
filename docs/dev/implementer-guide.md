# 实现端开发指南

本文档面向准备接入 OneBlock 开放协议网关的桌面 IDE、在线编辑器与自动化运行时开发团队，帮助你规划清晰的分层架构并保持与现有 Scratch 生态的兼容性。

## 适用对象与接入目标

本指南适用于需要在宿主产品中暴露 OneBlock 标准接口的实现端团队，帮助你明确最小可用边界与扩展原则。

典型接入方包括：

- 基于 Electron 或 Tauri 构建的桌面端 Scratch 集成开发环境。
- 面向教学、评测或协作场景的浏览器在线编辑器与云端运行时。
- 负责批量验证、自动构建或回归测试的无头（Headless）自动化运行时。

所有实现端均应遵循 [系统架构](/guide/architecture) 与 [传输层规范](/spec/transport) 中的统一信封与事件序号规则，确保外部客户端无需针对不同宿主编写分支逻辑。

## 推荐分层架构

推荐分层架构将网关实现拆分为五个职责单一的模块，帮助你降低协议变更成本并提升可测试性。

### 传输适配层

传输适配层负责监听 HTTP 与 WebSocket 连接、维护心跳与连接生命周期，帮助你把底层网络库差异隔离在协议核心之外。

该层只处理报文解析、大小限制、`echo` 原样透传与背压控制，不应直接操作 Scratch 工程对象或 UI 状态。建议为单条 WebSocket 报文设置合理的大小上限（例如 4 MiB），避免大体积工程数据造成内存突增。

### 鉴权与权限层

鉴权与权限层负责校验访问令牌、解析权限范围并拦截越权动作，帮助你保护用户工程与本机敏感能力。

最小权限模型建议至少区分以下四类范围：

- `project:read`：允许读取工程元信息、角色列表、Scratch-IR 与快照历史。
- `project:write`：允许创建快照、预览差异、应用补丁与执行回滚。
- `runtime:control`：允许启动、停止或查询运行时状态。
- `extension:grant`：仅限宿主内部用户确认后授予，外部令牌不得自行提升。

详细要求见 [鉴权与权限](/spec/authentication)。

### Action Router 分发层

Action Router 分发层负责将 `action` 名称路由到对应处理器，并统一执行参数校验与异常到 `retcode` 的映射，帮助你避免散落的错误响应格式。

分发流程应按固定顺序执行：

1. 校验请求信封是否包含合法的 `action` 字符串与对象类型的 `params`。
2. 检查目标动作是否存在，未注册时直接返回 `2002`。
3. 检查当前令牌是否满足该动作声明的权限范围，不足时返回 `1002`。
4. 按动作 Schema 校验必填参数与字段类型，不合法时返回 `2001`。
5. 执行处理器并捕获内部异常，映射为标准 `retcode` 与可读 `message` 后原样带回 `echo`。

### Scratch-IR 编解码层

Scratch-IR 编解码层负责在 `project.json` 与文本化中间表示之间执行双向无损转换，帮助 AI Agent 与开发者以可读、可审查的方式编辑积木脚本。

实现时必须满足以下约束：

- 完整保留 `@pos` 坐标与 `@note` 注释信息，避免写回后画布布局丢失。
- 强制校验 `opcode` 白名单，防止外部模型或脚本注入不存在的积木指令。
- 编解码失败时返回 `3002` 或 `3003` 及具体出错位置，不得部分写入半成品工程。

编解码器还应提供纯函数形式的校验接口，使 `preview_diff` 在不修改内存工程的前提下即可完成语法检查、白名单拦截与差异计算。

### 快照与 Diff 引擎层

快照与 Diff 引擎层负责在写入前创建可回滚快照并生成结构化差异，帮助你为所有自动化修改提供可审计的安全网。

差异结果应按对象（舞台或角色）与操作类型（新增、删除、修改）组织，供 IDE 渲染绿、红、黄三色视觉积木差异或供终端客户端提示确认。对于大型工程，建议将快照按内容哈希去重存储，避免频繁微调导致磁盘空间快速膨胀。

## Rust/Tauri 与 TypeScript 分工对照

Rust/Tauri 与 TypeScript 分工对照表用于协助混合栈桌面 IDE 决定各模块落点，帮助你兼顾原生性能与前端生态兼容。

| 分层模块 | Rust / Tauri 后端职责 | TypeScript / 前端职责 | 协作要点 |
| --- | --- | --- | --- |
| 传输适配层 | 托管本地 HTTP/WS 网关端口，管理并发连接与 TLS | 在非桌面 Web 场景下对接远程网关或本地 Worker | 统一使用 `/oneblock/v1` 信封与 `seq` 序号 |
| 鉴权与权限层 | 生成、轮换并安全存储本地令牌，执行请求拦截 | 展示权限确认弹窗与令牌管理界面 | 写令牌仅保存在受控后端，不暴露给公共页面 |
| Action Router | 执行参数校验、并发锁控制与动作调度 | 订阅事件并桥接需要操作画布或 VM 的指令 | 通过明确 IPC 消息传递请求与结果 |
| Scratch-IR 编解码 | 高性能解析、往返校验与白名单过滤 | 提供语法高亮、错误波浪线与编辑体验 | 共用同一份测试用例集以保证结果一致 |
| 快照与 Diff 引擎 | 管理解构目录读写、哈希计算与原子回滚 | 渲染可视化积木差异视图与回滚按钮 | 每次 `apply_patch` 必须绑定有效快照 ID |

对于纯 Web 或 Electron 团队，也可以先用 TypeScript 在独立子进程或主进程中完整实现上述五层，待工程规模增长后再逐步将编解码与 Diff 引擎迁移至原生模块。

## 与 TurboWarp JS `scratch-vm` 的协同边界

协同边界用于界定 OneBlock 网关与 TurboWarp JS `scratch-vm` 各自负责的能力范围，帮助你完整保留 `.sb3` 文件与现有社区扩展的兼容性。

推荐做法是保持 TurboWarp 的 `scratch-vm` 与 `scratch-render` 作为运行时与渲染核心，不要为了接入 OneBlock 而重写整个积木执行引擎。推荐的解构目录布局如下：

```text
my-scratch-project/
  project.meta.json
  sprites/
    Stage/
      sprite.json
      code.scratchdsl
    Cat/
      sprite.json
      code.scratchdsl
  assets/
    costumes/
    sounds/
```

在该布局下，实现端应遵守三项边界原则：

- 工程保存与加载：内部使用解构目录方便版本控制与增量 Diff，在导入导出边界处继续完整支持标准 `.sb3` 压缩包。
- 积木编辑器交互：对 `scratch-blocks` 采用非侵入式装饰器或扩展钩子挂载差异高亮与幽灵积木图层，避免直接分叉大量核心代码。
- 扩展权限边界：将 IDE 界面插件与 VM 积木扩展明确分离。对于需要访问原生能力或网络的未沙盒扩展，在加载前必须弹出显式用户确认对话框，由用户在本地决定是否授权。

## 幽灵积木快速通道

幽灵积木快速通道是专为行内积木补全设计的低延迟通路，帮助你绕过耗时的主 Agent 规划循环并支持随时取消未完成请求。

在桌面 IDE 中，用户在画布编辑时触发的补全请求与多步骤 Agent 任务具有截然不同的时延要求。快速通道的典型交互流程如下：

1. 客户端发起 `ghost_complete` 动作并携带局部上下文与光标附近积木摘要。
2. 实现端将该请求路由到快速通道，跳过多轮工具调用、完整快照创建与长时间推理。
3. 宿主在编辑器的独立 SVG 图层中渲染半透明幽灵积木预览，用户按 `Tab` 接受或按 `Esc` 取消。
4. 当用户在响应返回前继续编辑时，实现端应立即中断当前推理与渲染任务，丢弃过期结果。

前端触发快速通道时，可使用 `AbortController` 及时取消已过期的补全请求：

```typescript
let activeController: AbortController | null = null;

export async function requestGhostBlocks(
  endpoint: string,
  token: string,
  sprite: string,
  contextIr: string
): Promise<string | null> {
  // 取消上一次尚未返回的补全请求，避免旧结果覆盖新预览
  activeController?.abort();
  activeController = new AbortController();

  try {
    const response = await fetch(`${endpoint}/actions/ghost_complete`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "ghost_complete",
        params: { sprite, context_ir: contextIr },
      }),
      signal: activeController.signal,
    });
    if (!response.ok) {
      return null;
    }
    const body = (await response.json()) as {
      status: string;
      retcode: number;
      data?: { suggestion_ir?: string };
    };
    if (body.status !== "ok" || body.retcode !== 0) {
      return null;
    }
    return body.data?.suggestion_ir ?? null;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return null;
    }
    throw err;
  }
}
```

建议为幽灵积木快速通道设置独立的并发上限与较短超时阈值（例如 2 至 5 秒），防止慢请求阻塞主网关。

## 跨平台与国内网络部署注意点

跨平台与国内网络部署注意点用于指导团队在多操作系统与不同网络环境下安全交付 OneBlock 网关，帮助你避免凭证泄漏与连接抖动。

### 跨平台本地运行

桌面端实现应兼容 macOS、Windows 与 Linux 的路径分隔符、端口占用处理与文件编码（统一使用 UTF-8）。默认监听 `127.0.0.1` 回环地址，避免未经用户允许暴露到局域网；若默认端口被占用，应支持自动递增选择可用端口并同步写入运行状态文件。

### 云端同步与国内网络访问

当产品需要配套云端保存、远程中继或模板分发时，请遵守以下原则：

- 严禁将具备写入权限的令牌硬编码或托管在公共镜像、公共 CDN 或前端静态产物中。
- 优先选择国内可稳定访问的 Git 托管平台或可控的自建中继节点（例如位于香港或内地的合规中继服务），避免依赖在部分网络环境下波动较大的公共免费中继。
- 对于大体积资源（如媒体素材或 `.sb3` 包），建议采用两阶段签名链接下载，将鉴权控制与大文件传输分离。

完成实现端开发后，请继续使用 [一致性测试与调试](/dev/conformance) 中的用例清单验证协议行为是否符合标准。
