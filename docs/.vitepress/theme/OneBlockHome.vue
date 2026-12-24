<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'

const link = (path: string) => withBase(path)

const titleChars = [...'OneBlock']

const root = ref<HTMLElement | null>(null)
const glow = ref<HTMLElement | null>(null)
const badge = ref<HTMLElement | null>(null)

const specs = [
  {
    code: 'SPEC 01',
    tag: 'TRANSPORT',
    title: '传输端点、信封与重连策略',
    desc: '默认监听 127.0.0.1:8765，定义 HTTP POST /oneblock/v1/<action>、正向/反向 WS、二进制资源端点、5 分钟幂等缓存、整型 echo 保真与退避重连。',
    href: '/spec/transport',
    color: 'brand'
  },
  {
    code: 'SPEC 02',
    tag: 'AUTH & SCOPES',
    title: '五独立 Scope 与回环安全防线',
    desc: 'read / write / execute / diff / native 彼此正交无继承；强制 127.0.0.1 回环 Origin 校验、路径穿越拦截、4001–4003 终态关闭码与人工审批流。',
    href: '/spec/authentication',
    color: 'sky'
  },
  {
    code: 'SPEC 03',
    tag: 'IR & LAYOUT',
    title: '解构目录与 code.scratchdsl 语法',
    desc: '根目录内容寻址 assets/<md5>.<ext> + sprites/<Name>/code.scratchdsl；花括号 EBNF 语法与 @raw 无损透传，支持行级 Git Diff。',
    href: '/spec/data-types',
    color: 'emerald'
  },
  {
    code: 'SPEC 04',
    tag: '24 ACTIONS',
    title: '完整动作契约、写锁与原子回滚',
    desc: '覆盖项目、角色、IR 校验与写入、差异预览、检查点回滚（write+diff）、VM 控制与低延迟幽灵积木补全，内置 5001/5002/5005 并发保护。',
    href: '/spec/actions',
    color: 'amber'
  },
  {
    code: 'SPEC 05',
    tag: '14 EVENTS',
    title: '事件信封、seq 去重与订阅过滤',
    desc: '统一 {event_id, seq, time, type, data} 信封，强制首帧 meta.connected 与严格 seq 去重，通过 event.subscribe 按通配符与变量列表过滤。',
    href: '/spec/events',
    color: 'brand'
  },
  {
    code: 'SPEC 06',
    tag: 'ERRORS',
    title: '1xxx–6xxx 错误码与 4101–4108 降级码',
    desc: '按传输、鉴权、参数、IR、并发与运行期分段编码，并与 oneblock-cc 编译器降级诊断码严格隔离，无码段撞车。',
    href: '/spec/errors',
    color: 'rose'
  }
]

const interopCards = [
  { no: '01', tag: '总览', title: '互操作通道与语义边界', desc: '区分双向无损 IR 与受限导入 / oneblock-cc 原生导出', href: '/interop/overview' },
  { no: '02', tag: 'Python', title: 'Python 互操作与 pygame', desc: 'floored modulo 对齐、1-based 列表偏移与标准库调用', href: '/interop/python' },
  { no: '03', tag: 'JS / TS', title: 'JavaScript / TypeScript', desc: '负数取模差异修正、repeat_until 降级与受限子集映射', href: '/interop/javascript' },
  { no: '04', tag: 'C++ / Rust', title: '系统语言与 oneblock-cc', desc: 'C++17 + Raylib + OBValue 30 FPS 原生导出主路径', href: '/interop/systems-languages' },
  { no: '05', tag: 'Lowering', title: '四级降级与诊断报告', desc: 'BLOCK / LOWER / STUB / BRIDGE 与 lowering-report.json', href: '/interop/boundaries-and-lowering' },
  { no: '06', tag: 'Reference', title: 'Scratch 3.0 积木参考', desc: '核心分类 opcode、字段空格细节与阴影菜单映射全表', href: '/interop/scratch-blocks-reference' }
]

const devDoors = [
  { no: '01', title: '5 分钟快速开始', desc: '从 get_status 到 diff.preview、script.apply_ir 与 WS 订阅的完整闭环。', href: '/guide/quickstart' },
  { no: '02', title: '服务端实现指南', desc: '目录约束、五独立 Scope、两阶段落盘原子回滚与 Ghost Blocks 通道。', href: '/dev/implementer-guide' },
  { no: '03', title: '一致性测试套件', desc: 'C-01 至 C-14 验收矩阵与可运行 pytest + httpx + websockets 校验脚本。', href: '/dev/conformance' },
  { no: '04', title: 'Python SDK 范例', desc: '含 async 受理、meta.connected 门控、seq 去重与退避重连的参考客户端。', href: '/dev/examples-python' }
]

