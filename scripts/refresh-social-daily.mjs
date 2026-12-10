/**
 * 舆情数据按日刷新入口。
 *
 * 默认流程：
 *   1. 运行 scripts/fetch-bilibili-social.mjs，重抓哔哩哔哩公开搜索/评论；
 *   2. 如果提供 --douyin <目录>，运行 scripts/import-douyin-social.mjs 导入当日抖音公开样本；
 *   3. 如果提供 --weibo <目录>，运行 scripts/import-weibo-social.mjs 导入当日微博公开样本；
 *   4. 如果提供 --kuaishou <目录>，运行 scripts/import-kuaishou-social.mjs 导入当日快手公开样本；
 *   5. 校验四个数据集的结构、ID 唯一性与话题关联；
 *   6. 可选 --build，校验通过后执行 npm run build。
 *
 * 用法：
 *   node scripts/refresh-social-daily.mjs --douyin scripts/data/douyin --weibo scripts/data/weibo --kuaishou scripts/data/kuaishou --build
 *   node scripts/refresh-social-daily.mjs --skip-bilibili
 *
 * 说明：抖音/微博/快手登录态页面存在签名/风控，且平台条款通常不允许自动化批量抓取；
 * 因此这里只导入人工抽样/官方导出后的公开样本，不做登录态自动爬取。
 */

import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const TODAY = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

const args = new Map()
for (let i = 2; i < process.argv.length; i += 1) {
  const arg = process.argv[i]
  if (!arg.startsWith('--')) continue
  const key = arg.slice(2)
  const next = process.argv[i + 1]
  if (next && !next.startsWith('--')) {
    args.set(key, next)
    i += 1
  } else {
    args.set(key, 'true')
  }
}

const BILIBILI_OUT = path.resolve(ROOT, args.get('bilibili-out') || 'src/mock/socialOpinion.real.json')
const DOUYIN_OUT = path.resolve(ROOT, args.get('douyin-out') || 'src/mock/socialOpinion.douyin.json')
const WEIBO_OUT = path.resolve(ROOT, args.get('weibo-out') || 'src/mock/socialOpinion.weibo.json')
const KUAISHOU_OUT = path.resolve(ROOT, args.get('kuaishou-out') || 'src/mock/socialOpinion.kuaishou.json')
const DOUYIN_IN = args.get('douyin') ? path.resolve(ROOT, args.get('douyin')) : ''
const WEIBO_IN = args.get('weibo') ? path.resolve(ROOT, args.get('weibo')) : ''
const KUAISHOU_IN = args.get('kuaishou') ? path.resolve(ROOT, args.get('kuaishou')) : ''
const BILIBILI_WORK = args.has('skip-bilibili') ? BILIBILI_OUT : `${BILIBILI_OUT}.tmp`
const DOUYIN_WORK = DOUYIN_IN ? `${DOUYIN_OUT}.tmp` : DOUYIN_OUT
const WEIBO_WORK = WEIBO_IN ? `${WEIBO_OUT}.tmp` : WEIBO_OUT
const KUAISHOU_WORK = KUAISHOU_IN ? `${KUAISHOU_OUT}.tmp` : KUAISHOU_OUT
const TEMP_FILES = [BILIBILI_WORK, DOUYIN_WORK, WEIBO_WORK, KUAISHOU_WORK].filter((file) => file.endsWith('.tmp'))

function run(label, command, commandArgs) {
  console.log(`\n[${label}] ${command} ${commandArgs.join(' ')}`)
  const result = spawnSync(command, commandArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: command === 'npm' && process.platform === 'win32',
  })
  if (result.status !== 0) {
    throw new Error(`${label} 失败，退出码 ${result.status}`)
  }
}

