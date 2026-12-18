---
layout: home

hero:
  name: OneBlock
  text: 连接图形化编程环境、高级语言与外部应用的开放协议
  tagline: 以双向无损的 Scratch-IR 为桥梁，说明 Python、JavaScript/TypeScript、C/C++、Rust 与 Java 如何与 Scratch 积木互转，并通过统一的 WebSocket 与 HTTP 接口安全读写工程。
  image:
    src: /logo.png
    alt: OneBlock 协议图标
  actions:
    - theme: brand
      text: 浏览语言互转
      link: /interop/overview
    - theme: alt
      text: 查阅协议规范
      link: /spec/transport

features:
  - title: 多语言与 Scratch 互转
    details: 详解 Python、JS/TS、C/C++、Rust 与 Java 如何通过统一的 Scratch-IR 中间表示与积木结构双向或单向转换。
    link: /interop/overview
    linkText: 查看互转原理
  - title: 无损的 Scratch-IR 编码
    details: 借助双向无损的文本表达格式保存积木结构、位置坐标与注释，同时通过指令白名单避免无效脚本写入工程。
    link: /interop/python
    linkText: 查看 Python 互转
  - title: 降级策略与转换边界
    details: 明确类、闭包、泛型、指针、异步与原生 I/O 等特性在受限积木环境中的阻断、降级与诊断方案。
    link: /interop/boundaries-and-lowering
    linkText: 查看边界规则
  - title: 解耦实现与应用
    details: OneBlock 将图形化编程环境与外部控制端分离。只要遵循同一套指令与事件格式，不同的客户端无需针对特定界面重复适配。
    link: /guide/architecture
    linkText: 了解架构原则
  - title: 统一的传输与安全边界
    details: 支持 HTTP POST 与正反向 WebSocket（/oneblock/v1），内置令牌验证、分级权限与高风险操作的用户确认机制。
    link: /spec/transport
    linkText: 查看传输规范
  - title: 完整控制指令与接入示例
    details: 覆盖工程目录管理、差异预览、快照回滚与运行态事件订阅，并附带 Python、Node.js/TS 示例及自检清单。
    link: /spec/actions
    linkText: 查阅控制指令
---

<div class="ob-overview">
  <h2>快速了解文档结构</h2>
  <p>本文档站以高级语言与 Scratch 互转为核心主线，并配套完整的 OneBlock v1 通信协议规范与多语言工程示例。</p>
  <div class="ob-grid">
    <div class="ob-grid-item">
      <div class="ob-grid-label">语言互转</div>
      <div class="ob-grid-title">理解代码如何变成积木</div>
      <div class="ob-grid-desc">覆盖 Scratch-IR 管线、Python/JS/TS/C++/Rust/Java 映射对照表、完整成对示例与降级边界。</div>
    </div>
    <div class="ob-grid-item">
      <div class="ob-grid-label">协议规范</div>
      <div class="ob-grid-title">查阅权威的接口约定</div>
      <div class="ob-grid-desc">完整定义连接握手、鉴权策略、Scratch-IR 数据结构、Action、Event 与返回码。</div>
    </div>
    <div class="ob-grid-item">
      <div class="ob-grid-label">集成与实践</div>
      <div class="ob-grid-title">直接落地的代码与测试</div>
      <div class="ob-grid-desc">提供可直接运行的客户端示例、服务端实现建议、一致性自检表与版本规划。</div>
    </div>
  </div>
</div>
