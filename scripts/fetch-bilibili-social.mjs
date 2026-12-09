/**
 * 抓取哔哩哔哩公开搜索页与公开评论接口，生成舆情演示数据。
 *
 * 说明：
 * - 仅使用无需登录即可访问的公开页面/接口，不绕过登录、验证码或风控。
 * - 每个关键词取少量近一年视频，每个视频取公开热门根评论及其楼中楼（最多 4 页），并主动限速。
 * - 评论不带真实用户城市，城市字段按“评论/视频标题中提及的城市，否则按话题归属城市”归档。
 * - 情感与关键词为本地词表/分词启发式标注，仅用于演示。
 *
 * 用法：
 *   node scripts/fetch-bilibili-social.mjs
 *   node scripts/fetch-bilibili-social.mjs --out src/mock/socialOpinion.real.json
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

const args = new Map()
for (let i = 2; i < process.argv.length; i += 1) {
  const arg = process.argv[i]
  if (arg.startsWith('--')) {
    const key = arg.slice(2)
    const next = process.argv[i + 1]
    if (next && !next.startsWith('--')) {
      args.set(key, next)
      i += 1
    } else {
      args.set(key, 'true')
    }
  }
}

const OUT = path.resolve(ROOT, args.get('out') || 'src/mock/socialOpinion.real.json')
const VIDEOS_PER_TOPIC = Number(args.get('videos') || 6)
const SEARCH_LIMIT = Number(args.get('search') || Math.max(VIDEOS_PER_TOPIC * 2, 22))
const COMMENTS_PER_TOPIC = Number(args.get('comments') || 90)
const SUB_PAGES = Number(args.get('sub-pages') || 4)
const DELAY_MS = Number(args.get('delay') || 1500)
const MAX_DAYS = Number(args.get('days') || 365)
const MAX_TOPICS = Number(args.get('topics') || 34)
const ONLY = (args.get('only') || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean)
const SKIP_ZERO = args.has('skip-zero')
const DEBUG = args.has('debug')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const KEYWORDS = [
  {
    keyword: '济南旅游',
    city: '济南',
    terms: ['济南', '泉城', '趵突泉', '大明湖', '千佛山', '芙蓉街', '宽厚里'],
  },
  {
    keyword: '青岛旅游',
    city: '青岛',
    terms: ['青岛', '栈桥', '崂山', '五四广场', '八大关', '啤酒节', '金沙滩'],
  },
  {
    keyword: '淄博烧烤',
    city: '淄博',
    terms: ['淄博', '烧烤', '小饼', '八大局', '周村', '博山'],
  },
  {
    keyword: '东营黄河入海口',
    city: '东营',
    terms: ['东营', '黄河入海口', '黄河口', '湿地', '红海滩'],
  },
  {
    keyword: '潍坊风筝',
    city: '潍坊',
    terms: ['潍坊', '风筝', '世界风筝都', '青州', '十笏园'],
  },
  {
    keyword: '曲阜三孔',
    city: '济宁',
    terms: ['曲阜', '三孔', '孔庙', '孔府', '孔林', '济宁', '尼山'],
  },
  {
    keyword: '泰山旅游',
    city: '泰安',
    terms: ['泰山', '泰安', '岱庙', '红门', '南天门', '日出'],
  },
  {
    keyword: '威海旅游',
    city: '威海',
    terms: ['威海', '刘公岛', '火炬八街', '成山头', '那香海', '海驴岛'],
  },
  {
    keyword: '日照旅游',
    city: '日照',
    terms: ['日照', '万平口', '灯塔', '山海天', '赶海', '东夷小镇'],
  },
  {
    keyword: '临沂旅游',
    city: '临沂',
    terms: ['临沂', '沂蒙山', '萤火虫水洞', '地下大峡谷', '竹泉村', '琅琊'],
  },
  {
    keyword: '德州旅游',
    city: '德州',
    terms: ['德州', '扒鸡', '董子园', '齐河', '欧乐堡'],
  },
  {
    keyword: '聊城旅游',
    city: '聊城',
    terms: ['聊城', '东昌湖', '光岳楼', '山陕会馆', '运河'],
  },
  {
    keyword: '滨州旅游',
    city: '滨州',
    terms: ['滨州', '孙子兵法城', '魏集古村落', '鹤伴山', '黄河'],
  },
  {
    keyword: '蓬莱阁',
    city: '烟台',
    terms: ['蓬莱阁', '蓬莱', '烟台', '八仙过海', '长岛', '养马岛'],
  },
  {
    keyword: '曹州牡丹园',
    city: '菏泽',
    terms: ['曹州牡丹园', '曹州', '菏泽', '牡丹', '赵王河'],
  },
  {
    keyword: '枣庄旅游',
    city: '枣庄',
    terms: ['枣庄', '台儿庄', '古城', '运河', '微山湖', '铁道游击队'],
  },
  {
    keyword: '山东旅游',
    city: null,
    terms: ['山东', '旅游', '济南', '青岛', '淄博', '泰山', '烟台', '威海', '曲阜', '黄河', '齐鲁'],
  },
  {
    keyword: '山东美食',
    city: null,
    terms: ['山东', '美食', '鲁菜', '烧烤', '海鲜', '小吃', '煎饼', '把子肉', '淄博', '青岛', '济南'],
  },
  {
    keyword: '趵突泉',
    city: '济南',
    terms: ['趵突泉', '济南', '泉水', '大明湖', '泉城', '超然楼'],
  },
  {
    keyword: '青岛栈桥',
    city: '青岛',
    terms: ['栈桥', '青岛', '海水浴场', '八大关', '海鸥', '老城区'],
  },
  {
    keyword: '八大局',
    city: '淄博',
    terms: ['八大局', '淄博', '烧烤', '小饼', '紫米饼', '炒锅饼'],
  },
  {
    keyword: '台儿庄古城',
    city: '枣庄',
    terms: ['台儿庄', '古城', '枣庄', '运河', '夜景', '摇橹船'],
  },
  {
    keyword: '黄河口湿地',
    city: '东营',
    terms: ['黄河口', '湿地', '东营', '鸟浪', '红海滩', '入海口'],
  },
  {
    keyword: '长岛',
    city: '烟台',
    terms: ['长岛', '烟台', '蓬莱', '海岛', '海鸥', '九丈崖'],
  },
  {
    keyword: '青州古城',
    city: '潍坊',
    terms: ['青州', '古城', '潍坊', '偶园', '范公亭', '宋城'],
  },
  {
    keyword: '尼山圣境',
    city: '济宁',
    terms: ['尼山', '曲阜', '济宁', '孔子', '大学堂', '三孔'],
  },
  {
    keyword: '泰山日出',
    city: '泰安',
    terms: ['泰山', '日出', '夜爬', '泰安', '南天门', '十八盘'],
  },
  {
    keyword: '火炬八街',
    city: '威海',
    terms: ['火炬八街', '威海', '海边', '拍照', '那香海', '猫头山'],
  },
  {
    keyword: '万平口',
    city: '日照',
    terms: ['万平口', '日照', '海边', '日出', '赶海', '灯塔'],
  },
  {
    keyword: '沂蒙山',
    city: '临沂',
    terms: ['沂蒙山', '临沂', '云蒙', '龟蒙', '漂流', '玻璃桥'],
  },
  {
    keyword: '欧乐堡',
    city: '德州',
    terms: ['欧乐堡', '齐河', '德州', '乐园', '温泉', '亲子'],
  },
  {
    keyword: '东昌湖',
    city: '聊城',
    terms: ['东昌湖', '聊城', '光岳楼', '古城', '夜游', '运河'],
  },
  {
    keyword: '魏集古村落',
    city: '滨州',
    terms: ['魏集', '滨州', '古村落', '惠民', '小吃', '夜景'],
  },
  {
    keyword: '菏泽牡丹',
    city: '菏泽',
    terms: ['菏泽', '牡丹', '曹州', '牡丹园', '花期', '赏花'],
  },
]

const CITY_ALIASES = {
  济南: ['济南', '泉城', '趵突泉', '大明湖', '千佛山', '芙蓉街', '宽厚里', '把子肉'],
  青岛: ['青岛', '栈桥', '崂山', '五四广场', '八大关', '金沙滩', '青岛啤酒'],
  淄博: ['淄博', '八大局', '周村', '博山', '小饼', '淄博烧烤'],
  枣庄: ['枣庄', '台儿庄', '滕州', '微山湖'],
  东营: ['东营', '黄河入海口', '黄河口', '红海滩', '垦利'],
  烟台: ['烟台', '蓬莱', '长岛', '养马岛', '烟台山', '龙口', '招远'],
  潍坊: ['潍坊', '风筝', '青州', '寿光', '十笏园'],
  济宁: ['济宁', '曲阜', '三孔', '孔庙', '孔府', '孔林', '尼山', '微山湖', '梁山'],
  泰安: ['泰安', '泰山', '岱庙', '红门', '南天门', '肥城'],
  威海: ['威海', '刘公岛', '火炬八街', '成山头', '那香海', '海驴岛', '荣成'],
  日照: ['日照', '万平口', '灯塔', '山海天', '赶海', '东夷小镇', '五莲'],
  临沂: ['临沂', '沂蒙山', '萤火虫水洞', '地下大峡谷', '竹泉村', '琅琊', '沂水'],
  德州: ['德州', '扒鸡', '董子园', '齐河', '欧乐堡', '乐陵'],
  聊城: ['聊城', '东昌湖', '光岳楼', '山陕会馆', '临清'],
  滨州: ['滨州', '孙子兵法城', '魏集古村落', '鹤伴山', '惠民'],
  菏泽: ['菏泽', '牡丹', '曹州', '水浒好汉城', '单县', '郓城'],
}

const CITY_NAMES = Object.keys(CITY_ALIASES)

const POSITIVE_PHRASES = [
  '好吃', '好玩', '好看', '漂亮', '美丽', '美景', '很棒', '太棒', '真棒', '不错',
  '喜欢', '推荐', '值得', '满意', '舒服', '热情', '实惠', '方便', '干净', '惊艳',
  '绝了', '宝藏', '出片', '良心', '开心', '幸福', '感动', '期待', '支持', '想去',
  '还要来', '下次还来', '不虚此行', '不枉此行', '性价比高', '物超所值', '流连忘返',
  '太好了', '真不错', '挺好', '很美', '真好', '可爱', '热闹', '烟火气', '有特色',
  '强烈推荐', '值得一去', '值得来', '名不虚传', '很好', '友善', '好客', '便宜',
  '划算', '性价比', '太美', '绝美', '必去', '想念', '治愈', '放松', '惬意',
  '震撼', '壮观', '地道', '新鲜', '真诚', '淳朴', '不贵', '惊喜', '厉害',
  '优质', '津津有味', '最棒', '这么好', '顶级', '素质高', '欢迎', '烟火',
]

const NEGATIVE_PHRASES = [
  '难吃', '不好玩', '不好看', '失望', '避雷', '踩雷', '差评', '宰客', '坑人',
  '太坑', '很坑', '服务差', '态度差', '体验差', '管理差', '脏乱差', '商业化',
  '同质化', '照骗', '不值', '后悔', '无语', '恶心', '黑心', '欺客', '排队太久',
  '人太多', '太堵', '门票贵', '收费贵', '破旧', '无聊', '没意思', '糟糕', '差劲',
  '难受', '危险', '隐患', '投诉', '退款', '强制消费', '乱收费', '不好', '不行',
  '太差', '很差', '真差', '坑', '贵', '脏', '乱', '吵',
  '别去', '不要去', '没必要', '不值得', '不推荐', '踩坑', '坑爹', '太贵',
  '乱要价', '强买强卖', '环境差', '卫生差', '设施旧', '管理乱', '人挤人',
  '排长队', '堵车严重', '服务态度差', '没啥好玩的', '没什么好玩的', '没啥意思',
  '冷清', '萧条', '太商业', '商业化严重', '没特色', '千篇一律', '不值这个价',
  '劝退', '避坑', '坑外地人', '体验感差',
]

const NEGATION_RE = /[不没别无非]$/

const STOPWORDS = new Set([
  '的', '了', '是', '我', '你', '他', '她', '它', '我们', '你们', '他们', '她们',
  '这', '那', '这个', '那个', '这些', '那些', '一个', '一种', '一下', '一点',
  '什么', '怎么', '怎样', '为什么', '就是', '还是', '也是', '都是', '但是', '但',
  '因为', '所以', '如果', '而且', '然后', '现在', '已经', '没有', '不是', '可以',
  '感觉', '觉得', '知道', '时候', '地方', '东西', '真的', '非常', '特别', '比较',
  '有点', '一点', '一下', '还有', '以及', '对于', '关于', '通过', '进行', '这个',
  '那个', '自己', '大家', '朋友', '视频', '评论', 'up', 'UP', '主', 'up主',
  '哈哈哈', '哈哈', '呵呵', '嗯嗯', '啊啊', '真的', '确实', '其实', '不过',
  '直接', '然后', '最后', '现在', '今天', '昨天', '明天', '今年', '去年',
  '上来', '下来', '出来', '起来', '过来', '回去', '进去', '出去',
  '我是', '想用', '需要', '出了', '以后', '很多', '比如', '哪里', '下周', '准备',
  '差不多', '应该', '去了', '既有', '不明', '这么', '那么', '怎样', '如何',
  '是不是', '有没有', '推荐下', '求推荐', '想', '要', '会', '能', '可能',
])

const SEVERE_RE = /(傻逼|脑残|死妈|你妈|妈的|操你|艹|滚蛋|去死|贱人|婊子|狗东西)/
const META_RE = /(发条评论|老粉|互关|回关|三连|投币|来了来了|前排|签到)/
const PROMO_RE = /(抖音号|Douyin|dy号|小红书号|微信号|加V|加v|vx|VX|私信发我|私信我|加微信|代购|点击链接|优惠券|广告)/

const GENERIC_TOURISM_TERMS = [
  '旅游', '旅行', '景区', '景点', '攻略', '打卡', '好玩', '好吃', '美食', '烧烤',
  '海鲜', '门票', '酒店', '民宿', '排队', '人多', '服务', '体验', '推荐', '避雷',
  '值得', '失望', '宰客', '消费', '价格', '交通', '停车', '卫生', '环境', '拍照',
  '出片', '日出', '夜景', '海边', '古城', '博物馆', '烟火气', '小吃',
]

const ENTITY_TERMS = [
  '趵突泉', '大明湖', '千佛山', '芙蓉街', '宽厚里', '五龙潭', '黑虎泉', '珍珠泉', '泉城广场',
  '栈桥', '崂山', '八大关', '五四广场', '金沙滩', '青岛啤酒', '啤酒节',
  '八大局', '周村', '博山', '淄博烧烤', '小饼',
  '台儿庄', '微山湖', '运河古城',
  '黄河入海口', '黄河口', '红海滩',
  '蓬莱', '长岛', '养马岛', '烟台山',
  '风筝', '青州', '十笏园',
  '曲阜', '三孔', '孔庙', '孔府', '孔林', '尼山',
  '泰山', '岱庙', '南天门',
  '刘公岛', '火炬八街', '成山头', '那香海', '海驴岛',
  '万平口', '东夷小镇', '赶海',
  '沂蒙山', '萤火虫水洞', '地下大峡谷', '竹泉村', '琅琊古城',
  '扒鸡', '董子园', '欧乐堡',
  '东昌湖', '光岳楼', '山陕会馆',
  '孙子兵法城', '魏集古村落', '鹤伴山',
  '牡丹', '曹州', '水浒好汉城',
]

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

let cookie = ''

async function initCookie() {
  try {
    const res = await fetch('https://api.bilibili.com/x/frontend/finger/spi', {
      headers: { 'User-Agent': UA, Referer: 'https://www.bilibili.com/' },
      signal: AbortSignal.timeout(15000),
    })
    const json = await res.json()
    if (json?.data?.b_3) {
      cookie = `buvid3=${json.data.b_3}; buvid4=${json.data.b_4}`
    }
  } catch {
    // 公开接口通常不带 cookie 也可访问，失败时继续。
  }
}

function headers(extra = {}) {
  return {
    'User-Agent': UA,
    'Accept-Language': 'zh-CN,zh;q=0.9',
    Referer: 'https://www.bilibili.com/',
    ...(cookie ? { Cookie: cookie } : {}),
    ...extra,
  }
}

async function fetchText(url, tries = 3) {
  let lastErr
  for (let attempt = 0; attempt < tries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: headers(),
        signal: AbortSignal.timeout(20000),
      })
      if (res.status === 412 || res.status === 429) {
        console.warn(`  ! HTTP ${res.status} 限流，等待 60 秒后重试`)
        await sleep(60000)
        continue
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.text()
    } catch (err) {
      lastErr = err
      await sleep(1200 * (attempt + 1))
    }
  }
  throw lastErr || new Error('fetch failed')
}

async function fetchJson(url, referer = '', tries = 3) {
  let lastErr
  for (let attempt = 0; attempt < tries; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: headers(referer ? { Referer: referer } : {}),
        signal: AbortSignal.timeout(20000),
      })
      if (res.status === 412 || res.status === 429) {
        console.warn(`  ! HTTP ${res.status} 限流，等待 60 秒后重试`)
        await sleep(60000)
        continue
      }
      const json = await res.json()
      if (json?.code === -352 || json?.code === -412 || json?.code === -509) {
        console.warn(`  ! 接口风控 ${json.code}，等待 45 秒后重试`)
        await sleep(45000)
        continue
      }
      return json
    } catch (err) {
      lastErr = err
      await sleep(1200 * (attempt + 1))
    }
  }
  throw lastErr || new Error('fetch json failed')
}

function unescapeJsString(raw) {
  try {
    return JSON.parse(`"${raw}"`)
  } catch {
    return raw.replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\u002F/g, '/')
  }
}

function decodeHtml(text) {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
}

function cleanTitle(text) {
  return decodeHtml(text).replace(/<[^>]+>/g, '').trim()
}

/**
 * 搜索页 order=pubdate 版本会把结果序列化进一段 JS 数据，字段为 bvid/title/play/pubdate/tag/arcurl。
 * 这里按 bvid 出现位置切片，读取每个结果对象里的字面量字段。
 */
