import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const DOCS_DIR = path.join(ROOT_DIR, 'docs')
const DIST_DIR = path.join(DOCS_DIR, '.vitepress', 'dist')
const WORKFLOW_FILE = path.join(ROOT_DIR, '.github', 'workflows', 'deploy.yml')

const EXPECTED_DOCS = [
  'index.md',
  // guide (4)
  'guide/introduction.md',
  'guide/quickstart.md',
  'guide/concepts.md',
  'guide/architecture.md',
  // spec (6)
  'spec/transport.md',
  'spec/authentication.md',
  'spec/data-types.md',
  'spec/actions.md',
  'spec/events.md',
  'spec/errors.md',
  // interop (6)
  'interop/overview.md',
  'interop/python.md',
  'interop/javascript.md',
  'interop/systems-languages.md',
  'interop/boundaries-and-lowering.md',
  'interop/scratch-blocks-reference.md',
  // dev (5)
  'dev/implementer-guide.md',
  'dev/conformance.md',
  'dev/examples-python.md',
  'dev/examples-node.md',
  'dev/faq-and-roadmap.md'
]

const errors = []

console.log(`🔍 [1/5] 检查 ${EXPECTED_DOCS.length} 篇文档、锁定文件、静态资源与部署工作流...`)
for (const relPath of EXPECTED_DOCS) {
  if (!fs.existsSync(path.join(DOCS_DIR, relPath))) {
    errors.push(`缺少文档文件: docs/${relPath}`)
  }
}
for (const asset of ['public/logo.png', 'public/favicon.png', 'public/favicon.ico']) {
  if (!fs.existsSync(path.join(DOCS_DIR, asset))) {
    errors.push(`缺少图标资源: docs/${asset}`)
  }
}
if (!fs.existsSync(path.join(ROOT_DIR, 'package-lock.json'))) {
  errors.push('缺少 package-lock.json（npm ci 必需）')
}
if (!fs.existsSync(WORKFLOW_FILE)) {
  errors.push('缺少 GitHub Pages 工作流: .github/workflows/deploy.yml')
}

console.log('📝 [2/5] 检查文档口径一致性、标题与内部链接...')
const validRoutes = new Set(
  EXPECTED_DOCS.map((relPath) => (relPath === 'index.md' ? '/' : '/' + relPath.replace(/\.md$/, '')))
)
const internalLinkRegex = /\[[^\]]*\]\((\/(?:guide|spec|interop|dev)\/[^)#?\s]+)(?:[#?][^)]*)?\)/g

for (const relPath of EXPECTED_DOCS) {
  const fullPath = path.join(DOCS_DIR, relPath)
  if (!fs.existsSync(fullPath)) continue
  const content = fs.readFileSync(fullPath, 'utf8')
  if (!content.trim()) {
    errors.push(`文档为空: docs/${relPath}`)
    continue
  }

  if (relPath === 'index.md') {
    if (!/layout:\s*page/.test(content) || !/<OneBlockHome\s*\/>/.test(content)) {
      errors.push('首页 docs/index.md 缺少 layout: page 或 <OneBlockHome />')
    }
  } else {
    const body = content.replace(/^---[\s\S]*?---\s*/, '')
    if (!/^#\s+.+/m.test(body)) {
      errors.push(`缺少一级标题 (# ): docs/${relPath}`)
    }
    // 防止旧版端口或错误路由回潮
    if (/127\.0\.0\.1:8787/.test(content)) {
      errors.push(`发现旧端口 8787（应为 8765）: docs/${relPath}`)
    }
    if (/\/oneblock\/v1\/actions\//.test(content)) {
      errors.push(`发现非法路由前缀 /oneblock/v1/actions/（应为 /oneblock/v1/<action>）: docs/${relPath}`)
    }
  }

  let match
  while ((match = internalLinkRegex.exec(content)) !== null) {
    const rawTarget = match[1].replace(/\.md$/, '').replace(/\/+$/, '')
    if (!validRoutes.has(rawTarget)) {
      errors.push(`存在无效内部链接 "${match[1]}" 于 docs/${relPath}`)
    }
  }
}

console.log('🧭 [3/5] 检查 config.mts 侧边栏路由可达性...')
const configText = fs.readFileSync(path.join(DOCS_DIR, '.vitepress', 'config.mts'), 'utf8')
for (const route of validRoutes) {
  if (route === '/') continue
  if (!configText.includes(`'${route}'`) && !configText.includes(`"${route}"`)) {
    errors.push(`路由未在 config.mts 侧边栏/导航中注册: ${route}`)
  }
}

console.log('🏗️  [4/5] 运行 VitePress 构建 (npx vitepress build docs)...')
try {
  execSync('npx vitepress build docs', { cwd: ROOT_DIR, stdio: 'inherit' })
} catch (err) {
  errors.push(`VitePress 构建失败: ${err instanceof Error ? err.message : String(err)}`)
}

console.log('📦 [5/5] 校验构建产物 dist 目录...')
const expectedDist = [
  'index.html',
  'logo.png',
  'favicon.png',
  'guide/introduction.html',
  'guide/quickstart.html',
  'spec/transport.html',
  'spec/actions.html',
  'spec/errors.html',
  'interop/overview.html',
  'interop/scratch-blocks-reference.html',
  'dev/conformance.html',
  'dev/examples-python.html',
  'dev/examples-node.html'
]
for (const relFile of expectedDist) {
  if (!fs.existsSync(path.join(DIST_DIR, relFile))) {
    errors.push(`构建产物缺失: docs/.vitepress/dist/${relFile}`)
  }
}

if (errors.length > 0) {
  console.error('\n❌ OneBlock 文档站校验失败:')
  for (const err of errors) console.error(`  - ${err}`)
  process.exit(1)
}

console.log(`\n✅ 全部 5 项检查通过！${EXPECTED_DOCS.length} 篇文档、口径防回潮、侧边栏可达性与构建产物均已就绪。`)
process.exit(0)
