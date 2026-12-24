# JavaScript / TypeScript 互操作

本页定义 JavaScript / TypeScript 与 OneBlock 的互操作边界、语义差异与标准映射规则。

## 通道边界

- **双向无损通道**：通过 `/oneblock/v1` 直接操作 `code.scratchdsl`（含 `@pos` 与 `@raw("ext_opcode", {...});`）。JS/TS 仅作为客户端或宿主编解码器，往返不丢失积木结构。
- **受限子集导入（JS/TS -> IR）**：仅接受纯控制流（`if/else`、`for`、`while`）、基础运算、角色/全局标量变量、一维数组以及 `@event.when_green_flag` / `@event.when_broadcast_received` 风格入口。闭包捕获、原型链、`Proxy`、正则、DOM/Node 原生 I/O 与 `async/await` 均超出无损子集，导入时按规则降级或拒绝。

## 关键语义差异

| 语义项 | Scratch / `code.scratchdsl` | JavaScript / TypeScript | 处理方式 |
| :--- | :--- | :--- | :--- |
| 取模 `operator_mod` | 向下取整取模（floored modulo） | `%` 为向零截断余数 | **负数结果不同**（JS `-1 % 5 === -1`，Scratch 为 `4`），必须改写为 `((a % b) + b) % b` |
| `while (cond)` 循环 | 仅原生提供 `control_repeat_until` | 前置条件循环 | 降级为 `control_repeat_until(not cond)` |
| 数组 / 列表索引 | 1-based | 0-based | 转换时统一加减 `1` 并做越界返回空串保护 |
| 异步与并发 | 协作式 30 FPS 帧调度与广播 | Promise / `async/await` / 微任务 | 禁止直接映射 `Promise.all` 等并发原语；需改写为广播事件或触发 `4102` 诊断 |
| 异常处理 | 无原生 `try/catch` | `try/catch/finally` | 降级为错误标志变量分支并报告 `4107 EXCEPTION_LOWERED`，或直接拒绝 |

## 受限子集映射示例

受限 TypeScript 源码：

```ts
// @event.when_green_flag
export function onStart() {
  let score = 0;
  for (let i = 0; i < 5; i++) {
    score = ((score - 1) % 5 + 5) % 5;
  }
}
```

对应的规范化 `code.scratchdsl`：

```scratchdsl
@pos(0, 0)
@event.when_green_flag() {
  var score = 0;
  data.set_variable(variable=#VARIABLE:"score", value=~0);
  control.repeat(~5) {
    data.set_variable(
      variable=#VARIABLE:"score",
      value=operator.mod(num1=operator.subtract(num1=#VARIABLE:"score", num2=~1), num2=~5)
    );
  }
}
```

完整 Node.js / TypeScript 协议客户端（含 `async` 响应、首帧 `meta.connected` 门控、`seq` 去重与退避重连）见 [Node 示例](/dev/examples-node)。
