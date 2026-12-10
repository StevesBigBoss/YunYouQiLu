/**
 * 将快手公开搜索页/视频评论区的人工抽样结果导入为舆情演示数据。
 *
 * 说明：
 * - 输入为浏览器中可见的公开搜索结果与公开视频评论，不调用私有接口、不绕过登录或验证码。
 * - 每个话题保留公开视频评论区前排与滚动加载的评论样本（每话题最多 5 个视频、合计最多 80 条）。
 * - 快手页面只显示“X 天前 / X 个月前”等相对时间，日期按抓取日换算，可能存在数天误差。
 * - 作者昵称与账号链接不写入最终数据。
 * - 情感与关键词为本地词表启发式标注，仅用于演示。
 *
 * 输入目录中的文件格式（每个话题一个 JSON）：
 *   {
 *     "id": "kuaishou-01", "key": "山东旅游", "city": "济南",
 *     "searchUrl": "https://www.kuaishou.com/search/...",
 *     "videos": [{
 *       "caption": "...", "likesText": "⭐ 3236", "commentTotal": "164",
 *       "comments": [{ "content": "...", "dateText": "1 天前", "likesText": "0" }]
 *     }]
 *   }
 *
 * 用法：
 *   node scripts/import-kuaishou-social.mjs --in <目录> --out src/mock/socialOpinion.kuaishou.json
 *   node scripts/import-kuaishou-social.mjs --in <目录> --today 2026-12-09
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

const IN_DIR = path.resolve(ROOT, args.get('in') || 'scripts/data/kuaishou')
const OUT = path.resolve(ROOT, args.get('out') || 'src/mock/socialOpinion.kuaishou.json')
const TODAY = args.get('today') || new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

const TOPICS = [
  {
    id: 'kuaishou-01',
    key: '山东旅游',
    title: '快手山东旅游热议',
    city: '济南',
    keywords: ['山东', '济南', '青岛', '淄博', '泰安', '威海', '烟台', '日照', '台儿庄', '泰山', '崂山'],
  },
  {
    id: 'kuaishou-02',
    key: '青岛旅游',
    title: '快手青岛旅游热议',
    city: '青岛',
    keywords: ['青岛', '栈桥', '崂山', '八大关', '五四广场', '海鸥', '金沙滩'],
  },
  {
    id: 'kuaishou-03',
    key: '济南旅游',
    title: '快手济南旅游热议',
    city: '济南',
    keywords: ['济南', '趵突泉', '大明湖', '千佛山', '芙蓉街', '宽厚里', '泉城'],
  },
  {
    id: 'kuaishou-04',
    key: '泰山旅游',
    title: '快手泰山旅游热议',
    city: '泰安',
    keywords: ['泰山', '泰安', '红门', '南天门', '十八盘', '岱庙', '日出'],
  },
  {
    id: 'kuaishou-05',
    key: '淄博烧烤',
    title: '快手淄博烧烤热议',
    city: '淄博',
    keywords: ['淄博', '烧烤', '八大局', '小饼', '临淄', '周村', '博山'],
  },
  {
    id: 'kuaishou-06',
    key: '威海旅游',
    title: '快手威海旅游热议',
    city: '威海',
    keywords: ['威海', '刘公岛', '成山头', '猫头山', '荣成', '火炬八街', '那香海'],
  },
  {
    id: 'kuaishou-07',
    key: '烟台旅游',
    title: '快手烟台旅游热议',
    city: '烟台',
    keywords: ['烟台', '蓬莱', '养马岛', '长岛', '金沙滩', '烟台山', '龙口'],
  },
  {
    id: 'kuaishou-08',
    key: '日照旅游',
    title: '快手日照旅游热议',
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
  '好地方', '好想', '一定要去', '必须去', '没白来', '真漂亮', '好漂亮', '太漂亮',
  '美极了', '太美了', '好美', '真好看', '太好看', '挺美', '馋', '想吃', '流口水',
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
    '商业化', '网红', '打卡', '人少', '人多', '山东', '旅游', '旅行', '赶海', '爬山',
  ]),
]

const TOURISM_RE = /旅游|旅行|之旅|攻略|景点|景区|打卡|游玩|海边|沙滩|日出|日落|赶海|爬山|登山|烧烤|美食|博物馆|公园|古城|海岛|雪|金沙滩|八大局|蓬莱|泰山|崂山|栈桥|趵突泉|大明湖|泉城/
const VIDEO_BLOCK_RE = /商圈|扶梯|戴口罩|新闻|通报|事故|火灾|车祸|打架|纠纷|警方|偷拍|女生来回/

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

function daysAgo(date, days) {
  const time = new Date(`${date}T00:00:00Z`).getTime() - days * 86400000
  return new Date(time).toISOString().slice(0, 10)
}

function parseRelativeDate(text, today) {
  const value = String(text || '').trim()
  let match = value.match(/(\d+)\s*年前/)
  if (match) return daysAgo(today, Number(match[1]) * 365)
  match = value.match(/(\d+)\s*个月前/)
  if (match) return daysAgo(today, Number(match[1]) * 30)
  match = value.match(/(\d+)\s*月前/)
  if (match) return daysAgo(today, Number(match[1]) * 30)
  match = value.match(/(\d+)\s*周前/)
  if (match) return daysAgo(today, Number(match[1]) * 7)
  match = value.match(/(\d+)\s*天前/)
  if (match) return daysAgo(today, Number(match[1]))
  if (/昨天/.test(value)) return daysAgo(today, 1)
  if (/前天/.test(value)) return daysAgo(today, 2)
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

function mentionsCity(text) {
  return Object.values(CITY_ALIASES).some((aliases) => aliases.some((alias) => text.includes(alias)))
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

function meaningful(text) {
  const value = String(text || '').trim()
  const compact = value.replace(/\s+/g, '')
  if (compact.length < 2) return false
  if (/^[\d.,，。!！?？~～@#*、\-—…]+$/.test(compact)) return false
  if (compact.length > 4 && new Set(compact).size <= 2) return false
  const emoji = (value.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || []).length
  if (emoji > 12 && emoji / compact.length > 0.25) return false
  if (/这是免费的(这是免费的){2,}/.test(compact)) return false
  if (compact.length > 120 && !TOURISM_RE.test(compact) && !mentionsCity(compact)) return false
  return true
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
    .filter((file) => /^kuaishou-\d+\.json$/.test(file))
    .map((file) => path.join(IN_DIR, file))
  if (!files.length) throw new Error(`未在 ${IN_DIR} 找到 kuaishou-*.json 原始样本`)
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
    const videos = (source.videos || [])
      .filter((video) => video.caption && !VIDEO_BLOCK_RE.test(video.caption))
      .filter((video) => TOURISM_RE.test(video.caption) || mentionsCity(video.caption))
      .filter((video) => Array.isArray(video.comments) && video.comments.length > 0)
      .slice(0, 5)
    if (videos.length < 2) {
      console.warn(`跳过 ${config.key}：有效视频不足 2 个`)
      continue
    }
    const own = []
    for (const video of videos) {
      for (const item of video.comments) {
        const content = String(item.content || '').trim()
        if (!meaningful(content) || seenContent.has(content)) continue
        seenContent.add(content)
        own.push({
          id: '',
          topicId: config.id,
          platform: '快手',
          city: config.key === '山东旅游' ? cityOf(content, config.city) : config.city,
          sentiment: sentimentOf(content),
          content,
          keywords: keywordsOf(content, config.keywords),
          likes: parseCount(item.likesText),
          date: parseRelativeDate(item.dateText, TODAY),
        })
        if (own.length >= 80) break
      }
      if (own.length >= 80) break
    }
    if (own.length < 3) {
      console.warn(`跳过 ${config.key}：有效评论不足 3 条`)
      continue
    }
    own.forEach((comment, index) => {
      comment.id = `${config.id}-${String(index + 1).padStart(2, '0')}`
    })
    const cityCount = new Map()
    own.forEach((comment) => cityCount.set(comment.city, (cityCount.get(comment.city) || 0) + 1))
    const cities = [...cityCount.entries()].sort((a, b) => b[1] - a[1]).map(([city]) => city).slice(0, 4)
    const likes = videos.reduce((sum, video) => sum + parseCount(video.likesText), 0)
    const commentCount = videos.reduce((sum, video) => sum + parseCount(video.commentTotal), 0)
    topics.push({
      id: config.id,
      title: config.title,
      platform: '快手',
      heat: toWan(likes),
      posts: commentCount,
      views: 0,
      engagement: likes ? Number(((commentCount / likes) * 100).toFixed(1)) : 0,
      trend: trendOf(own),
      cities: cities.length ? cities : [config.city],
      keywords: config.keywords,
      sourceUrl: source.searchUrl || `https://www.kuaishou.com/search/${encodeURIComponent(config.key)}`,
    })
    comments.push(...own)
  }

  if (!topics.length) throw new Error('没有生成任何快手话题')

  const payload = {
    meta: {
      source: '快手',
      fetchedAt: `${TODAY}T00:00:00.000Z`,
      keywords: topics.map((topic) => topic.title),
      note: '快手公开搜索页与公开视频评论区；按话题选取公开视频，保留评论区前排与滚动加载的公开评论样本（每话题最多 5 个视频、合计最多 80 条）；作者昵称与账号链接未写入数据；评论时间按页面相对时间换算，情感与关键词为本地词表启发式标注。',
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
  console.log(`话题 ${topics.length} 个，评论样本 ${comments.length} 条`)
  console.log(`情感 正面 ${sentiment.positive} / 中性 ${sentiment.neutral} / 负面 ${sentiment.negative}`)
  console.log(`城市覆盖 ${new Set(comments.map((comment) => comment.city)).size} 个：${[...new Set(comments.map((comment) => comment.city))].join('、')}`)
  for (const topic of topics) {
    const own = comments.filter((comment) => comment.topicId === topic.id)
    console.log(`${topic.id} ${topic.title} n=${own.length} cities=${topic.cities.join('/')} heat=${topic.heat}`)
  }
}

main()