function validate(file, label) {
  if (!fs.existsSync(file)) throw new Error(`${label} 文件不存在：${file}`)
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!data.meta || !Array.isArray(data.topics) || !Array.isArray(data.comments)) {
    throw new Error(`${label} 缺少 meta/topics/comments`)
  }
  const topicIds = new Set()
  for (const topic of data.topics) {
    if (!topic.id || topicIds.has(topic.id)) throw new Error(`${label} 话题 ID 重复或为空：${topic.id}`)
    topicIds.add(topic.id)
    if (!['抖音', '微博', '小红书', '快手', '哔哩哔哩'].includes(topic.platform)) {
      throw new Error(`${label} 话题平台非法：${topic.id} ${topic.platform}`)
    }
  }
  const commentIds = new Set()
  for (const comment of data.comments) {
    if (!comment.id || commentIds.has(comment.id)) throw new Error(`${label} 评论 ID 重复或为空：${comment.id}`)
    commentIds.add(comment.id)
    if (!topicIds.has(comment.topicId)) throw new Error(`${label} 评论关联不存在的话题：${comment.id} -> ${comment.topicId}`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(comment.date)) throw new Error(`${label} 评论日期格式错误：${comment.id} ${comment.date}`)
  }
  const sentiment = data.comments.reduce((acc, comment) => {
    acc[comment.sentiment] = (acc[comment.sentiment] || 0) + 1
    return acc
  }, {})
  console.log(`[校验] ${label}: ${data.topics.length} 个话题 / ${data.comments.length} 条评论 / 情感 ${JSON.stringify(sentiment)}`)
  return data
}

try {
  if (!args.has('skip-bilibili')) {
    run('哔哩哔哩', process.execPath, [path.join(__dirname, 'fetch-bilibili-social.mjs'), '--out', BILIBILI_WORK])
  } else {
    console.log('[哔哩哔哩] 已跳过（--skip-bilibili）')
  }

  if (DOUYIN_IN) {
    run('抖音', process.execPath, [
      path.join(__dirname, 'import-douyin-social.mjs'),
      '--in', DOUYIN_IN,
      '--out', DOUYIN_WORK,
      '--today', TODAY,
    ])
  } else {
    console.log('[抖音] 未提供 --douyin 目录，保留现有样本')
  }

  if (WEIBO_IN) {
    run('微博', process.execPath, [
      path.join(__dirname, 'import-weibo-social.mjs'),
      '--in', WEIBO_IN,
      '--out', WEIBO_WORK,
      '--today', TODAY,
    ])
  } else {
    console.log('[微博] 未提供 --weibo 目录，保留现有样本')
  }

  if (KUAISHOU_IN) {
    run('快手', process.execPath, [
      path.join(__dirname, 'import-kuaishou-social.mjs'),
      '--in', KUAISHOU_IN,
      '--out', KUAISHOU_WORK,
      '--today', TODAY,
    ])
  } else {
    console.log('[快手] 未提供 --kuaishou 目录，保留现有样本')
  }

  // 先写入 .tmp 并校验，全部通过后再替换正式数据，避免抓取异常破坏现有样本。
  const bilibili = validate(BILIBILI_WORK, '哔哩哔哩')
  const douyin = validate(DOUYIN_WORK, '抖音')
  const weibo = validate(WEIBO_WORK, '微博')
  const kuaishou = validate(KUAISHOU_WORK, '快手')
  const datasets = [bilibili, douyin, weibo, kuaishou]

  const allTopicIds = new Set(datasets.flatMap((dataset) => dataset.topics).map((topic) => topic.id))
  const allCommentIds = new Set(datasets.flatMap((dataset) => dataset.comments).map((comment) => comment.id))
  const totalTopics = datasets.reduce((sum, dataset) => sum + dataset.topics.length, 0)
  const totalComments = datasets.reduce((sum, dataset) => sum + dataset.comments.length, 0)
  if (allTopicIds.size !== totalTopics) throw new Error('跨数据集话题 ID 冲突')
  if (allCommentIds.size !== totalComments) throw new Error('跨数据集评论 ID 冲突')

  if (BILIBILI_WORK !== BILIBILI_OUT) fs.renameSync(BILIBILI_WORK, BILIBILI_OUT)
  if (DOUYIN_WORK !== DOUYIN_OUT) fs.renameSync(DOUYIN_WORK, DOUYIN_OUT)
  if (WEIBO_WORK !== WEIBO_OUT) fs.renameSync(WEIBO_WORK, WEIBO_OUT)
  if (KUAISHOU_WORK !== KUAISHOU_OUT) fs.renameSync(KUAISHOU_WORK, KUAISHOU_OUT)

  console.log(`\n[完成] 合并后 ${totalTopics} 个话题 / ${totalComments} 条评论`)

  if (args.has('build')) {
    run('构建', 'npm', ['run', 'build'])
  }
} catch (error) {
  TEMP_FILES.forEach((file) => {
    try { fs.rmSync(file, { force: true }) } catch { /* ignore cleanup failure */ }
  })
  console.error(`\n[失败] ${error.message}`)
  process.exitCode = 1
}
