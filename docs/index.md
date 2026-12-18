---
layout: home

hero:
  name: OneBlock
  text: 连接图形化编程环境与外部应用的开放协议
  tagline: 通过统一的 WebSocket 与 HTTP 接口，让任意 AI 智能体、自动化脚本或工具能够安全、稳定地读取工程结构、编辑积木脚本并控制运行状态。
  image:
    src: /logo.png
    alt: OneBlock 协议图标
  actions:
    - theme: brand
      text: 开始使用
      link: /guide/introduction
    - theme: alt
      text: 浏览协议规范
      link: /spec/transport

features:
  - title: 解耦实现与应用
    details: OneBlock 将图形化编程环境与外部控制端分离。只要遵循同一套指令与事件格式，不同的客户端无需针对特定界面重复适配。
    link: /guide/architecture
    linkText: 了解架构原则
  - title: 统一的传输与握手
    details: 支持 HTTP POST、正向 WebSocket 与反向 WebSocket 三种通信方式，统一挂载在 /oneblock/v1 路径下，便于本地调试与远程接入。
    link: /spec/transport
    linkText: 查看传输规范
  - title: 无损的 Scratch-IR 编码
    details: 借助双向无损的文本表达格式保存积木结构、位置坐标与注释，同时通过指令白名单避免无效脚本写入工程。
    link: /spec/data-types
    linkText: 查看数据结构
  - title: 分级权限与安全边界
    details: 内置令牌验证、本地回环绑定与分级权限控制，针对未沙盒扩展或高风险操作提供明确的用户确认机制。
    link: /spec/authentication
    linkText: 查看安全规范
  - title: 完整的控制与事件体系
    details: 覆盖工程目录管理、角色与造型读写、积木差异预览、快照回滚、运行时调试与实时事件订阅。
    link: /spec/actions
    linkText: 查阅控制指令
  - title: 多语言接入与自检清单
    details: 提供 Python、Node.js 与 TypeScript 接入示例，并附带实现端开发指南与一致性测试清单，缩短联调周期。
    link: /dev/examples-python
    linkText: 查看接入示例
---

<div class="ob-overview">
  <h2>快速了解文档结构</h2>
  <p>本文档站围绕 OneBlock v1 开放协议组织内容。无论你是希望接入外部智能体的开发者，还是计划为图形化编程工具实现协议网关的工程师，都可以从对应章节快速上手。</p>
  <div class="ob-grid">
    <div class="ob-grid-item">
      <div class="ob-grid-label">开始使用</div>
      <div class="ob-grid-title">建立清晰的概念模型</div>
      <div class="ob-grid-desc">说明 OneBlock 的定位、解耦架构、五分钟快速体验步骤以及常用术语。</div>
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
