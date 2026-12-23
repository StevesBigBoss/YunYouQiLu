import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const provenance = JSON.parse(readFileSync(join(ROOT, 'src/data/provenance.json'), 'utf8'))

test('所有数据集都有合法等级、来源与页面映射', () => {
  const allowed = new Set(['official', 'public-api', 'derived', 'demo'])
  const datasets = Object.entries(provenance.datasets)
  assert.ok(datasets.length > 0)
  for (const [id, item] of datasets) {
    assert.ok(allowed.has(item.level), `${id} 等级非法: ${item.level}`)
    assert.ok(item.name && item.source && item.method, `${id} 缺少来源元信息`)
    assert.ok(Array.isArray(item.pages) && item.pages.length > 0, `${id} 缺少页面映射`)
    for (const page of item.pages) assert.ok(page.startsWith('/'), `${id} 页面路径非法: ${page}`)
  }
})

test('关键页面均有数据来源标注', () => {
  const pages = new Set(Object.values(provenance.datasets).flatMap((item) => item.pages))
  for (const page of ['/dashboard', '/industry', '/industry/cluster', '/industry/forecast', '/flow', '/resource', '/marketing', '/disaster', '/heritage', '/opinion/topic', '/opinion/heat']) {
    assert.ok(pages.has(page), `页面缺少数据来源标注: ${page}`)
  }
})

test('非遗媒体与舆情实景证据元数据完整且文件存在', () => {
  const heritage = JSON.parse(readFileSync(join(ROOT, 'src/mock/heritageMedia.json'), 'utf8'))
  assert.equal(Object.keys(heritage).length, 190)
  for (const [id, item] of Object.entries(heritage)) {
    assert.ok(item.real?.url && item.real?.sourceUrl && item.real?.credit && item.real?.license, `非遗 ${id} 实景元数据不完整`)
    assert.ok(existsSync(join(ROOT, 'public', item.real.url.replace(/^\//, ''))), `非遗 ${id} 实景图片不存在`)
    if (item.ai) assert.ok(item.ai.note && item.ai.note.includes('非实景'), `非遗 ${id} AI 图缺少非实景标注`)
  }

  const evidence = JSON.parse(readFileSync(join(ROOT, 'src/data/socialEvidence.json'), 'utf8'))
  assert.ok((evidence.items ?? []).length > 0)
  for (const ev of evidence.items) {
    for (const key of ['city', 'title', 'imageUrl', 'sourceUrl', 'publisher', 'credit', 'license', 'caption']) {
      assert.ok(ev[key], `舆情核验缺少字段 ${key}`)
    }
    assert.ok(existsSync(join(ROOT, 'public', ev.imageUrl.replace(/^\//, ''))), `舆情核验图片不存在 ${ev.imageUrl}`)
    assert.ok(/^https?:\/\//.test(ev.sourceUrl))
  }
})
