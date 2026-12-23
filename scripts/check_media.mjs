#!/usr/bin/env node
/**
 * 校验非遗媒体映射与舆情实景证据：图片存在、元数据完整、时政/许可标注齐全。
 */

import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const errors = []

const heritage = JSON.parse(readFileSync(join(ROOT, 'src/mock/heritageMedia.json'), 'utf8'))
const heritageIds = Object.keys(heritage)
let heritageReal = 0
for (const [id, item] of Object.entries(heritage)) {
  if (item.real) {
    heritageReal += 1
    const { url, credit, license, sourceUrl } = item.real
    if (!url || !credit || !license || !sourceUrl) errors.push(`heritage ${id}: 实景图片元数据不完整`)
    if (url && !existsSync(join(ROOT, 'public', url.replace(/^\//, '')))) errors.push(`heritage ${id}: 图片文件不存在 ${url}`)
  }
  if (item.ai) errors.push(`heritage ${id}: 不应再包含 AI 示意图引用`)
}
if (!heritageIds.length) errors.push('heritageMedia.json 为空')

const evidence = JSON.parse(readFileSync(join(ROOT, 'src/data/socialEvidence.json'), 'utf8'))
const items = evidence.items ?? []
for (const [idx, ev] of items.entries()) {
  for (const key of ['city', 'title', 'imageUrl', 'imageType', 'sourceUrl', 'publisher', 'credit', 'license', 'caption']) {
    if (!ev[key]) errors.push(`socialEvidence[${idx}] 缺少字段 ${key}`)
  }
  if (ev.imageUrl && !existsSync(join(ROOT, 'public', ev.imageUrl.replace(/^\//, '')))) {
    errors.push(`socialEvidence[${idx}] 图片不存在：${ev.imageUrl}`)
  }
  if (ev.sourceUrl && !/^https?:\/\//.test(ev.sourceUrl)) errors.push(`socialEvidence[${idx}] 来源链接非法`)
  for (const forbidden of ['nickname', 'author', 'userName', 'uid', 'avatar']) {
    if (forbidden in ev) errors.push(`socialEvidence[${idx}] 含禁止字段 ${forbidden}`)
  }
}

console.log(`非遗媒体：${heritageIds.length} 项，实景 ${heritageReal}`)
console.log(`舆情实景核验：${items.length} 条，覆盖城市 ${new Set(items.map((i) => i.city)).size} 个`)
if (errors.length) {
  for (const err of errors) console.error(`  - ${err}`)
  process.exit(1)
}
console.log('媒体校验通过')
