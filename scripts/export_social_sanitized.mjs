#!/usr/bin/env node
/**
 * 脱敏导出入口：任何社交舆情数据对外导出前都必须经过该脚本。
 *
 * 用法：
 *   node scripts/export_social_sanitized.mjs --in <目录或文件> --out <文件>
 */

import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { anonymizeSocialData } from './anonymize-social.mjs'

function parseArgs(argv) {
  const args = new Map()
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    const key = arg.slice(2)
    const next = argv[i + 1]
    if (next && !next.startsWith('--')) {
      args.set(key, next)
      i += 1
    } else {
      args.set(key, 'true')
    }
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
const input = args.get('in')
const output = args.get('out') || 'data/normalized/social_opinion_export.json'
if (!input) {
  console.error('用法：node scripts/export_social_sanitized.mjs --in <目录或文件> --out <文件>')
  process.exit(1)
}

function loadInputs(path) {
  const full = resolve(path)
  if (statSync(full).isDirectory()) {
    return readdirSync(full)
      .filter((name) => name.endsWith('.json'))
      .map((name) => ({ name, data: JSON.parse(readFileSync(join(full, name), 'utf8')) }))
  }
  return [{ name: full, data: JSON.parse(readFileSync(full, 'utf8')) }]
}

try {
  const items = loadInputs(input)
  const datasets = []
  let scrubbed = 0
  for (const item of items) {
    const { output: clean, stats } = anonymizeSocialData(item.data)
    scrubbed += stats.scrubbedText
    datasets.push(...(Array.isArray(clean) ? clean : [clean]))
  }
  const merged = datasets.length === 1 ? datasets[0] : datasets
  const outPath = resolve(output)
  mkdirSync(join(outPath, '..'), { recursive: true })
  writeFileSync(outPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8')
  console.log(`已导出脱敏数据：${outPath}（脱敏文本命中 ${scrubbed} 处）`)
} catch (err) {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
}
