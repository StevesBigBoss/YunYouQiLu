import { get } from '../lib/http.mjs'
import { writeRaw } from '../lib/store.mjs'

export const id = 'alerts'
export const title = '山东气象预警（中国天气网）'

const URL = 'https://product.weather.com.cn/alarm/grepalarm_cn.php'
const REFERER = 'https://www.weather.com.cn/alarm/newalarmlist.shtml?areaId=10112'
const SHANDONG_PREFIX = '10112'

const CITIES = [
  '济南', '青岛', '淄博', '枣庄', '东营', '烟台', '潍坊', '济宁',
  '泰安', '威海', '日照', '临沂', '德州', '聊城', '滨州', '菏泽',
]

const TYPE_CODES = {
  '01': '台风', '02': '暴雨', '03': '暴雪', '04': '寒潮', '05': '大风',
  '06': '沙尘暴', '07': '高温', '08': '干旱', '09': '雷电', '10': '冰雹',
  '11': '霜冻', '12': '大雾', '13': '霾', '14': '道路结冰', '15': '森林火险',
  '16': '雷雨大风', '17': '沙尘',
}

const LEVEL_CODES = { '01': '蓝色', '02': '黄色', '03': '橙色', '04': '红色' }

function cityOf(text) {
  return CITIES.find((city) => text.includes(city)) ?? ''
}

function parseTime(stamp) {
  const m = String(stamp).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/)
  return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}` : ''
}

function parseAlert(row) {
  const [areaName, file, lng, lat, issued] = row
  const title = row[6] ?? ''
  const fileMatch = String(file).match(/^(\d+)-(\d{14})-(\d{2})(\d{2})\.html$/)
  const typeCode = fileMatch?.[3] ?? ''
  const levelCode = fileMatch?.[4] ?? ''
  const type = TYPE_CODES[typeCode]
    ?? title.match(/(?:发布)?(.+?)(?:蓝色|黄色|橙色|红色)预警/)?.[1]
    ?? ''
  const level = LEVEL_CODES[levelCode]
    ?? title.match(/(蓝色|黄色|橙色|红色)预警/)?.[1]
    ?? ''
  const city = cityOf(areaName)
  const issuedAt = parseTime(fileMatch?.[2] ?? '')
    || parseTime(String(issued).split('_')[1])
  return {
    id: String(file).replace(/\.html$/, ''),
    areaId: fileMatch?.[1] ?? '',
    areaName,
    city,
    type,
    level,
    title,
    issuedAt,
    lng: Number(lng) || null,
    lat: Number(lat) || null,
    url: `https://www.weather.com.cn/alarm/newalarmcontent.shtml?file=${file}`,
  }
}

export async function run() {
  const res = await get(URL, { referer: REFERER })
  writeRaw(id, 'grepalarm-cn', res.text, 'js')
  const raw = res.text.slice(res.text.indexOf('=') + 1).replace(/;\s*$/, '')
  const json = JSON.parse(raw)
  const alerts = (json.data ?? [])
    .filter((row) => String(row[1]).startsWith(SHANDONG_PREFIX))
    .map(parseAlert)
    .sort((a, b) => (a.issuedAt < b.issuedAt ? 1 : -1))
  return {
    records: alerts.length,
    problems: [],
    data: {
      source: '中国天气网 预警信息（product.weather.com.cn）',
      note: '仅保留山东境内（区划编号 10112 开头）生效中的气象预警；预警内容以发布单位原文为准',
      fetchedAt: new Date().toISOString(),
      count: alerts.length,
      alerts,
    },
  }
}
