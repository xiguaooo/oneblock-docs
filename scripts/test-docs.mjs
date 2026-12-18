import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const docsDir = path.join(root, 'docs')

const requiredAssets = [
  'docs/public/logo.png',
  'docs/public/favicon.png',
  'docs/public/favicon.ico',
  'docs/.vitepress/config.mts',
  'docs/.vitepress/theme/custom.css',
  '.github/workflows/deploy.yml'
]

const errors = []

for (const rel of requiredAssets) {
  const full = path.join(root, rel)
  if (!fs.existsSync(full)) {
    errors.push(`缺失必要文件: ${rel}`)
  }
}

function collectMarkdown(dir) {
  const out = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...collectMarkdown(full))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full)
    }
  }
  return out
}

const mdFiles = collectMarkdown(docsDir)
if (mdFiles.length < 15) {
  errors.push(`文档数量不足: 当前仅 ${mdFiles.length} 篇，预期至少 15 篇`)
}

const routeSet = new Set()
for (const file of mdFiles) {
  const rel = path.relative(docsDir, file).replace(/\\/g, '/')
  if (rel === 'index.md') {
    routeSet.add('/')
  } else if (rel.endsWith('/index.md')) {
    routeSet.add(`/${rel.slice(0, -'index.md'.length)}`)
  } else {
    routeSet.add(`/${rel.slice(0, -3)}`)
  }
}

const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u
const forbiddenTerms = ['KIPO', '奇珀', '[TBD]', '[Insert Date]']
const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g

let totalLines = 0
for (const file of mdFiles) {
  const rel = path.relative(root, file).replace(/\\/g, '/')
  const content = fs.readFileSync(file, 'utf8')
  const lines = content.split(/\r?\n/)
  totalLines += lines.length

  if (rel !== 'docs/index.md') {
    const hasH1 = lines.some((l) => /^#\s+\S+/.test(l))
    if (!hasH1) {
      errors.push(`缺少一级标题 (#): ${rel}`)
    }
    if (lines.length < 60) {
      errors.push(`内容偏短 (${lines.length} 行): ${rel}`)
    }
  }

  for (const term of forbiddenTerms) {
    if (content.includes(term)) {
      errors.push(`检测到禁用或占位字符 "${term}": ${rel}`)
    }
  }

  const strippedCode = content.replace(/```[\s\S]*?```/g, '')
  if (emojiRegex.test(strippedCode)) {
    errors.push(`正文包含 emoji 装饰符号: ${rel}`)
  }

  let match
  while ((match = linkRegex.exec(strippedCode)) !== null) {
    const target = match[1].trim().split('#')[0]
    if (!target || target.startsWith('http://') || target.startsWith('https://') || target.startsWith('mailto:')) {
      continue
    }
    if (target.startsWith('/')) {
      const normalized = target.replace(/\.html$/, '').replace(/\.md$/, '')
      const check = normalized.length > 1 && normalized.endsWith('/') ? normalized.slice(0, -1) : normalized
      if (!routeSet.has(check) && !routeSet.has(`${check}/`)) {
        errors.push(`失效站内链接 "${target}" 出现在 ${rel}`)
      }
    }
  }
}

if (errors.length > 0) {
  console.error('文档校验未通过：')
  for (const err of errors) {
    console.error(`  - ${err}`)
  }
  process.exit(1)
}

console.log(`文档校验通过：共 ${mdFiles.length} 篇文档，总计 ${totalLines} 行，未发现失效链接或格式问题。`)
