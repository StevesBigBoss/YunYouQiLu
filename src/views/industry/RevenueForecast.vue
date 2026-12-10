<template>
  <div class="revenue-forecast">
    <div class="stat-row">
      <StatCard :title="t('排除年份')" :value="excludedYearsText" icon="close" />
      <StatCard :title="t('留出年份')" :value="holdoutYearsText" icon="check" />
      <StatCard :title="t('OLS 斜率')" :value="model.slope" :decimals="4" icon="trend-up" />
      <StatCard :title="t('OLS 截距')" :value="model.intercept" :decimals="3" icon="build" />
      <StatCard :title="t('OLS MAPE')" :value="forecast.metrics.ols.mape_pct" :unit="t('%')" :decimals="2" icon="trend-up" />
      <StatCard :title="t('朴素基线 MAPE')" :value="forecast.metrics.naive.mape_pct" :unit="t('%')" :decimals="2" icon="news" />
      <StatCard
        v-for="item in forecastEntries"
        :key="item.year"
        :title="t('{year} 预测', { year: item.year })"
        :value="item.value_100m_cny"
        :unit="t('亿元')"
        :decimals="2"
        icon="coin"
      />
    </div>

    <div class="common-card pi-strip">
      <span class="pi-title">{{ t('95% 预测区间') }}</span>
      <span v-for="item in forecastEntries" :key="item.year" class="pi-item">
        {{ t('{year}：{value} 亿元（95% PI {low} – {high}）', {
          year: item.year,
          value: formatNumber(item.value_100m_cny),
          low: formatNumber(item.pi95_low_100m_cny),
          high: formatNumber(item.pi95_high_100m_cny),
        }) }}
      </span>
    </div>

    <div class="chart-grid">
      <ChartCard :title="t('青岛国内游客量（万人次）')" :option="visitorOption" height="300px" />
      <ChartCard :title="t('青岛国内旅游收入（亿元）')" :option="revenueOption" height="300px" />
      <ChartCard :title="t('OLS 拟合与 {span} 预测', { span: forecastSpan })" :option="fitOption" height="320px" />
      <ChartCard :title="t('留出年份误差对比')" :option="errorOption" height="320px" />
    </div>

    <div class="common-card">
      <div class="card-title">{{ t('留出年份与预测明细') }}</div>
      <p class="card-note">{{ t('留出年份用于检验 OLS 与朴素基线（上一年延续）的误差，预测年份给出 95% 预测区间。') }}</p>
      <table class="common-table">
        <thead>
          <tr>
            <th>{{ t('年份') }}</th>
            <th>{{ t('实际值（亿元）') }}</th>
            <th>{{ t('OLS 预测（亿元）') }}</th>
            <th>{{ t('OLS 误差') }}</th>
            <th>{{ t('朴素预测（亿元）') }}</th>
            <th>{{ t('朴素误差') }}</th>
            <th>{{ t('95% 区间（亿元）') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in tableRows" :key="row.year">
            <td>{{ row.year }}</td>
            <td class="num">{{ row.actual }}</td>
            <td class="num">{{ row.ols }}</td>
            <td class="num">{{ row.olsError }}</td>
            <td class="num">{{ row.naive }}</td>
            <td class="num">{{ row.naiveError }}</td>
            <td class="num">{{ row.pi }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import StatCard from '../../components/common/StatCard.vue'
import ChartCard from '../../components/common/ChartCard.vue'
import { qingdaoForecast, qingdaoRevenueHistory } from '../../api/analytics'
import { themeAccent, themeAccentAlpha, themeColors, themeLegend } from '../../config/theme'
import { t } from '../../config/i18n'

interface ForecastEntry {
  year: number
  value_100m_cny: number
  pi95_low_100m_cny: number
  pi95_high_100m_cny: number
}

interface ForecastTableRow {
  year: number
  actual: string
  ols: string
  olsError: string
  naive: string
  naiveError: string
  pi: string
}

interface AxisTooltipParam {
  name: string
  dataIndex: number
  value: number | null
  seriesName?: string
  marker?: string
}

const forecast = qingdaoForecast
const model = forecast.model
const palette = themeColors()

const historyByYear = new Map(qingdaoRevenueHistory.map((row) => [row.year, row]))

const forecastEntries: ForecastEntry[] = Object.entries(forecast.forecasts)
  .map(([year, point]) => ({
    year: Number(year),
    value_100m_cny: point.value_100m_cny,
    pi95_low_100m_cny: point.pi95_low_100m_cny,
    pi95_high_100m_cny: point.pi95_high_100m_cny,
  }))
  .sort((a, b) => a.year - b.year)

const forecastByYear = new Map(forecastEntries.map((item) => [item.year, item]))

const historyYears = qingdaoRevenueHistory.map((row) => row.year)
const firstYear = Math.min(...historyYears)
const lastHistoryYear = Math.max(...historyYears)

const historyYearList = Array.from(
  { length: lastHistoryYear - firstYear + 1 },
  (_, index) => firstYear + index,
)
const lastForecastYear = forecastEntries.length
  ? forecastEntries[forecastEntries.length - 1].year
  : lastHistoryYear
const timelineYears = Array.from(
  { length: lastForecastYear - firstYear + 1 },
  (_, index) => firstYear + index,
)

const excludedYearsText = forecast.excluded_years.join(' / ')
const holdoutYearsText = forecast.holdout.map((row) => row.year).join(' / ')

const forecastSpan = computed(() =>
  forecastEntries.length
    ? `${forecastEntries[0].year}–${forecastEntries[forecastEntries.length - 1].year}`
    : '—',
)

function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function formatSignedPercent(value: number): string {
  const sign = value > 0 ? '+' : ''
  return `${sign}${formatNumber(value)}%`
}

function visitorOf(year: number): number | null {
  const value = forecast.visitors[String(year)]
  return value === undefined ? null : value
}

function revenueOf(year: number): number | null {
  const row = historyByYear.get(year)
  return row && row.revenue_100m_cny !== null ? row.revenue_100m_cny : null
}

const yearAxisLabels = (years: number[], isMissing: (year: number) => boolean) =>
  years.map((year) => (isMissing(year) ? `${year} (n.a.)` : String(year)))

const visitorYears = historyYearList
const visitorValues = visitorYears.map((year) => visitorOf(year))

const visitorOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'axis',
    formatter: (params: AxisTooltipParam[]) => {
      const index = params[0]?.dataIndex ?? 0
      const year = visitorYears[index]
      const value = visitorValues[index]
      return `${year}<br/>${t('国内游客量')}：${
        value === null ? t('暂无数据（n.a.）') : `${formatNumber(value)} ${t('万人次')}`
      }`
    },
  },
  grid: { left: 56, right: 20, top: 28, bottom: 40 },
  xAxis: {
    type: 'category',
    data: yearAxisLabels(visitorYears, (year) => visitorOf(year) === null),
    axisLabel: { interval: 0, fontSize: 10, rotate: 24 },
  },
  yAxis: { type: 'value', name: t('万人次') },
  series: [
    {
      name: t('国内游客量'),
      type: 'bar',
      barWidth: '52%',
      data: visitorValues,
      itemStyle: { color: themeAccentAlpha(0.65), borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: 'top', fontSize: 9 },
    },
  ],
}))

