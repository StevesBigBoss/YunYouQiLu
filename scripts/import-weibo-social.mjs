/**
 * 将微博公开搜索页的帖子正文样本导入为舆情演示数据。
 *
 * 说明：
 * - 输入为浏览器中可见的公开搜索结果，不调用私有接口、不绕过登录或验证码。
 * - 每个话题保留首屏公开帖子样本（最多 20 条），作者昵称与账号链接不写入最终数据。
 * - 微博帖子正文不等同于评论；本数据集仅作为公开舆情样本使用。
 * - 日期按页面显示的“X月X日 / X年前 / 昨天”等文本换算，可能存在时区或跨年误差。
 * - 情感与关键词为本地词表启发式标注，仅用于演示。
 *
 * 输入目录中的文件格式（每个话题一个 JSON）：
 *   {
 *     "id": "weibo-01", "key": "山东旅游", "city": "济南",
 *     "searchUrl": "https://s.weibo.com/weibo?q=...",
 *     "items": [{ "mid": "...", "content": "...", "dateText": "12月01日 10:48",
 *                 "reposts": 3, "comments": 30, "likes": 26 }]
 *   }
 *
 * 用法：
 *   node scripts/import-weibo-social.mjs --in <目录> --out src/mock/socialOpinion.weibo.json
 *   node scripts/import-weibo-social.mjs --in <目录> --today 2026-12-09
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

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

const IN_DIR = path.resolve(ROOT, args.get('in') || 'scripts/data/weibo')
const OUT = path.resolve(ROOT, args.get('out') || 'src/mock/socialOpinion.weibo.json')
const TODAY = args.get('today') || new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

const TOPICS = [
  {
    id: 'weibo-01',
    key: '山东旅游',
    title: '山东旅游热议',
    city: '济南',
    keywords: ['山东', '济南', '青岛', '淄博', '泰安', '威海', '烟台', '日照', '台儿庄', '泰山', '崂山'],
  },
  {
    id: 'weibo-02',
    key: '青岛旅游',
    title: '青岛旅游热议',
    city: '青岛',
    keywords: ['青岛', '栈桥', '崂山', '八大关', '五四广场', '海鸥', '金沙滩'],
  },
  {
    id: 'weibo-03',
    key: '济南旅游',
    title: '济南旅游热议',
    city: '济南',
    keywords: ['济南', '趵突泉', '大明湖', '千佛山', '芙蓉街', '宽厚里', '泉城'],
  },
  {
    id: 'weibo-04',
    key: '泰山旅游',
    title: '泰山旅游热议',
    city: '泰安',
    keywords: ['泰山', '泰安', '红门', '南天门', '十八盘', '岱庙', '日出'],
  },
  {
    id: 'weibo-05',
    key: '淄博烧烤',
    title: '淄博烧烤热议',
    city: '淄博',
    keywords: ['淄博', '烧烤', '八大局', '小饼', '临淄', '周村', '博山'],
  },
  {
    id: 'weibo-06',
    key: '威海旅游',
    title: '威海旅游热议',
    city: '威海',
    keywords: ['威海', '刘公岛', '成山头', '猫头山', '荣成', '火炬八街', '那香海'],
  },
  {
    id: 'weibo-07',
    key: '烟台旅游',
    title: '烟台旅游热议',
    city: '烟台',
    keywords: ['烟台', '蓬莱', '养马岛', '长岛', '金沙滩', '烟台山', '龙口'],
  },
  {
    id: 'weibo-08',
    key: '日照旅游',
    title: '日照旅游热议',
    city: '日照',
    keywords: ['日照', '万平口', '灯塔', '山海天', '赶海', '东夷小镇', '五莲'],
  },
]

const CITY_ALIASES = {
  济南: ['济南', '泉城', '趵突泉', '大明湖', '千佛山', '芙蓉街', '宽厚里', '五龙潭', '黑虎泉'],
  青岛: ['青岛', '栈桥', '崂山', '五四广场', '八大关', '金沙滩', '奥帆'],
  淄博: ['淄博', '八大局', '周村', '博山', '临淄', '淄博烧烤'],
  枣庄: ['枣庄', '台儿庄', '滕州', '微山湖'],
  东营: ['东营', '黄河入海口', '黄河口', '红海滩', '垦利'],
  烟台: ['烟台', '蓬莱', '长岛', '养马岛', '烟台山', '龙口', '金沙滩'],
  潍坊: ['潍坊', '风筝', '青州', '寿光', '十笏园'],
  济宁: ['济宁', '曲阜', '三孔', '孔庙', '孔府', '孔林', '尼山', '梁山'],
  泰安: ['泰安', '泰山', '岱庙', '红门', '南天门', '十八盘'],
  威海: ['威海', '刘公岛', '火炬八街', '成山头', '那香海', '海驴岛', '荣成', '猫头山'],
  日照: ['日照', '万平口', '灯塔', '山海天', '赶海', '东夷小镇', '五莲'],
  临沂: ['临沂', '沂蒙山', '萤火虫水洞', '地下大峡谷', '竹泉村', '琅琊', '沂水'],
  德州: ['德州', '扒鸡', '董子园', '齐河', '欧乐堡', '乐陵'],
  聊城: ['聊城', '东昌湖', '光岳楼', '山陕会馆', '临清'],
  滨州: ['滨州', '孙子兵法城', '魏集古村落', '鹤伴山', '惠民'],
  菏泽: ['菏泽', '牡丹', '曹州', '水浒好汉城', '单县', '郓城'],
}

const POSITIVE_PHRASES = [
  '好吃', '好玩', '好看', '漂亮', '美丽', '特别美', '很美', '真美', '美景', '很棒', '太棒',
  '不错', '喜欢', '推荐', '值得', '满意', '舒服', '热情', '实惠', '方便', '干净', '惊艳',
  '绝了', '宝藏', '出片', '良心', '开心', '幸福', '感动', '期待', '支持', '想去', '还要来',
  '下次还来', '不虚此行', '性价比高', '物超所值', '流连忘返', '真不错', '挺好', '真好',
  '热闹', '烟火气', '有特色', '强烈推荐', '值得一去', '名不虚传', '很好', '友善', '好客',
  '便宜', '划算', '性价比', '太美', '绝美', '必去', '想念', '治愈', '放松', '惬意',
  '震撼', '壮观', '地道', '新鲜', '真诚', '淳朴', '不贵', '惊喜', '厉害', '优质',
  '最棒', '顶级', '欢迎', '合理', '清楚', '完整',
]

const NEGATIVE_PHRASES = [
  '难吃', '不好玩', '不好看', '失望', '避雷', '踩雷', '差评', '宰客', '坑人', '太坑',
  '很坑', '服务差', '态度差', '体验差', '管理差', '脏乱差', '商业化', '同质化', '照骗',
  '不值', '后悔', '无语', '恶心', '黑心', '欺客', '排队太久', '人太多', '太堵',
  '门票贵', '收费贵', '破旧', '无聊', '没意思', '糟糕', '差劲', '难受', '危险', '隐患',
  '投诉', '退款', '强制消费', '乱收费', '不好', '不行', '太差', '很差', '真差', '坑',
  '贵', '脏', '乱', '吵', '别去', '不要去', '没必要', '不值得', '不推荐', '踩坑',
  '坑爹', '太贵', '乱要价', '强买强卖', '环境差', '卫生差', '设施旧', '管理乱',
  '人挤人', '排长队', '堵车严重', '服务态度差', '没啥好玩的', '没什么好玩的',
  '没啥意思', '冷清', '萧条', '太商业', '商业化严重', '没特色', '千篇一律',
  '不值这个价', '劝退', '避坑', '坑外地人', '体验感差', '去不了', '花钱',
]

const KEYWORD_TERMS = [
  ...new Set([
    ...Object.keys(CITY_ALIASES),
    ...Object.values(CITY_ALIASES).flat(),
    '5A景区', '景区', '景点', '公园', '古城', '海岛', '海边', '海景', '日出', '日落',
    '门票', '免费', '预约', '排队', '交通', '公交', '高铁', '自驾', '停车', '住宿',
    '酒店', '民宿', '美食', '烧烤', '小饼', '海鲜', '小吃', '咖啡', '啤酒', '攻略',
    '路线', '行程', '拍照', '出片', '夜景', '天气', '阴天', '冬天', '夏天', '亲子',
    '孩子', '老人', '自驾游', '穷游', '性价比', '消费', '干净', '方便', '服务',
    '商业化', '网红', '打卡', '人少', '人多', '山东', '旅游', '旅行',
  ]),
]

function parseCount(text) {
  if (text === null || text === undefined) return 0
  const match = String(text).replace(/,/g, '').match(/([\d.]+)\s*(万|亿)?/)
  if (!match) return 0
  const value = Number.parseFloat(match[1])
  if (match[2] === '万') return Math.round(value * 10000)
  if (match[2] === '亿') return Math.round(value * 100000000)
  return Math.round(value)
}

function toWan(value) {
  return Number((value / 10000).toFixed(2))
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function daysAgo(date, days) {
  const time = new Date(`${date}T00:00:00Z`).getTime() - days * 86400000
  return new Date(time).toISOString().slice(0, 10)
}

function parseWeiboDate(text, today) {
  const value = String(text || '').trim()
  if (!value) return today
  let match = value.match(/(\d{4})年(\d{1,2})月(\d{1,2})日/)
  if (match) return `${match[1]}-${pad(match[2])}-${pad(match[3])}`
  match = value.match(/(\d{1,2})月(\d{1,2})日/)
  if (match) {
    const year = Number(today.slice(0, 4))
    const month = pad(match[1])
    const day = pad(match[2])
    const current = `${year}-${month}-${day}`
    return current > today ? `${year - 1}-${month}-${day}` : current
  }
  match = value.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (match) return `${match[1]}-${pad(match[2])}-${pad(match[3])}`
  if (/昨天/.test(value)) return daysAgo(today, 1)
  if (/前天/.test(value)) return daysAgo(today, 2)
  if (/今天|刚刚|分钟前|小时前/.test(value)) return today
  match = value.match(/(\d+)\s*天前/)
  if (match) return daysAgo(today, Number(match[1]))
  return today
}

function cityOf(text, fallback) {
  let best = null
  for (const [city, aliases] of Object.entries(CITY_ALIASES)) {
    for (const alias of aliases) {
      const index = text.indexOf(alias)
      if (index < 0) continue
      if (!best || index < best.index) best = { city, index }
    }
  }
  return best ? best.city : fallback
}

function sentimentOf(text) {
  const normalized = text.replace(/求推荐|推荐下|推荐一下|有推荐|推荐吗|推荐什么/g, '咨询')
  let score = 0
  for (const phrase of POSITIVE_PHRASES) {
    let from = 0
    while (true) {
      const index = normalized.indexOf(phrase, from)
      if (index < 0) break
      const before = normalized.slice(Math.max(0, index - 2), index)
      score += /不|没|无|别/.test(before) ? -1 : 1
      from = index + phrase.length
    }
  }
  for (const phrase of NEGATIVE_PHRASES) {
    let from = 0
    while (true) {
      const index = normalized.indexOf(phrase, from)
      if (index < 0) break
      const before = normalized.slice(Math.max(0, index - 2), index)
      score += /不|没|无|别/.test(before) ? 1 : -1
      from = index + phrase.length
    }
  }
  if (score > 0) return 'positive'
  if (score < 0) return 'negative'
  return 'neutral'
}

function keywordsOf(text, fallback) {
  const hits = KEYWORD_TERMS
    .filter((term) => term.length >= 2 && text.includes(term))
    .sort((a, b) => b.length - a.length)
  const out = []
  for (const term of hits) {
    if (out.some((kept) => kept.includes(term) || term.includes(kept))) continue
    out.push(term)
    if (out.length >= 4) break
  }
  return out.length ? out : fallback.slice(0, 4)
}

function trendOf(comments) {
  const last = comments.map((comment) => comment.date).sort().slice(-1)[0] || TODAY
  return Array.from({ length: 7 }, (_, index) => {
    const day = daysAgo(last, 6 - index)
    return comments.filter((comment) => comment.date === day).length
  })
}

function readRawFiles() {
  const files = fs.readdirSync(IN_DIR)
    .filter((file) => /^weibo-\d+\.json$/.test(file))
    .map((file) => path.join(IN_DIR, file))
  if (!files.length) throw new Error(`未在 ${IN_DIR} 找到 weibo-*.json 原始样本`)
  return files.map((file) => JSON.parse(fs.readFileSync(file, 'utf8')))
}

function main() {
  const raw = readRawFiles()
  const byId = new Map(raw.map((item) => [item.id, item]))
  const topics = []
  const comments = []
  const seenContent = new Set()

  for (const config of TOPICS) {
    const source = byId.get(config.id)
    if (!source) {
      console.warn(`跳过 ${config.key}：未找到原始样本`)
      continue
    }
    const kept = (source.items || [])
      .filter((item) => item.content && item.content.trim().length >= 10)
      .filter((item) => {
        const value = item.content.trim()
        if (seenContent.has(value)) return false
        seenContent.add(value)
        return true
      })
      .slice(0, 20)
    if (kept.length < 3) {
      console.warn(`跳过 ${config.key}：有效帖子不足 3 条`)
      continue
    }
    const own = kept.map((item, index) => ({
      id: `${config.id}-${String(index + 1).padStart(2, '0')}`,
      topicId: config.id,
      platform: '微博',
      city: cityOf(item.content, config.city),
      sentiment: sentimentOf(item.content),
      content: item.content.trim(),
      keywords: keywordsOf(item.content, config.keywords),
      likes: parseCount(item.likes),
      date: parseWeiboDate(item.dateText, TODAY),
    }))
    const cityCount = new Map()
    own.forEach((comment) => cityCount.set(comment.city, (cityCount.get(comment.city) || 0) + 1))
    const cities = [...cityCount.entries()].sort((a, b) => b[1] - a[1]).map(([city]) => city).slice(0, 4)
    const likes = own.reduce((sum, comment) => sum + comment.likes, 0)
    const commentCount = kept.reduce((sum, item) => sum + parseCount(item.comments), 0)
    topics.push({
      id: config.id,
      title: config.title,
      platform: '微博',
      heat: toWan(likes || commentCount),
      posts: commentCount,
      views: 0,
      engagement: likes ? Number(((commentCount / likes) * 100).toFixed(1)) : 0,
      trend: trendOf(own),
      cities: cities.length ? cities : [config.city],
      keywords: config.keywords,
      sourceUrl: source.searchUrl || `https://s.weibo.com/weibo?q=${encodeURIComponent(config.key)}`,
    })
    comments.push(...own)
  }

  if (!topics.length) throw new Error('没有生成任何微博话题')

  const payload = {
    meta: {
      source: '微博',
      fetchedAt: `${TODAY}T00:00:00.000Z`,
      keywords: topics.map((topic) => topic.title),
      note: '微博公开搜索页帖子正文样本；按话题采集首屏公开帖子（每话题最多 20 条），不调用私有接口、不绕过登录或验证码；作者昵称与账号链接未写入数据；帖子正文不等同于评论，仅作公开舆情样本；日期按页面显示换算，情感与关键词为本地词表启发式标注。',
    },
    topics,
    comments,
  }

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')

  const sentiment = comments.reduce((acc, comment) => {
    acc[comment.sentiment] += 1
    return acc
  }, { positive: 0, neutral: 0, negative: 0 })
  console.log(`写入 ${OUT}`)
  console.log(`话题 ${topics.length} 个，帖子样本 ${comments.length} 条`)
  console.log(`情感 正面 ${sentiment.positive} / 中性 ${sentiment.neutral} / 负面 ${sentiment.negative}`)
  console.log(`城市覆盖 ${new Set(comments.map((comment) => comment.city)).size} 个：${[...new Set(comments.map((comment) => comment.city))].join('、')}`)
  for (const topic of topics) {
    const own = comments.filter((comment) => comment.topicId === topic.id)
    console.log(`${topic.id} ${topic.title} n=${own.length} cities=${topic.cities.join('/')} heat=${topic.heat}`)
  }
}

main()