const quickLinks = [
  { code: 'GUIDE', title: '协议简介', href: '/guide/introduction' },
  { code: 'CORE', title: '核心概念', href: '/guide/concepts' },
  { code: 'ARCH', title: '系统架构', href: '/guide/architecture' },
  { code: 'NODE', title: 'Node / TS SDK 范例', href: '/dev/examples-node' },
  { code: 'FAQ', title: 'FAQ 与路线图', href: '/dev/faq-and-roadmap' }
]

let raf = 0
let rectRaf = 0
let io: IntersectionObserver | null = null
let rect: DOMRect | null = null
let pointer: { x: number; y: number } | null = null
let allowTilt = true

function refreshRect() {
  rect = root.value?.getBoundingClientRect() ?? null
}

function scheduleRefresh() {
  if (rectRaf) return
  rectRaf = requestAnimationFrame(() => {
    rectRaf = 0
    refreshRect()
  })
}

function onPointerEnter(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  refreshRect()
  glow.value?.classList.add('is-on')
}

function onPointerMove(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  pointer = { x: event.clientX, y: event.clientY }
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    const p = pointer
    if (!p) return
    if (!rect) refreshRect()
    const box = rect

    if (glow.value) {
      glow.value.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`
    }

    if (allowTilt && box && badge.value) {
      const nx = (p.x - box.left) / Math.max(1, box.width) - 0.5
      const ny = (p.y - box.top) / Math.max(1, box.height) - 0.5
      badge.value.style.transition = 'none'
      badge.value.style.transform =
        `rotate(-3deg) rotateY(${nx * 16}deg) rotateX(${-ny * 16}deg) translateZ(0)`
    }
  })
}

function onPointerLeave() {
  glow.value?.classList.remove('is-on')
  pointer = null
  if (badge.value) {
    badge.value.style.transition = ''
    badge.value.style.transform = ''
  }
}

onMounted(() => {
  allowTilt = window.matchMedia('(prefers-reduced-motion: no-preference)').matches
  refreshRect()

  io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed')
        io?.unobserve(entry.target)
      }
    }
  }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' })
  document.querySelectorAll('.ob-home [data-reveal]').forEach((el) => io?.observe(el))

  window.addEventListener('scroll', scheduleRefresh, { passive: true })
  window.addEventListener('resize', scheduleRefresh, { passive: true })
})

onBeforeUnmount(() => {
  io?.disconnect()
  window.removeEventListener('scroll', scheduleRefresh)
  window.removeEventListener('resize', scheduleRefresh)
  if (raf) cancelAnimationFrame(raf)
  if (rectRaf) cancelAnimationFrame(rectRaf)
})
</script>

<template>
  <main
    ref="root"
    class="ob-home"
    @pointerenter="onPointerEnter"
    @pointermove="onPointerMove"
    @pointerleave="onPointerLeave"
  >
    <Teleport to="body">
      <i ref="glow" class="ob-glow" aria-hidden="true"></i>
    </Teleport>
    <div class="ob-grid" aria-hidden="true"></div>
    <div class="ob-watermark" aria-hidden="true">OB</div>
    <p class="ob-spine" aria-hidden="true">ONEBLOCK · OPEN PROTOCOL · V1.0</p>

    <header class="ob-hero">
      <p class="ob-eyebrow rise">
        <i class="ob-eyebrow-mark" aria-hidden="true"></i>
        OPEN SPECIFICATION · /ONEBLOCK/V1 · SCRATCH-IR
      </p>

      <div class="ob-hero-grid">
        <div class="ob-hero-title rise d1">
          <div class="ob-title-stack">
            <h1>
              <span v-for="(c, i) in titleChars" :key="i" :style="{ '--i': i }">{{ c }}</span>
            </h1>
            <p class="ob-hero-sub">面向图形化编程生态的开放控制与互操作协议</p>
          </div>
          <span class="ob-badge-wrap" aria-hidden="true">
            <span ref="badge" class="ob-badge3d">
              <img :src="link('/logo.png')" alt="" width="44" height="44" />
            </span>
          </span>
        </div>

        <div class="ob-hero-side rise d2">
          <p class="ob-hero-desc">
            将黑盒 <code>.sb3</code> 解构为可版本控制的目录与确定性文本 IR（<code>code.scratchdsl</code>），通过统一的 HTTP 与 WebSocket 信封解耦图形化编辑器、AI Agent、CI 工具与原生编译器。
          </p>
          <div class="ob-hero-actions">
            <a class="ob-btn ob-btn-primary" :href="link('/spec/transport')">
              阅读正式规范<span class="arr" aria-hidden="true">→</span>
            </a>
            <a class="ob-btn ob-btn-ghost" :href="link('/guide/quickstart')">
              5 分钟快速开始
            </a>
            <a class="ob-btn ob-btn-text" :href="link('/dev/conformance')">
              一致性测试<span class="arr" aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </div>

      <dl class="ob-facts rise d3">
        <div>
          <dt>规范版本</dt>
          <dd>v1.0.0</dd>
        </div>
        <div>
          <dt>默认端点</dt>
          <dd>:8765 / v1</dd>
        </div>
        <div>
          <dt>核心契约</dt>
          <dd>24 动作 · 14 事件</dd>
        </div>
        <div>
          <dt>权限模型</dt>
          <dd>5 独立 Scope</dd>
        </div>
      </dl>
    </header>

    <section class="ob-section ob-specs" aria-labelledby="specs-title">
      <div class="ob-section-head" data-reveal>
        <div>
          <p class="ob-kicker"><i class="ob-sec-no" aria-hidden="true">01</i>PROTOCOL SPECIFICATION</p>
          <h2 id="specs-title">六篇核心规范</h2>
        </div>
        <p class="ob-head-note">RFC 级硬性契约，按依赖顺序编排</p>
      </div>

      <ol class="ob-spec-list">
        <li v-for="(s, i) in specs" :key="s.href">
          <a
            class="ob-spec-row"
            :class="`sp-${s.color}`"
            :href="link(s.href)"
            data-reveal
            :style="{ '--d': `${i * 55}ms` }"
          >
            <span class="sp-meta">
              <i class="sp-code">{{ s.code }}</i>
              <span class="sp-tag">{{ s.tag }}</span>
            </span>
            <span class="sp-body">
              <strong>{{ s.title }}</strong>
              <em>{{ s.desc }}</em>
            </span>
            <span class="sp-arr" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M2.5 8h11M9.5 4l4 4-4 4" />
              </svg>
            </span>
          </a>
        </li>
      </ol>
    </section>

    <section class="ob-section ob-interop" aria-labelledby="interop-title">
      <div class="ob-section-head" data-reveal>
        <div>
          <p class="ob-kicker"><i class="ob-sec-no" aria-hidden="true">02</i>INTEROP &amp; COMPILER</p>
          <h2 id="interop-title">跨语言互操作与编译链</h2>
        </div>
        <a class="ob-head-note ob-head-link" :href="link('/interop/overview')">
          查看互操作总览<span aria-hidden="true">→</span>
        </a>
      </div>

      <div class="ob-card-strip" data-reveal>
        <a
          v-for="(c, i) in interopCards"
          :key="c.href"
          class="ob-strip-card"
          :href="link(c.href)"
          :style="{ '--d': `${i * 35}ms` }"
        >
          <div class="ob-strip-top">
            <span class="ob-strip-no">{{ c.no }}</span>
            <span class="ob-strip-tag">{{ c.tag }}</span>
          </div>
          <strong>{{ c.title }}</strong>
          <p>{{ c.desc }}</p>
          <span class="ob-strip-go" aria-hidden="true">查阅 →</span>
        </a>
      </div>
    </section>

    <section class="ob-section ob-doors" aria-labelledby="doors-title">
      <div class="ob-section-head" data-reveal>
        <div>
          <p class="ob-kicker"><i class="ob-sec-no" aria-hidden="true">03</i>IMPLEMENT &amp; VERIFY</p>
          <h2 id="doors-title">接入、实现与测试入口</h2>
        </div>
        <a class="ob-head-note ob-head-link" href="https://xiguaooo.github.io/agentwarp-docs/" target="_blank" rel="noopener noreferrer">
          参考实现：AgentWarp Docs<span aria-hidden="true">↗</span>
        </a>
      </div>

      <div class="ob-doors-grid">
        <a
          v-for="(d, i) in devDoors"
          :key="d.href"
          class="ob-door"
          :href="link(d.href)"
          data-reveal
          :style="{ '--d': `${i * 65}ms` }"
        >
          <span class="no" aria-hidden="true">{{ d.no }}</span>
          <strong>{{ d.title }}</strong>
          <small>{{ d.desc }}</small>
        </a>
      </div>

      <nav class="ob-chip-bar" aria-label="其他文档入口" data-reveal>
        <a v-for="q in quickLinks" :key="q.href" class="ob-chip" :href="link(q.href)">
          <i>{{ q.code }}</i>
          <span>{{ q.title }}</span>
        </a>
      </nav>
    </section>

    <p class="ob-colophon" data-reveal>
      OneBlock Protocol 保持实现中立；所有规范动作、事件信封、错误码与测试向量以本站点 v1.0.0 为准。
    </p>
  </main>
</template>
