import test from 'node:test'
import assert from 'node:assert/strict'
import { anonymizeSocialData, sanitizeText } from '../anonymize-social.mjs'

test('sanitizeText 脱敏 @用户名、手机号、证件号、邮箱与链接', () => {
  const input = '@张三 手机13812345678 邮箱a@b.com 证件110101199001011234 链接https://x.com/a'
  const { text, hits } = sanitizeText(input)
  assert.ok(hits >= 5)
  assert.ok(text.includes('[用户]'))
  assert.ok(text.includes('[手机号]'))
  assert.ok(text.includes('[邮箱]'))
  assert.ok(text.includes('[证件号]'))
  assert.ok(text.includes('[链接]'))
  assert.ok(!text.includes('13812345678'))
  assert.ok(!text.includes('张三'))
})

test('anonymizeSocialData 删除个人画像字段并保留正文脱敏结果', () => {
  const data = {
    comments: [
      { id: 'c1', nickname: '小明', gender: '男', province: '山东', content: '联系 @abc 13812345678', likes: 3 },
    ],
  }
  const { output, stats } = anonymizeSocialData(data, { salt: 'test-salt' })
  assert.equal(stats.removedFieldCount, 3)
  const comment = output.comments[0]
  assert.equal(comment.nickname, undefined)
  assert.equal(comment.gender, undefined)
  assert.equal(comment.province, undefined)
  assert.ok(comment.content.includes('[用户]'))
  assert.ok(comment.content.includes('[手机号]'))
})

test('存在用户标识字段但缺少盐值时抛出错误', () => {
  const data = { comments: [{ uid: 'u123', content: '测试' }] }
  assert.throws(() => anonymizeSocialData(data, { salt: '' }), /SOCIAL_HASH_SALT/)
})

test('重复运行结果一致', () => {
  const data = { comments: [{ id: '1', content: '@某人 你好' }] }
  const first = anonymizeSocialData(data).output
  const second = anonymizeSocialData(data).output
  assert.deepEqual(first, second)
})
