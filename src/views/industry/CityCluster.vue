<template>
  <div class="city-cluster">
    <div class="stat-row">
      <StatCard :title="t('覆盖城市数')" :value="cityAnalytics.cities.length" :unit="t('个')" icon="global" />
      <StatCard :title="t('最优簇数 k')" :value="kmeans.selected_k" icon="industry" />
      <StatCard :title="t('K-means 轮廓系数')" :value="kmeans.silhouette" :decimals="4" icon="trend-up" />
      <StatCard :title="t('SAE 重建 MSE')" :value="sae.reconstruction_mse" :decimals="4" icon="build" />
      <StatCard :title="t('相对基线下降')" :value="sae.reconstruction_reduction_pct" :unit="t('%')" :decimals="2" icon="trend-up" />
      <StatCard :title="t('SOM 量化误差')" :value="som.quantization_error" :decimals="3" icon="fire" />
    </div>

    <div class="chart-grid">
      <ChartCard :title="t('K-means 聚类结果')" :option="clusterScatterOption" height="300px" />
      <ChartCard :title="t('K 值选择曲线')" :option="kCurveOption" height="300px" />
      <ChartCard :title="t('SOM 4×4 网格命中分布')" :option="somHeatOption" height="300px" />
      <ChartCard :title="t('稀疏自编码器编码矩阵')" :option="saeHeatOption" height="300px">
        <template #extra>
          <span class="chart-extra">{{ saeSummary }}</span>
        </template>
      </ChartCard>
    </div>

    <div class="common-card">
      <div class="card-title">{{ t('城市明细') }}</div>
      <p class="card-note">{{ t('按 K-means 簇排序，展示各城市的聚类归属、SOM 网格位置、SAE 编码与簇均关键指标。') }}</p>
      <table class="common-table">
        <thead>
          <tr>
            <th>{{ t('城市') }}</th>
            <th>{{ t('K-means 簇') }}</th>
            <th>{{ t('SOM 网格位置') }}</th>
            <th>{{ t('SAE 编码') }}</th>
            <th>{{ t('簇均游客（万人次）') }}</th>
            <th>{{ t('簇均收入（亿元）') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in cityRows" :key="row.city">
            <td>{{ row.city }}</td>
            <td>
              <span class="cluster-tag" :style="{ background: clusterColor(row.cluster), color: '#fff' }">
                {{ t('簇 {n}', { n: row.cluster }) }}
              </span>
            </td>
            <td class="num">{{ somLabel(row) }}</td>
            <td class="num code-cell">{{ formatCode(row.saeCode) }}</td>
            <td class="num">{{ formatNumber(row.clusterMeanVisitors) }}</td>
            <td class="num">{{ formatNumber(row.clusterMeanRevenue) }}</td>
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
import { cityAnalytics } from '../../api/analytics'
import { themeAccent, themeAccentAlpha, themeColors, themeLegend, themeTitle } from '../../config/theme'
import { t } from '../../config/i18n'

interface CityClusterRow {
  city: string
  cluster: number
  somRow: number
  somColumn: number
  somNode: number
  saeCode: number[]
  clusterMeanVisitors: number
  clusterMeanRevenue: number
}

interface ScatterTooltipParam {
  value: [string, string]
}

interface ScatterLabelParam {
  data: { cluster: number }
}

interface HeatmapTooltipParam {
  value: [number, number, number]
}

const kmeans = cityAnalytics.kmeans
const som = cityAnalytics.som
const sae = cityAnalytics.sparse_autoencoder

const palette = themeColors()
const clusterIndexes = Array.from({ length: kmeans.selected_k }, (_, index) => index)
const clusterLabel = (index: number) => t('簇 {n}', { n: index })

function clusterColor(cluster: number): string {
  return palette[cluster % palette.length]
}

const clusterMean = new Map(kmeans.clusters.map((item) => [item.cluster, item.mean_raw]))

const cityRows: CityClusterRow[] = [...cityAnalytics.cities]
  .map((city) => {
    const cluster = kmeans.assignments[city] ?? 0
    const node = som.assignments[city]
    const mean = clusterMean.get(cluster)
    return {
      city,
      cluster,
      somRow: node ? node.row : 0,
      somColumn: node ? node.column : 0,
      somNode: node ? node.node : 0,
      saeCode: sae.codes[city] ?? [],
      clusterMeanVisitors: mean ? mean.visitors_10k : 0,
      clusterMeanRevenue: mean ? mean.revenue_100m_cny : 0,
    }
  })
  .sort((a, b) => a.cluster - b.cluster || a.city.localeCompare(b.city, 'zh-CN'))

const somCities = new Map<number, string[]>()
Object.entries(som.assignments).forEach(([city, node]) => {
  const bucket = somCities.get(node.node) ?? []
  bucket.push(city)
  somCities.set(node.node, bucket)
})

const saeSummary = computed(() =>
  t('重建 MSE {mse} · 基线 {base} · 下降 {pct}% · 下游轮廓 {sil}', {
    mse: sae.reconstruction_mse,
    base: sae.baseline_mse,
    pct: sae.reconstruction_reduction_pct,
    sil: sae.downstream_kmeans.silhouette,
  }),
)

const clusterScatterOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'item',
    formatter: (params: ScatterTooltipParam) => `${params.value[0]} · ${params.value[1]}`,
  },
  grid: { left: 56, right: 20, top: 24, bottom: 72 },
  xAxis: {
    type: 'category',
    data: cityRows.map((row) => row.city),
    axisLabel: { interval: 0, rotate: 38, fontSize: 10 },
  },
  yAxis: {
    type: 'category',
    name: t('簇编号'),
    data: clusterIndexes.map(clusterLabel),
    axisLabel: { fontSize: 11 },
  },
  series: [
    {
      name: t('城市簇归属'),
      type: 'scatter',
      symbolSize: 26,
      data: cityRows.map((row) => ({
        value: [row.city, clusterLabel(row.cluster)],
        cluster: row.cluster,
        itemStyle: { color: clusterColor(row.cluster) },
      })),
      label: {
        show: true,
        position: 'inside',
        color: '#fff',
        fontSize: 11,
        formatter: (params: ScatterLabelParam) => String(params.data.cluster),
      },
    },
  ],
}))

const kCurveOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'axis' },
  legend: { bottom: 0, textStyle: { color: themeLegend() } },
  grid: { left: 52, right: 56, top: 28, bottom: 52 },
  xAxis: {
    type: 'category',
    data: kmeans.candidates.map((item) => String(item.k)),
    axisLabel: { formatter: 'k={value}' },
  },
  yAxis: [
    { type: 'value', name: t('轮廓系数'), scale: true },
    { type: 'value', name: t('簇内误差平方和'), scale: true, splitLine: { show: false } },
  ],
  series: [
    {
      name: t('轮廓系数'),
      type: 'line',
      symbolSize: 7,
      data: kmeans.candidates.map((item) => item.silhouette),
      markLine: {
        symbol: 'none',
        lineStyle: { color: themeAccent(), type: 'dashed' },
        label: { formatter: t('选择的 k = {n}', { n: kmeans.selected_k }), color: themeTitle() },
        data: [{ xAxis: String(kmeans.selected_k) }],
      },
    },
    {
      name: t('簇内误差平方和'),
      type: 'line',
      symbolSize: 7,
      yAxisIndex: 1,
      lineStyle: { type: 'dashed' },
      data: kmeans.candidates.map((item) => item.inertia),
    },
  ],
}))

const somHeatOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'item',
    formatter: (params: HeatmapTooltipParam) => {
      const [column, row, hits] = params.value
      const cities = somCities.get(row * som.grid_columns + column) ?? []
      return [
        t('网格 ({row}, {col})', { row: row + 1, col: column + 1 }),
        `${t('命中城市数')}：${hits}`,
        `${t('命中城市')}：${cities.length ? cities.join('、') : '—'}`,
        `${t('量化误差')}：${som.quantization_error}`,
      ].join('<br/>')
    },
  },
  grid: { left: 44, right: 20, top: 24, bottom: 56 },
  xAxis: {
    type: 'category',
    data: Array.from({ length: som.grid_columns }, (_, index) => String(index + 1)),
    axisLabel: { fontSize: 11 },
  },
  yAxis: {
    type: 'category',
    data: Array.from({ length: som.grid_rows }, (_, index) => String(index + 1)),
    axisLabel: { fontSize: 11 },
  },
  visualMap: {
    min: 0,
    max: Math.max(...som.hit_counts, 1),
    calculable: true,
    orient: 'horizontal',
    left: 'center',
    bottom: 0,
    itemWidth: 90,
    itemHeight: 12,
    inRange: { color: [themeAccentAlpha(0.08), themeAccent()] },
    textStyle: { color: themeLegend(), fontSize: 10 },
    text: [t('高'), t('低')],
  },
  series: [
    {
      name: t('命中数'),
      type: 'heatmap',
      data: som.hit_counts.map((hits, index) => ({
        value: [index % som.grid_columns, Math.floor(index / som.grid_columns), hits],
      })),
      label: {
        show: true,
        fontSize: 11,
        color: themeTitle(),
        formatter: (params: HeatmapTooltipParam) => String(params.value[2]),
      },
      itemStyle: { borderColor: 'transparent', borderWidth: 1 },
    },
  ],
}))