function parseSearchData(html) {
  const starts = [...html.matchAll(/bvid:"(BV[0-9A-Za-z]+)"/g)].map((m) => m.index)
  const results = []
  const seen = new Set()
  for (let i = 0; i < starts.length; i += 1) {
    const start = starts[i]
    const end = starts[i + 1] ?? start + 8000
    // 结果对象里 arcurl/aid 在 bvid 之前，标题等字段在 bvid 之后；分两段读取。
    const before = html.slice(Math.max(0, start - 1500), start)
    const after = html.slice(start, end)
    const bvid = after.match(/^bvid:"(BV[0-9A-Za-z]+)"/)?.[1]
    if (!bvid || seen.has(bvid)) continue
    const arcurls = [...before.matchAll(/arcurl:"http:\\u002F\\u002Fwww\.bilibili\.com\\u002Fvideo\\u002Fav(\d+)"/g)]
    const aid = Number(arcurls[arcurls.length - 1]?.[1] || 0)
    const titleRaw = after.match(/title:"((?:[^"\\]|\\.)*)"/)?.[1]
    const tagRaw = after.match(/tag:"((?:[^"\\]|\\.)*)"/)?.[1]
    const play = Number(after.match(/play:(\d+)/)?.[1] || 0)
    const pubdate = Number(after.match(/pubdate:(\d+)/)?.[1] || 0)
    if (!titleRaw || !aid) continue
    seen.add(bvid)
    results.push({
      bvid,
      aid,
      title: cleanTitle(unescapeJsString(titleRaw)),
      tag: tagRaw ? cleanTitle(unescapeJsString(tagRaw)) : '',
      play,
      pubdate,
    })
  }
  return results
}

