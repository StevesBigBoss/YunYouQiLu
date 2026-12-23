#!/usr/bin/env node
/**
 * 社交文本匿名化工具。
 *
 * 功能：
 * 1. 删除昵称、作者、性别、年龄、省份、粉丝数、简介等个人画像字段；
 * 2. 对评论/标题文本中的 @用户名、手机号、证件号、邮箱、链接做脱敏；
 * 3. 可对原始数据集中的标识字段生成带盐 HMAC 假名（盐值从 SOCIAL_HASH_SALT 读取）。
 *
 * 用法：
 *   node scripts/anonymize-social.mjs --in <文件或目录> --out <文件或目录>
 */

import { createHmac } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const FORBIDDEN_PERSONAL_KEYS = new Set([
  'nkname', 'user_name', 'nickname', 'author', 'author_gender', 'author_province',
  'author_id', 'authorId', 'uid', 'user_id', 'userId', 'openid', 'unionid',
  'gender', 'age', 'province', 'bio', 'detailIntro', 'description',
  'fans_count', 'follow_count', 'followers', 'following', 'received_likes',
  'avatar', 'avatarUrl', 'avatar_url', 'homepage', 'profile_url', 'phone',
  'mobile', 'email', 'ip', 'location',
])

const ID_KEYS = new Set(['uid', 'user_id', 'userId', 'author_id', 'authorId', 'openid', 'unionid'])

export function sanitizeText(input) {
  if (typeof input !== 'string' || !input) return { text: input, hits: 0 }
  let hits = 0
  let text = input
  const replace = (re, placeholder) => {
    text = text.replace(re, () => {
      hits += 1
      return placeholder
    })
  }
  replace(/https?:\/\/[^\s，。！？、）)】]+/g, '[链接]')
  replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[邮箱]')
  replace(/(?<!\d)\d{17}[\dXx](?!\d)/g, '[证件号]')
  replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, '[手机号]')
  replace(/@[\w\u4e00-\u9fa5.-]{1,32}/g, '[用户]')
  return { text, hits }
}

export function hmacId(value, salt) {
  if (!salt) throw new Error('缺少 SOCIAL_HASH_SALT，无法生成假名标识')
  return createHmac('sha256', salt).update(String(value)).digest('hex').slice(0, 16)
}

function anonymizeNode(node, salt, stats) {
  if (Array.isArray(node)) return node.map((item) => anonymizeNode(item, salt, stats))
  if (!node || typeof node !== 'object') return node
  const out = {}
  for (const [key, value] of Object.entries(node)) {
    if (FORBIDDEN_PERSONAL_KEYS.has(key)) {
      stats.removedFields.add(key)
      stats.removedFieldCount += 1
      if (ID_KEYS.has(key) && value && salt) {
        out.pseudonym = hmacId(value, salt)
      }
      continue
    }
    if ((key === 'content' || key === 'title' || key === 'comment' || key === 'text') && typeof value === 'string') {
      const result = sanitizeText(value)
      stats.scrubbedText += result.hits
      out[key] = result.text
      continue
    }
    out[key] = anonymizeNode(value, salt, stats)
  }
  return out
}

export function anonymizeSocialData(data, options = {}) {
  const salt = options.salt ?? process.env.SOCIAL_HASH_SALT ?? ''
  const needsSalt = JSON.stringify(data).match(/"(nickname|user_name|nkname|uid|user_id|author_id|authorId|openid|unionid)"/)
  if (needsSalt && !salt) {
    throw new Error('输入包含用户标识字段，必须设置 SOCIAL_HASH_SALT 环境变量')
  }
  const stats = {
    removedFields: new Set(),
    removedFieldCount: 0,
    scrubbedText: 0,
  }
  const output = anonymizeNode(data, salt, stats)
  return {
    output,
    stats: {
      removedFieldCount: stats.removedFieldCount,
      removedFields: [...stats.removedFields].sort(),
      scrubbedText: stats.scrubbedText,
    },
  }
}

function processPath(inputPath, outputPath, salt) {
  const stat = statSync(inputPath)
  if (stat.isDirectory()) {
    mkdirSync(outputPath, { recursive: true })
    const summaries = []
    for (const name of readdirSync(inputPath)) {
      if (!name.endsWith('.json')) continue
      summaries.push({ file: name, ...processFile(join(inputPath, name), join(outputPath, name), salt) })
    }
    return { directory: inputPath, files: summaries }
  }
  return processFile(inputPath, outputPath, salt)
}

function processFile(inputFile, outputFile, salt) {
  const raw = JSON.parse(readFileSync(inputFile, 'utf8'))
  const { output, stats } = anonymizeSocialData(raw, { salt })
  if (outputFile) {
    mkdirSync(join(outputFile, '..'), { recursive: true })
    writeFileSync(outputFile, `${JSON.stringify(output, null, 2)}\n`, 'utf8')
  }
  return stats
}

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

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = parseArgs(process.argv.slice(2))
  const input = args.get('in')
  const output = args.get('out')
  if (!input || !output) {
    console.error('用法：node scripts/anonymize-social.mjs --in <文件或目录> --out <文件或目录>')
    process.exit(1)
  }
  try {
    const summary = processPath(resolve(input), resolve(output), process.env.SOCIAL_HASH_SALT ?? '')
    console.log(JSON.stringify(summary, null, 2))
  } catch (err) {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  }
}