const revenueValues = historyYearList.map((year) => revenueOf(year))

const revenueOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'axis',
    formatter: (params: AxisTooltipParam[]) => {
      const index = params[0]?.dataIndex ?? 0
      const year = historyYearList[index]
      const value = revenueValues[index]
      return `${year}<br/>${t('国内旅游收入')}：${
        value === null ? t('暂无数据（n.a.）') : `${formatNumber(value)} ${t('亿元')}`
      }`
    },
  },
  grid: { left: 56, right: 20, top: 28, bottom: 40 },
  xAxis: {
    type: 'category',
    data: yearAxisLabels(historyYearList, (year) => revenueOf(year) === null),
    axisLabel: { interval: 0, fontSize: 10, rotate: 24 },
  },
  yAxis: { type: 'value', name: t('亿元') },
  series: [
    {
      name: t('国内旅游收入'),
      type: 'bar',
      barWidth: '52%',
      data: revenueValues,
      itemStyle: { color: themeAccentAlpha(0.65), borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: 'top', fontSize: 9 },
    },
  ],
}))

const actualRevenue = timelineYears.map((year) => revenueOf(year))
const olsFitted = timelineYears.map((year) =>
  Number((model.slope * year + model.intercept).toFixed(2)),
)

const fitOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'axis',
    formatter: (params: AxisTooltipParam[]) => {
      const index = params[0]?.dataIndex ?? 0
      const year = timelineYears[index]
      const lines = [`<b>${year}</b>`]
      const actual = actualRevenue[index]
      lines.push(`${t('实际收入')}：${actual === null ? '—' : `${formatNumber(actual)} ${t('亿元')}`}`)
      lines.push(`${t('OLS 拟合')}：${formatNumber(olsFitted[index])} ${t('亿元')}`)
      const point = forecastByYear.get(year)
      if (point) {
        lines.push(
          `${t('95% PI')}：${formatNumber(point.pi95_low_100m_cny)} – ${formatNumber(point.pi95_high_100m_cny)}`,
        )
      }
      return lines.join('<br/>')
    },
  },
  legend: { bottom: 0, textStyle: { color: themeLegend() } },
  grid: { left: 56, right: 20, top: 28, bottom: 52 },
  xAxis: {
    type: 'category',
    data: timelineYears.map((year) => String(year)),
    axisLabel: { interval: 1, fontSize: 10 },
  },
  yAxis: { type: 'value', name: t('亿元') },
  series: [
    {
      name: t('实际收入'),
      type: 'bar',
      barWidth: '42%',
      data: actualRevenue,
      itemStyle: { color: themeAccentAlpha(0.5), borderRadius: [4, 4, 0, 0] },
    },
    {
      name: t('OLS 拟合'),
      type: 'line',
      symbolSize: 5,
      data: olsFitted,
      lineStyle: { color: themeAccent(), width: 2 },
      itemStyle: { color: themeAccent() },
    },
    {
      name: t('95% 预测区间下界'),
      type: 'line',
      stack: t('95% PI'),
      symbol: 'none',
      data: timelineYears.map((year) => forecastByYear.get(year)?.pi95_low_100m_cny ?? null),
      lineStyle: { opacity: 0 },
      areaStyle: { opacity: 0 },
    },
    {
      name: t('95% 预测区间'),
      type: 'line',
      stack: t('95% PI'),
      symbol: 'none',
      data: timelineYears.map((year) => {
        const point = forecastByYear.get(year)
        return point ? Number((point.pi95_high_100m_cny - point.pi95_low_100m_cny).toFixed(2)) : null
      }),
      lineStyle: { opacity: 0 },
      areaStyle: { color: themeAccentAlpha(0.35), opacity: 0.3 },
    },
  ],
}))

