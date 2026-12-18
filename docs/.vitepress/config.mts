import { defineConfig } from 'vitepress'

const rawBase = process.env.VITEPRESS_BASE || '/'
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`

export default defineConfig({
  lang: 'zh-CN',
  title: 'OneBlock',
  description: '用于解耦图形化编程环境与外部应用及智能体的开放通信协议规范',
  base,
  cleanUrls: true,
  lastUpdated: false,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: `${base}favicon.png` }],
    ['link', { rel: 'alternate icon', href: `${base}favicon.ico` }],
    ['meta', { name: 'theme-color', content: '#161618' }]
  ],
  themeConfig: {
    siteTitle: 'OneBlock',
    logo: '/logo.png',
    nav: [
      { text: '开始使用', link: '/guide/introduction', activeMatch: '^/guide/' },
      { text: '语言互转', link: '/interop/overview', activeMatch: '^/interop/' },
      { text: '协议规范', link: '/spec/transport', activeMatch: '^/spec/' },
      { text: '集成与实践', link: '/dev/examples-python', activeMatch: '^/dev/' }
    ],
    sidebar: {
      '/guide/': [
        {
          text: '开始使用',
          items: [
            { text: '认识 OneBlock 协议', link: '/guide/introduction' },
            { text: '整体架构与设计原则', link: '/guide/architecture' },
            { text: '五分钟快速开始', link: '/guide/quickstart' },
            { text: '核心概念说明', link: '/guide/concepts' }
          ]
        }
      ],
      '/interop/': [
        {
          text: '语言互转',
          items: [
            { text: '语言互转总览与核心原理', link: '/interop/overview' },
            { text: 'Scratch 3.0 全量积木与扩展分类', link: '/interop/scratch-blocks-reference' },
            { text: 'Python 与 Scratch 互转', link: '/interop/python' },
            { text: 'JavaScript 与 TypeScript 互转', link: '/interop/javascript' },
            { text: 'C/C++、Rust 与 Java 的转换映射', link: '/interop/systems-languages' },
            { text: '降级策略、诊断与转换边界', link: '/interop/boundaries-and-lowering' }
          ]
        }
      ],
      '/spec/': [
        {
          text: '协议规范',
          items: [
            { text: '传输方式与连接握手', link: '/spec/transport' },
            { text: '身份验证与安全边界', link: '/spec/authentication' },
            { text: '数据结构与 Scratch-IR 编码', link: '/spec/data-types' },
            { text: '控制指令（Action）参考', link: '/spec/actions' },
            { text: '事件推送（Event）参考', link: '/spec/events' },
            { text: '返回码与错误处理', link: '/spec/errors' }
          ]
        }
      ],
      '/dev/': [
        {
          text: '集成与实践',
          items: [
            { text: 'Python 接入示例', link: '/dev/examples-python' },
            { text: 'Node.js 与 TypeScript 接入示例', link: '/dev/examples-node' },
            { text: '实现端开发指南', link: '/dev/implementer-guide' },
            { text: '一致性测试与调试', link: '/dev/conformance' },
            { text: '常见问题与版本路线图', link: '/dev/faq-and-roadmap' }
          ]
        }
      ]
    },
    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索文档',
            buttonAriaLabel: '搜索文档'
          },
          modal: {
            displayDetails: '显示详细结果',
            resetButtonTitle: '清空搜索条件',
            backButtonTitle: '关闭搜索',
            noResultsText: '未找到相关内容',
            footer: {
              selectText: '选择',
              selectKeyAriaLabel: '回车键',
              navigateText: '切换',
              navigateUpKeyAriaLabel: '向上箭头',
              navigateDownKeyAriaLabel: '向下箭头',
              closeText: '关闭',
              closeKeyAriaLabel: '退出键'
            }
          }
        }
      }
    },
    outline: {
      level: [2, 3],
      label: '本页内容'
    },
    docFooter: {
      prev: '上一篇',
      next: '下一篇'
    },
    returnToTopLabel: '返回顶部',
    sidebarMenuLabel: '目录',
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色外观',
    darkModeSwitchTitle: '切换到深色外观',
    footer: {
      message: 'OneBlock 开放协议规范（v1）',
      copyright: '采用开放文档结构维护，支持本地预览与自动构建发布。'
    }
  }
})
