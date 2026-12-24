import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { h } from 'vue'
import ReadingProgress from './ReadingProgress.vue'
import OneBlockHome from './OneBlockHome.vue'

// 严格按层叠顺序导入，responsive.css 必须位于最末位
import './base.css'
import './chrome.css'
import './doc.css'
import './home.css'
import './responsive.css'

const theme: Theme = {
  extends: DefaultTheme,
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'layout-top': () => h(ReadingProgress)
    })
  },
  enhanceApp({ app }) {
    app.component('OneBlockHome', OneBlockHome)
  }
}

export default theme