const holdoutYears = forecast.holdout.map((row) => String(row.year))

const errorOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'axis',
    valueFormatter: (value: number) => `${value}%`,
  },
  legend: { bottom: 0, textStyle: { color: themeLegend() } },
  grid: { left: 56, right: 20, top: 28, bottom: 52 },
  xAxis: { type: 'category', data: holdoutYears, axisLabel: { fontSize: 11 } },
  yAxis: { type: 'value', name: t('误差（%）') },
  series: [
    {
      name: t('OLS 误差'),
      type: 'bar',
      barWidth: '30%',
      data: forecast.holdout.map((row) => row.ols_error_pct),
      itemStyle: { color: palette[0], borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: 'top', fontSize: 10, formatter: '{c}%' },
    },
    {
      name: t('朴素误差'),
      type: 'bar',
      barWidth: '30%',
      data: forecast.holdout.map((row) => row.naive_error_pct),
      itemStyle: { color: palette[1], borderRadius: [4, 4, 0, 0] },
      label: { show: true, position: 'bottom', fontSize: 10, formatter: '{c}%' },
    },
  ],
}))

const tableRows: ForecastTableRow[] = [
  ...forecast.holdout.map((row) => ({
    year: row.year,
    actual: formatNumber(row.actual_100m_cny),
    ols: formatNumber(row.ols_forecast_100m_cny),
    olsError: formatSignedPercent(row.ols_error_pct),
    naive: formatNumber(row.naive_forecast_100m_cny),
    naiveError: formatSignedPercent(row.naive_error_pct),
    pi: '—',
  })),
  ...forecastEntries.map((item) => ({
    year: item.year,
    actual: '—',
    ols: formatNumber(item.value_100m_cny),
    olsError: '—',
    naive: '—',
    naiveError: '—',
    pi: `${formatNumber(item.pi95_low_100m_cny)} – ${formatNumber(item.pi95_high_100m_cny)}`,
  })),
]
</script>

<style scoped>
.revenue-forecast {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.stat-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}
.chart-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.pi-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 22px;
  padding: 12px 16px;
}
.pi-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}
.pi-item {
  font-size: 13px;
  color: var(--text-primary);
  font-family: 'DIN', 'Arial', sans-serif;
}
.card-note {
  margin: -4px 0 10px;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-muted);
}
.num {
  font-family: 'DIN', 'Arial', sans-serif;
}
</style>