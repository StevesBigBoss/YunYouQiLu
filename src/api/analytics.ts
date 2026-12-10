import cityAnalyticsJson from '../../data/analytics/city_analytics.json'
import qingdaoForecastJson from '../../data/analytics/qingdao_forecast.json'
import qingdaoRevenueCsv from '../../data/real/qingdao_tourism_revenue.csv?raw'
import type {
  CityAnalyticsSnapshot,
  QingdaoForecastSnapshot,
  QingdaoRevenueYear,
} from '../types/analytics'

export const cityAnalytics = cityAnalyticsJson as unknown as CityAnalyticsSnapshot
export const qingdaoForecast = qingdaoForecastJson as unknown as QingdaoForecastSnapshot

function parseNumber(raw: string): number | null {
  const text = raw.trim()
  if (!text) return null
  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

function parseRevenueCsv(csv: string): QingdaoRevenueYear[] {
  const lines = csv.split(/\r?\n/).filter((line) => line.trim().length > 0)
  const rows: QingdaoRevenueYear[] = []
  for (const line of lines.slice(1)) {
    const cells = line.split(',')
    const year = Number(cells[0])
    if (!Number.isFinite(year)) continue
    rows.push({
      year,
      visitors_10k: parseNumber(cells[1]),
      revenue_100m_cny: parseNumber(cells[2]),
      note: cells.slice(3).join(',').trim(),
    })
  }
  return rows.sort((a, b) => a.year - b.year)
}

// 收入历史序列（2016/2017 在年鉴中缺失，解析后为 null）
export const qingdaoRevenueHistory: QingdaoRevenueYear[] = parseRevenueCsv(qingdaoRevenueCsv)