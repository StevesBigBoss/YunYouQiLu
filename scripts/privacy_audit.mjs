#!/usr/bin/env node
/**
 * 隐私审计：扫描可公开目录中的个人身份字段与敏感文本模式。
 * 发现命中时返回非零退出码，供 CI 阻断构建与发布。
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const DEFAULT_TARGETS = [
  'data/sample',
  'data/real',
  'data/normalized',
  'src/mock',
  'public',
  'dist',
  'docs',
  'README.md',
  'PRIVACY_AND_DATA.md',
]

const FORBIDDEN_KEYS = new Set([
  'nkname', 'user_name', 'nickname', 'author', 'author_gender', 'author_province',
  'author_id', 'authorId', 'uid', 'user_id', 'userId', 'openid', 'unionid',
  'bio', 'detailIntro', 'fans_count', 'follow_count',
  'followers', 'following', 'received_likes', 'avatar', 'avatarUrl', 'avatar_url',
  'homepage', 'profile_url', 'phone', 'mobile', 'email',
])

// 这些字段在非遗等行政区划数据中属于正常业务字段，仅在社交/评论数据中视为个人画像字段
const SOCIAL_ONLY_PERSONAL_KEYS = new Set(['gender', 'age', 'province', 'location', 'description'])

const CONTENT_KEYS = new Set(['content', 'title', 'comment', 'text'])

const PII_PATTERNS = [
  { name: '手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/g },
  { name: '身份证号', re: /(?<!\d)\d{17}[\dXx](?!\d)/g },
  { name: '邮箱', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g },
]

const MENTION_RE = /@[\w\u4e00-\u9fa5.-]{1,32}/g

function walk(path, files, skipDirs) {
  const st = statSync(path)
  if (st.isDirectory()) {
    for (const name of readdirSync(path)) {
      if (skipDirs.has(name)) continue
      walk(join(path, name), files, skipDirs)
    }
  } else {
    files.push(path)
  }
}

function scanText(file, text, findings) {
  for (const { name, re } of PII_PATTERNS) {
    re.lastIndex = 0
    const hits = text.match(re)
    if (hits) findings.push({ file: relative(ROOT, file), type: name, count: hits.length })
  }
}

function scanJsonValue(value, file, path, findings, socialFile) {
  if (Array.isArray(value)) {
    value.forEach((item, idx) => scanJsonValue(item, file, `${path}[${idx}]`, findings, socialFile))
    return
  }
  if (!value || typeof value !== 'object') return
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key) || (socialFile && SOCIAL_ONLY_PERSONAL_KEYS.has(key))) {
      findings.push({ file: relative(ROOT, file), type: '禁止字段', path: `${path}.${key}` })
    }
    if (typeof child === 'string') {
      if (CONTENT_KEYS.has(key)) {
        const { hits } = checkContent(child, socialFile)
        for (const [type, count] of Object.entries(hits)) {
          findings.push({ file: relative(ROOT, file), type, path: `${path}.${key}`, count })
        }
      }
    } else {
      scanJsonValue(child, file, `${path}.${key}`, findings, socialFile)
    }
  }
}

function checkContent(text, socialFile) {
  const hits = {}
  for (const { name, re } of PII_PATTERNS) {
    re.lastIndex = 0
    const m = text.match(re)
    if (m) hits[name] = (hits[name] ?? 0) + m.length
  }
  if (socialFile) {
    const m = text.match(MENTION_RE)
    if (m) hits['@用户名'] = (hits['@用户名'] ?? 0) + m.length
  }
  return { hits }
}

export function audit({ targets = DEFAULT_TARGETS, quiet = false } = {}) {
  const findings = []
  const files = []
  const skipDirs = new Set(['node_modules', '.git', '.venv'])
  for (const target of targets) {
    const full = resolve(ROOT, target)
    if (!existsSync(full)) continue
    walk(full, files, skipDirs)
  }
  for (const file of files) {
    const ext = extname(file).toLowerCase()
    if (!['.json', '.md', '.txt', '.html', '.js', '.mjs'].includes(ext)) continue
    if (file.includes(`${join('dist', 'assets')}`)) continue
    if (/(^|[\\/])(tiktok_comments_raw|douyin_comments_raw)\.json$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    const rel = relative(ROOT, file)
    const socialFile = /socialOpinion|social[_-]?opinion/i.test(rel)
    if (ext === '.json') {
      try {
        scanJsonValue(JSON.parse(text), file, '$', findings, socialFile)
      } catch {
        continue
      }
    } else {
      scanText(file, text, findings)
    }
  }
  if (!quiet) {
    console.log(`隐私审计：扫描 ${files.length} 个文件，发现 ${findings.length} 项问题`)
    for (const f of findings.slice(0, 50)) {
      console.log(`  - ${f.file}: ${f.type}${f.path ? ` (${f.path})` : ''}${f.count ? ` x${f.count}` : ''}`)
    }
    if (findings.length > 50) console.log(`  ... 其余 ${findings.length - 50} 项省略`)
  }
  return findings
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const findings = audit()
  process.exit(findings.length ? 1 : 0)
}
