#!/usr/bin/env node
/**
 * 按保留期清理本地原始社交数据。
 * 默认仅演练（dry-run），确认后加 --apply 才真正删除。
 *
 * 用法：
 *   node scripts/purge_raw_social.mjs [--apply] [--max-age-days 365]
 */

import { existsSync, readdirSync, statSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const argv = process.argv.slice(2)
const apply = argv.includes('--apply')
const ageIdx = argv.indexOf('--max-age-days')
const maxAgeDays = ageIdx >= 0 ? Number(argv[ageIdx + 1]) : Number(process.env.RAW_SOCIAL_RETENTION_DAYS || 365)
const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000

const targets = ['data/raw', 'data/real/douyin_comments_raw.json']
const files = []
for (const target of targets) {
  const full = resolve(ROOT, target)
  if (!existsSync(full)) continue
  const walk = (p) => {
    const st = statSync(p)
    if (st.isDirectory()) for (const name of readdirSync(p)) walk(join(p, name))
    else if (st.mtimeMs < cutoff) files.push(p)
  }
  walk(full)
}

console.log(`${apply ? '[执行]' : '[演练]'} 保留期 ${maxAgeDays} 天，待清理 ${files.length} 个文件`)
for (const file of files) {
  console.log(`  - ${file}`)
  if (apply) unlinkSync(file)
}
if (!apply && files.length) console.log('确认无误后追加 --apply 执行删除。')
