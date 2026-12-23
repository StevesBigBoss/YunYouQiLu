#!/usr/bin/env node
/**
 * 生成数据来源与真实/演示覆盖率报告。
 * 输出：data/coverage.json、docs/data_coverage.md
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const provenance = JSON.parse(readFileSync(join(ROOT, 'src/data/provenance.json'), 'utf8'))
const datasets = Object.entries(provenance.datasets).map(([id, item]) => ({ id, ...item }))
const evidenceRaw = JSON.parse(readFileSync(join(ROOT, 'src/data/socialEvidence.json'), 'utf8'))
const evidenceCities = new Set((evidenceRaw.items ?? []).map((item) => item.city.replace(/市$/, '')))

const levelCounts = { official: 0, 'public-api': 0, derived: 0, demo: 0 }
const pages = new Map()
for (const item of datasets) {
  levelCounts[item.level] = (levelCounts[item.level] ?? 0) + 1
  for (const page of item.pages ?? []) {
    if (!pages.has(page)) pages.set(page, [])
    pages.get(page).push({ id: item.id, name: item.name, level: item.level })
  }
}

const total = datasets.length
const realLike = levelCounts.official + levelCounts['public-api']
const coverage = {
  generatedAt: new Date().toISOString(),
  totalDatasets: total,
  levelCounts,
  realLikeDatasets: realLike,
  realLikeShare: total ? Number(((realLike / total) * 100).toFixed(1)) : 0,
  demoDatasets: datasets.filter((d) => d.level === 'demo').map((d) => ({ id: d.id, name: d.name, pages: d.pages, notes: d.notes })),
  evidence: {
    cities: evidenceCities.size,
    totalCities: 16,
    entries: (evidenceRaw.items ?? []).length,
    cityShare: Number(((evidenceCities.size / 16) * 100).toFixed(1)),
  },
  pages: Object.fromEntries([...pages.entries()].sort(([a], [b]) => a.localeCompare(b))),
}

mkdirSync(join(ROOT, 'data'), { recursive: true })
writeFileSync(join(ROOT, 'data/coverage.json'), `${JSON.stringify(coverage, null, 2)}\n`, 'utf8')

const label = { official: '官方统计', 'public-api': '公开数据', derived: '推算数据', demo: '演示数据' }
const lines = [
  '# 数据真实性与覆盖率报告',
  '',
  `生成时间：${coverage.generatedAt}`,
  '',
  '## 汇总',
  '',
  `- 数据集总数：${total}`,
  `- 官方统计：${levelCounts.official}`,
  `- 公开数据：${levelCounts['public-api']}`,
  `- 推算数据：${levelCounts.derived}`,
  `- 演示数据：${levelCounts.demo}`,
  `- 官方/公开数据占比：${coverage.realLikeShare}%（${realLike}/${total}）`,
  `- 舆情实景核验覆盖城市：${coverage.evidence.cities}/${coverage.evidence.totalCities}（${coverage.evidence.cityShare}%），条目 ${coverage.evidence.entries} 条`,
  '',
  '## 逐页面数据性质',
  '',
  '| 页面 | 数据集（等级） |',
  '|---|---|',
  ...[...pages.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([page, items]) => `| ${page} | ${items.map((i) => `${i.name}（${label[i.level]}）`).join('；')} |`),
  '',
  '## 演示数据清单',
  '',
  '| 数据集 | 涉及页面 | 说明 |',
  '|---|---|---|',
  ...coverage.demoDatasets.map((d) => `| ${d.name} | ${(d.pages ?? []).join(', ')} | ${d.notes || '—'} |`),
  '',
]
mkdirSync(join(ROOT, 'docs'), { recursive: true })
writeFileSync(join(ROOT, 'docs/data_coverage.md'), lines.join('\n'), 'utf8')

console.log(`数据覆盖率：共 ${total} 个数据集，官方/公开 ${realLike} 个（${coverage.realLikeShare}%），演示 ${levelCounts.demo} 个`)
console.log('已生成：data/coverage.json、docs/data_coverage.md')