const saeCodes = cityAnalytics.cities.map((city) => sae.codes[city] ?? [])
const saeData: [number, number, number][] = []
saeCodes.forEach((code, rowIndex) => {
  code.forEach((value, columnIndex) => {
    saeData.push([columnIndex, rowIndex, value])
  })
})

const saeHeatOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'item',
    formatter: (params: HeatmapTooltipParam) => {
      const [column, row, value] = params.value
      return [
        `${t('城市')}：${cityAnalytics.cities[row]}`,
        `${t('隐维 {n}', { n: column + 1 })}：${formatNumber(value, 4)}`,
      ].join('<br/>')
    },
  },
  grid: { left: 56, right: 20, top: 24, bottom: 56 },
  xAxis: {
    type: 'category',
    data: Array.from({ length: sae.hidden_dim }, (_, index) => t('隐维 {n}', { n: index + 1 })),
    axisLabel: { fontSize: 10 },
  },
  yAxis: {
    type: 'category',
    data: cityAnalytics.cities,
    axisLabel: { fontSize: 10 },
  },
  visualMap: {
    min: 0,
    max: Math.max(...saeData.map((item) => item[2]), 0.01),
    calculable: true,
    orient: 'horizontal',
    left: 'center',
    bottom: 0,
    itemWidth: 90,
    itemHeight: 12,
    inRange: { color: [themeAccentAlpha(0.06), themeAccent()] },
    textStyle: { color: themeLegend(), fontSize: 10 },
    text: [t('高'), t('低')],
  },
  series: [
    {
      name: t('编码值'),
      type: 'heatmap',
      data: saeData,
      itemStyle: { borderColor: 'transparent', borderWidth: 1 },
    },
  ],
}))

function somLabel(row: CityClusterRow): string {
  return t('({row}, {col}) · 节点 {node}', { row: row.somRow + 1, col: row.somColumn + 1, node: row.somNode })
}

function formatCode(code: number[]): string {
  return code.length ? code.map((value) => value.toFixed(3)).join(' / ') : '—'
}

function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}
</script>

<style scoped>
.city-cluster {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.stat-row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 14px;
}
.chart-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.chart-extra {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-left: 10px;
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
.code-cell {
  font-size: 12px;
  color: var(--text-secondary);
}
.cluster-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
}
</style>