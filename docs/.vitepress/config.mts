import { defineConfig } from 'vitepress'

const base = process.env.VITEPRESS_BASE || '/'

export default defineConfig({
  base,
  lang: 'zh-CN',
  title: 'OneBlock 协议文档',
  description: 'OneBlock /oneblock/v1 开放协议规范、Scratch-IR 与跨语言互操作标准',
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ['link', { rel: 'icon', type: 'image/png', href: `${base}favicon.png` }],
    ['link', { rel: 'icon', href: `${base}favicon.ico` }],
    ['meta', { name: 'theme-color', content: '#f2f5f4', media: '(prefers-color-scheme: light)' }],
    ['meta', { name: 'theme-color', content: '#0a1014', media: '(prefers-color-scheme: dark)' }]
  ],

  themeConfig: {
    logo: '/logo.png',
    siteTitle: 'OneBlock',

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索规范',
            buttonAriaLabel: '搜索规范'
          },
          modal: {
            noResultsText: '未找到相关规范内容',
            resetButtonTitle: '清除搜索条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    nav: [
      { text: '首页', link: '/' },
      { text: '协议导读', link: '/guide/introduction', activeMatch: '/guide/' },
      { text: '正式规范', link: '/spec/transport', activeMatch: '/spec/' },
      { text: '语言互操作', link: '/interop/overview', activeMatch: '/interop/' },
      { text: '实现与接入', link: '/dev/implementer-guide', activeMatch: '/dev/' }
    ],

    sidebar: {
      '/guide/': [
        {
          text: '协议导读',
          items: [
            { text: '协议简介', link: '/guide/introduction' },
            { text: '5 分钟快速开始', link: '/guide/quickstart' },
            { text: '核心概念', link: '/guide/concepts' },
            { text: '系统架构', link: '/guide/architecture' }
          ]
        }
      ],
      '/spec/': [
        {
          text: '正式协议规范 (v1.0.0)',
          items: [
            { text: '01 传输与信封规范', link: '/spec/transport' },
            { text: '02 鉴权与作用域规范', link: '/spec/authentication' },
            { text: '03 数据模型与 ScratchDSL', link: '/spec/data-types' },
            { text: '04 动作规范 (24 Actions)', link: '/spec/actions' },
            { text: '05 事件规范 (14 Events)', link: '/spec/events' },
            { text: '06 错误码与诊断码', link: '/spec/errors' }
          ]
        }
      ],
      '/interop/': [
        {
          text: '跨语言互操作与编译',
          items: [
            { text: '互操作总览', link: '/interop/overview' },
            { text: 'Python 互操作', link: '/interop/python' },
            { text: 'JavaScript / TypeScript', link: '/interop/javascript' },
            { text: '系统语言（C++ / Rust）', link: '/interop/systems-languages' },
            { text: '边界与降级策略', link: '/interop/boundaries-and-lowering' },
            { text: 'Scratch 3.0 积木参考', link: '/interop/scratch-blocks-reference' }
          ]
        }
      ],
      '/dev/': [
        {
          text: '实现与接入',
          items: [
            { text: '服务端实现指南', link: '/dev/implementer-guide' },
            { text: '一致性测试套件', link: '/dev/conformance' },
            { text: 'Python SDK 范例', link: '/dev/examples-python' },
            { text: 'Node / TS SDK 范例', link: '/dev/examples-node' },
            { text: 'FAQ 与路线图', link: '/dev/faq-and-roadmap' }
          ]
        }
      ]
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/xiguaooo/oneblock-docs' }
    ],

    outline: {
      level: [2, 3],
      label: '本页目录'
    },

    docFooter: {
      prev: '上一节',
      next: '下一节'
    },

    lastUpdated: {
      text: '上次更新'
    },

    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换至浅色外观',
    darkModeSwitchTitle: '切换至深色外观',
    sidebarMenuLabel: '目录',
    returnToTopLabel: '返回顶部',

    footer: {
      message: 'OneBlock Protocol v1.0.0 · 实现中立的图形化编程开放协议',
      copyright: 'Copyright © 2026 OneBlock Contributors'
    }
  }
})
