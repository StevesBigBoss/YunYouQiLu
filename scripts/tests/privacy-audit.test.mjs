import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { audit } from '../privacy_audit.mjs'

const ROOT = resolve(import.meta.dirname, '../..')

test('当前仓库公开内容通过隐私审计', () => {
  const findings = audit({ quiet: true })
  assert.deepEqual(findings, [])
})

test('隐私审计能检出手机号与禁止字段', () => {
  const tmp = join(ROOT, 'scripts/tests/.tmp-privacy-fixture.json')
  writeFileSync(tmp, JSON.stringify({ comments: [{ nickname: '小明', content: '电话 13812345678' }] }), 'utf8')
  try {
    const findings = audit({ targets: ['scripts/tests/.tmp-privacy-fixture.json'], quiet: true })
    const types = findings.map((f) => f.type)
    assert.ok(types.includes('禁止字段'))
    assert.ok(types.includes('手机号'))
  } finally {
    unlinkSync(tmp)
  }
})
