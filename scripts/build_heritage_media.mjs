#!/usr/bin/env node
/**
 * 生成非遗项目实景照片映射（仅保留实景照片与来源/许可，不再生成 AI 示意图）。
 * 输入：src/mock/heritageItemImages.ts、data/normalized/heritage_images.json（如存在）
 * 输出：src/mock/heritageMedia.json
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const tsPath = join(ROOT, 'src/mock/heritageItemImages.ts')
const sourcePath = join(ROOT, 'data/normalized/heritage_images.json')
const outPath = join(ROOT, 'src/mock/heritageMedia.json')

const ts = readFileSync(tsPath, 'utf8')
const sourceData = existsSync(sourcePath) ? JSON.parse(readFileSync(sourcePath, 'utf8')) : {}

const re = /'(\d+)':\s*\{([^}]+)\}/g
const media = {}
let match
while ((match = re.exec(ts))) {
  const id = match[1]
  const body = match[2]
  const realMatch = body.match(/real:\s*'([^']+)'/)
  if (realMatch) {
    const src = sourceData[id]?.src || 'https://www.ihchina.cn/'
    media[id] = {
      real: {
        url: realMatch[1],
        sourceUrl: src,
        credit: '中国非物质文化遗产网（ihchina.cn）',
        license: '官方公开名录配图（版权归原权利人，仅用于研究展示）',
      },
    }
  }
}

writeFileSync(outPath, `${JSON.stringify(media, null, 2)}\n`, 'utf8')
const total = Object.keys(media).length
const withReal = Object.values(media).filter((item) => item.real?.sourceUrl).length
console.log(`已生成 ${outPath}：共 ${total} 项，含实景来源 ${withReal} 项`)