/** 默认搜索页是服务端渲染的视频卡片，作为 order=pubdate 数据缺失时的兜底。 */
function parseSearchCards(html) {
  const results = []
  const seen = new Set()
  const re = /<h3[^>]*class="bili-video-card__info--tit"[^>]*title="([^"]*)"[^>]*>/g
  let match
  while ((match = re.exec(html))) {
    const before = html.slice(Math.max(0, match.index - 9000), match.index)
    const bvs = [...before.matchAll(/video\/(BV[0-9A-Za-z]+)\//g)]
    const bvid = bvs.length ? bvs[bvs.length - 1][1] : ''
    if (!bvid || seen.has(bvid)) continue
    seen.add(bvid)
    results.push({
      bvid,
      aid: 0,
      title: cleanTitle(match[1]),
      tag: '',
      play: 0,
      pubdate: 0,
    })
  }
  return results
}

function relevanceOf(video, terms) {
  const text = `${video.title} ${video.tag}`
  return terms.reduce((score, term) => (text.includes(term) ? score + 1 : score), 0)
}

async function searchVideos(keyword, terms) {
  const urls = [
    `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}&order=pubdate`,
    `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}&order=pubdate&page=2`,
    `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}&order=click`,
  ]
  const merged = new Map()
  for (const url of urls) {
    let html = ''
    try {
      html = await fetchText(url)
    } catch {
      continue
    }
    let results = parseSearchData(html)
    if (results.length < 3) {
      try {
        const fallback = await fetchText(`https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}`)
        results = parseSearchCards(fallback)
      } catch {
        results = []
      }
    }
    for (const video of results) {
      const old = merged.get(video.bvid)
      if (!old) {
        merged.set(video.bvid, { ...video })
      } else {
        old.play = old.play || video.play
        old.pubdate = old.pubdate || video.pubdate
        old.tag = old.tag || video.tag
        old.aid = old.aid || video.aid
      }
    }
    await sleep(DELAY_MS)
  }
  const rows = [...merged.values()]
    .map((video) => ({ ...video, relevance: relevanceOf(video, terms) }))
    // 至少命中两个词，过滤只提到城市名但与旅游无关的视频。
    .filter((video) => video.relevance >= 2)
  const minPubdate = Date.now() / 1000 - MAX_DAYS * 86400
  const fresh = rows.filter((video) => !video.pubdate || video.pubdate >= minPubdate)
  const pool = fresh.length >= VIDEOS_PER_TOPIC ? fresh : rows
  return pool
    .sort((a, b) => b.relevance - a.relevance || b.play - a.play || b.pubdate - a.pubdate)
    .slice(0, SEARCH_LIMIT)
}

function formatDate(seconds) {
  const date = new Date(seconds * 1000)
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function cleanComment(text) {
  return String(text || '')
    .replace(/\[[^\]]{1,12}\]/g, '')
    .replace(/@[^\s@]{1,24}/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function detectCity(text, fallbackCity) {
  const hit = new Map()
  for (const city of CITY_NAMES) {
    for (const alias of CITY_ALIASES[city]) {
      if (text.includes(alias)) {
        hit.set(city, (hit.get(city) || 0) + 1)
      }
    }
  }
  if (hit.size) {
    return [...hit.entries()].sort((a, b) => b[1] - a[1])[0][0]
  }
  return fallbackCity || ''
}

function sentimentOf(text) {
  // “求推荐/推荐下”是咨询，不是正向评价；先置换掉，避免把提问判成正面。
  const normalized = text.replace(/求推荐|推荐下|推荐一下|有推荐|推荐吗|推荐什么/g, '咨询')
  let score = 0
  for (const phrase of POSITIVE_PHRASES) {
    let from = 0
    while (true) {
      const idx = normalized.indexOf(phrase, from)
      if (idx < 0) break
      const before = normalized.slice(Math.max(0, idx - 2), idx)
      score += NEGATION_RE.test(before) ? -1 : 1
      from = idx + phrase.length
    }
  }
  for (const phrase of NEGATIVE_PHRASES) {
    let from = 0
    while (true) {
      const idx = normalized.indexOf(phrase, from)
      if (idx < 0) break
      const before = normalized.slice(Math.max(0, idx - 2), idx)
      score += NEGATION_RE.test(before) ? 1 : -1
      from = idx + phrase.length
    }
  }
  if (score > 0) return 'positive'
  if (score < 0) return 'negative'
  return 'neutral'
}

/**
 * 词云只保留可解释的旅游实体与体验维度，避免分词把“看到/开头/爸爸”等口语词带进来。
 */
const KEYWORD_TERMS = [...new Set([
  ...CITY_NAMES,
  ...Object.values(CITY_ALIASES).flat(),
  ...ENTITY_TERMS,
  '泉水', '海边', '古城', '门票', '排队', '服务', '交通', '停车', '卫生', '环境',
  '拍照', '出片', '夜景', '日出', '云海', '美食', '海鲜', '小吃', '民宿', '酒店',
  '攻略', '性价比', '烟火气', '商业化', '免费', '好玩', '好吃', '好看', '漂亮',
  '推荐', '值得', '避雷', '失望', '宰客', '便宜', '实惠', '人多', '人少', '堵车',
  '天气', '冬天', '夏天', '秋天', '春天', '大学生', '亲子', '情侣', '打卡', '咖啡',
  '啤酒', '烧烤', '小饼', '羊棒骨', '烩菜', '琉璃', '陶瓷', '风筝', '牡丹', '黄河',
  '湿地', '鸟浪', '泰山', '孔庙', '三孔', '游船', '护城河', '超然楼', '老舍', '泉城',
  '齐鲁', '山东', '旅游', '旅行',
])]

function keywordsOf(text) {
  const hits = KEYWORD_TERMS
    .filter((term) => term.length >= 2 && text.includes(term))
    .sort((a, b) => b.length - a.length)
  const out = []
  for (const term of hits) {
    if (out.some((kept) => kept.includes(term) || term.includes(kept))) continue
    out.push(term)
    if (out.length >= 4) break
  }
  return out
}

async function fetchVideoMeta(video) {
  const json = await fetchJson(`https://api.bilibili.com/x/web-interface/view?bvid=${video.bvid}`)
  if (json?.code !== 0 || !json.data) throw new Error(`view ${json?.code}`)
  const data = json.data
  return {
    ...video,
    aid: data.aid || video.aid,
    title: data.title || video.title,
    pubdate: data.pubdate || video.pubdate,
    stat: data.stat || {},
    ownerMid: data.owner?.mid || 0,
  }
}

function normalizeReply(reply, video) {
  return {
    rpid: String(reply.rpid),
    likes: Number(reply.like || 0),
    ctime: Number(reply.ctime || 0),
    message: cleanComment(reply.content?.message),
    isUp: Number(reply.mid || 0) === video.ownerMid,
  }
}

async function fetchSubReplies(video, root, maxPages) {
  const out = []
  const totalPages = Math.min(
    Math.max(Math.ceil(Number(root.rcount || 0) / 20), 1),
    maxPages,
  )
  for (let page = 1; page <= totalPages; page += 1) {
    const url = `https://api.bilibili.com/x/v2/reply/reply?type=1&oid=${video.aid}&root=${root.rpid}&pn=${page}&ps=20`
    const json = await fetchJson(url, `https://www.bilibili.com/video/${video.bvid}/`)
    if (json?.code !== 0) break
    const replies = Array.isArray(json.data?.replies) ? json.data.replies : []
    if (!replies.length) break
    out.push(...replies)
    if (page < totalPages) await sleep(DELAY_MS)
  }
  return out
}

/**
 * 旧版公开评论接口每次返回 3 条热门根评论，但每条根评论的楼中楼可以通过
 * /x/v2/reply/reply 完整分页。这里同时采集根评论与楼中楼，避免只拿到 3 条。
 */
async function fetchComments(video) {
  const url = `https://api.bilibili.com/x/v2/reply?type=1&oid=${video.aid}&pn=1&ps=20&sort=2`
  const json = await fetchJson(url, `https://www.bilibili.com/video/${video.bvid}/`)
  if (json?.code !== 0) return []
  const roots = Array.isArray(json.data?.replies) ? json.data.replies : []
  const replies = []
  for (const root of roots) {
    replies.push(root)
    if (Number(root.rcount || 0) > 0) {
      await sleep(DELAY_MS)
      replies.push(...await fetchSubReplies(video, root, SUB_PAGES))
    }
  }
  return replies.map((reply) => normalizeReply(reply, video)).filter((reply) =>
    reply.rpid && reply.ctime > 0 && reply.message)
}

/**
 * 评论相关性打分：
 * 搜索阶段已经保证视频与关键词相关，因此评论只要命中城市/景点/旅游词/情感词，
 * 或是足够长的实质内容，就视为该话题下的有效样本；纯表情、口号和广告仍会剔除。
 */
function commentScore(text, config) {
  const terms = config.city ? [...CITY_ALIASES[config.city], ...config.terms] : config.terms
  let score = 0
  if (terms.some((term) => term.length >= 2 && text.includes(term))) score += 3
  if (CITY_NAMES.some((city) => text.includes(city))) score += 1
  if (GENERIC_TOURISM_TERMS.some((term) => text.includes(term))) score += 1
  if (POSITIVE_PHRASES.some((term) => text.includes(term))) score += 1
  if (NEGATIVE_PHRASES.some((term) => text.includes(term))) score += 1
  return score
}

function selectComments(rawComments, config) {
  const now = Date.now() / 1000
  const minTime = now - MAX_DAYS * 86400
  const seen = new Set()
  const rows = []
  const rejected = { stale: 0, short: 0, severe: 0, meta: 0, punct: 0, irrelevant: 0, duplicate: 0, city: 0 }
  for (const comment of rawComments) {
    if (comment.ctime < minTime || comment.ctime > now + 86400) { rejected.stale += 1; continue }
    if (comment.message.length < 4 || comment.message.length > 220) { rejected.short += 1; continue }
    if (SEVERE_RE.test(comment.message)) { rejected.severe += 1; continue }
    if (META_RE.test(comment.message) || PROMO_RE.test(comment.message)) { rejected.meta += 1; continue }
    if (comment.message.replace(/[\p{P}\p{S}\d\s]/gu, '').length < 2) { rejected.punct += 1; continue }
    const score = commentScore(comment.message, config)
    if (score < 1 && comment.message.length < 14) { rejected.irrelevant += 1; continue }
    if (seen.has(comment.message)) { rejected.duplicate += 1; continue }
    const city = detectCity(comment.message, detectCity(comment.videoTitle, config.city || '济南'))
    if (!city) { rejected.city += 1; continue }
    seen.add(comment.message)
    const keywords = keywordsOf(comment.message)
    rows.push({
      id: `bili-${comment.rpid}`,
      topicId: '',
      platform: '哔哩哔哩',
      city,
      sentiment: sentimentOf(comment.message),
      content: comment.message,
      keywords,
      likes: comment.likes,
      date: formatDate(comment.ctime),
    })
  }
  if (DEBUG) console.log(`  过滤明细：${JSON.stringify(rejected)}`)
  return rows
    .sort((a, b) => b.likes - a.likes || b.date.localeCompare(a.date))
    .slice(0, COMMENTS_PER_TOPIC)
}

function topKeywords(comments, fallbackTerms) {
  const counter = new Map()
  for (const comment of comments) {
    for (const word of new Set(comment.keywords)) {
      counter.set(word, (counter.get(word) || 0) + 1)
    }
  }
  const words = [...counter.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .slice(0, 6)
  for (const term of fallbackTerms) {
    if (words.length >= 6) break
    if (term.length >= 2 && !words.includes(term)) words.push(term)
  }
  return words.slice(0, 6)
}

async function crawlTopic(config, index, usedRpids) {
  const videos = await searchVideos(config.keyword, config.terms)
  if (DEBUG) console.log(`  搜索命中 ${videos.length} 个视频：${videos.map((v) => v.title.slice(0, 24)).join(' / ')}`)
  if (!videos.length) return null
  // 搜索页结果较多，先按相关度与播放量取候选，再查视频详情；避免为每个搜索结果都发请求。
  const candidateLimit = Math.min(videos.length, Math.max(VIDEOS_PER_TOPIC + 3, 10))
  const candidates = [...videos]
    .sort((a, b) => b.relevance - a.relevance || b.play - a.play || b.pubdate - a.pubdate)
    .slice(0, candidateLimit)
  if (DEBUG) console.log(`  候选视频 ${candidates.length} 个`)
  const detailed = []
  for (const video of candidates) {
    try {
      detailed.push(await fetchVideoMeta(video))
      await sleep(DELAY_MS)
    } catch (err) {
      console.warn(`  ! 视频信息失败 ${video.bvid}: ${err.message}`)
    }
  }
  if (!detailed.length) return null

  // 优先保留评论量大的视频，但优先从近一年发布的视频中选，保证评论时效。
  const minPubdate = Date.now() / 1000 - MAX_DAYS * 86400
  const fresh = detailed.filter((video) => !video.pubdate || video.pubdate >= minPubdate)
  const pool = fresh.length ? fresh : detailed
  let selected = [...pool].sort((a, b) =>
    Number(b.stat.reply || 0) - Number(a.stat.reply || 0)
    || b.relevance - a.relevance
    || Number(b.stat.view || 0) - Number(a.stat.view || 0))
  if (SKIP_ZERO) selected = selected.filter((video) => Number(video.stat.reply || 0) > 0)
  selected = selected.slice(0, VIDEOS_PER_TOPIC)
  if (DEBUG) {
    console.log(`  选取视频 ${selected.length} 个：${selected.map((v) => `${v.bvid}(${v.stat.reply || 0}评)`).join(' / ')}`)
  }

  const rawComments = []
  const seenRpid = new Set()
  const rawLimit = Math.max(COMMENTS_PER_TOPIC * 6, 300)
  for (let i = 0; i < selected.length; i += 1) {
    const video = selected[i]
    try {
      // 热门根评论 + 完整楼中楼；同一 rpid 只保留一次。
      const rows = await fetchComments(video)
      for (const comment of rows) {
        if (seenRpid.has(comment.rpid) || usedRpids.has(comment.rpid)) continue
        seenRpid.add(comment.rpid)
        rawComments.push({ ...comment, videoTitle: video.title })
      }
      if (DEBUG) console.log(`    评论 ${video.bvid}：${rows.length} 条（累计 ${rawComments.length}）`)
      if (rawComments.length >= rawLimit) break
    } catch (err) {
      console.warn(`  ! 评论失败 ${video.bvid}: ${err.message}`)
    }
    await sleep(DELAY_MS)
  }

  const comments = selectComments(rawComments, config)
  if (DEBUG) console.log(`  原始评论 ${rawComments.length} 条，筛选后 ${comments.length} 条`)
  if (comments.length < 4) return null

  const topicId = `bili-${String(index + 1).padStart(2, '0')}`
  comments.forEach((comment) => { comment.topicId = topicId })

  const cityCount = new Map()
  comments.forEach((comment) => cityCount.set(comment.city, (cityCount.get(comment.city) || 0) + 1))
  const cities = [...cityCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([city]) => city)
    .slice(0, 4)

  const totalViews = selected.reduce((sum, video) => sum + Number(video.stat.view || 0), 0)
  const totalPosts = selected.reduce((sum, video) => sum + Number(video.stat.reply || 0), 0)
  const totalLikes = selected.reduce((sum, video) => sum + Number(video.stat.like || 0), 0)
  const totalShares = selected.reduce((sum, video) => sum + Number(video.stat.share || 0), 0)
  const engagement = totalViews ? ((totalLikes + totalPosts + totalShares) / totalViews) * 100 : 0

  const dates = comments.map((comment) => comment.date).sort()
  const lastDate = dates[dates.length - 1]
  const trend = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const time = new Date(`${lastDate}T00:00:00Z`).getTime() - offset * 86400000
    const day = new Date(time).toISOString().slice(0, 10)
    trend.push(comments.filter((comment) => comment.date === day).length)
  }

  const topic = {
    id: topicId,
    title: config.keyword,
    platform: '哔哩哔哩',
    heat: Number((totalViews / 10000).toFixed(1)),
    posts: totalPosts,
    views: totalViews,
    engagement: Number(engagement.toFixed(1)),
    trend,
    cities,
    keywords: topKeywords(comments, [...config.terms, config.keyword]),
  }
  return { topic, comments }
}

async function main() {
  const activeKeywords = ONLY.length
    ? KEYWORDS.filter((config) => ONLY.includes(config.keyword))
    : KEYWORDS
  console.log('Bilibili 公开数据抓取开始')
  console.log(`关键词 ${activeKeywords.length} 个，每话题最多 ${VIDEOS_PER_TOPIC} 个视频、${COMMENTS_PER_TOPIC} 条评论；每条根评论最多补 ${SUB_PAGES} 页楼中楼`)
  await initCookie()

  const topics = []
  const comments = []
  const usedConfigs = []
  const usedRpids = new Set()
  for (let i = 0; i < activeKeywords.length && topics.length < MAX_TOPICS; i += 1) {
    const config = activeKeywords[i]
    console.log(`[${i + 1}/${activeKeywords.length}] ${config.keyword}`)
    try {
      const result = await crawlTopic(config, topics.length, usedRpids)
      if (!result) {
        console.log('  - 有效评论不足，跳过')
        continue
      }
      topics.push(result.topic)
      comments.push(...result.comments)
      result.comments.forEach((comment) => usedRpids.add(comment.id.replace('bili-', '')))
      usedConfigs.push(config.keyword)
      const sentiment = result.comments.reduce((acc, comment) => {
        acc[comment.sentiment] += 1
        return acc
      }, { positive: 0, neutral: 0, negative: 0 })
      console.log(`  + ${result.comments.length} 条评论，城市 ${result.topic.cities.join('/')}，情感 ${sentiment.positive}/${sentiment.neutral}/${sentiment.negative}`)
    } catch (err) {
      console.warn(`  ! 抓取失败: ${err.message}`)
    }
    await sleep(DELAY_MS)
  }

  if (!topics.length) {
    console.error('没有抓到有效数据，未写入文件。')
    process.exitCode = 1
    return
  }

  const payload = {
    meta: {
      source: '哔哩哔哩',
      fetchedAt: new Date().toISOString(),
      keywords: usedConfigs,
      note: '哔哩哔哩公开搜索页、公开热门评论及楼中楼接口；每个话题取近一年视频的热门根评论与楼中楼样本，评论城市按文本/视频标题提及城市或话题归属城市归档，情感与关键词为本地词表启发式标注。',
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
  console.log('---')
  console.log(`写入 ${OUT}`)
  console.log(`话题 ${topics.length} 个，评论 ${comments.length} 条`)
  console.log(`情感 正面 ${sentiment.positive} / 中性 ${sentiment.neutral} / 负面 ${sentiment.negative}`)
  console.log(`城市覆盖 ${new Set(comments.map((comment) => comment.city)).size} 个`)
  console.log(`日期范围 ${comments.map((comment) => comment.date).sort()[0]} ~ ${comments.map((comment) => comment.date).sort().slice(-1)[0]}`)
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
