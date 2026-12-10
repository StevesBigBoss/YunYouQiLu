<template>
  <div class="opinion-parent">
    <template v-if="!isNews">
      <FilterBar
        :model-value="filterState"
        :platforms="SOCIAL_PLATFORMS"
        show-platform
        show-sentiment
        @update:modelValue="onFilterUpdate"
        @change="onFilterChange"
      />

      <div class="stat-row">
        <StatCard :title="t('监测话题（{scope}）', { scope: scopeLabel })" :value="summary.topics" :unit="t('个')" icon="opinion" />
        <StatCard :title="t('评论样本（{scope}）', { scope: scopeLabel })" :value="summary.comments" :unit="t('条')" icon="news" />
        <StatCard :title="t('正面占比')" :value="summary.positiveShare" :unit="t('%')" icon="happy" />
        <StatCard :title="t('负面占比')" :value="summary.negativeShare" :unit="t('%')" icon="sad" />
      </div>
    </template>

    <template v-if="isOverview">
      <div class="chart-grid">
        <ChartCard :title="t('评论情感倾向分布 · {scope}', { scope: scopeLabel })" :option="sentimentPieOption" height="280px" />
        <ChartCard :title="t('近 30 日评论样本量（{scope}，截至 {to}）', { scope: scopeLabel, to: trendWindow.to })" :option="trendLineOption" height="280px" />
      </div>
      <div class="chart-grid">
        <ChartCard :title="t('评论平台分布 · {scope}', { scope: scopeLabel })" :option="platformBarOption" height="280px" />
        <div class="common-card map-card">
          <div class="card-title">{{ t('评论关联城市分布 · {scope}', { scope: scopeLabel }) }}</div>
          <div class="map-wrap">
            <MapContainer
              :center="CHINA_CENTER"
              :zoom="CHINA_ZOOM"
              :min-zoom="2.5"
              :max-zoom="9"
              :zoom-snap="0.25"
              :scroll-wheel-zoom="true"
              :base-map="false"
              :base-background="PLAIN_BACKGROUND"
              @ready="onMapReady"
            />
          </div>
        </div>
      </div>
    </template>

    <router-view v-else />
  </div>
</template>

<script setup lang="ts">
import { reactive, computed, provide, watch } from 'vue'
import { useRoute } from 'vue-router'
import L from 'leaflet'
import FilterBar from '../../components/common/FilterBar.vue'
import StatCard from '../../components/common/StatCard.vue'
import ChartCard from '../../components/common/ChartCard.vue'
import MapContainer from '../../components/common/MapContainer.vue'
import { useSocialOpinion } from '../../config/scopeSocial'
import { SOCIAL_PLATFORMS } from '../../mock/socialOpinion'
import { scopeLabel, scope } from '../../config/scopeData'
import {
  CHINA_CENTER, CHINA_ZOOM, bindRiverZoomEmphasis, buildYellowRiverLayer, ensureRiverPane, playNationalIntro, setupNationalBase,
} from '../../config/chinaMap'
import { themeAccent, themeLegend, themeTitle } from '../../config/theme'
import { t, locale } from '../../config/i18n'
import type { FilterState } from '../../types'

const route = useRoute()


const filterState = reactive<FilterState>({
  timeRange: 'year',
  region: 'all',
  platform: 'all',
  sentiment: 'all',
})
provide('filterState', filterState)

function onFilterUpdate(val: FilterState | undefined) {
  if (val) Object.assign(filterState, val)
}
function onFilterChange() {
}

const { summary, byCity, byPlatform, trend } = useSocialOpinion(40, filterState)

const isOverview = computed(() => route.path === '/opinion')
const isNews = computed(() => route.path.startsWith('/opinion/news'))

const trendWindow = computed(() => ({
  from: trend.value[0]?.date ?? '—',
  to: trend.value[trend.value.length - 1]?.date ?? '—',
}))

const sentimentPieOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c}%' },
  legend: { bottom: 0, textStyle: { color: themeLegend() } },
  series: [
    {
      type: 'pie',
      radius: ['40%', '68%'],
      center: ['50%', '45%'],
      label: { color: themeTitle(), formatter: '{c}%' },
      data: [
        { name: t('正面（{n} 条）', { n: summary.value.positive }), value: summary.value.positiveShare, itemStyle: { color: '#00A052' } },
        { name: t('中性（{n} 条）', { n: summary.value.neutral }), value: summary.value.neutralShare, itemStyle: { color: '#3A7BD5' } },
        { name: t('负面（{n} 条）', { n: summary.value.negative }), value: summary.value.negativeShare, itemStyle: { color: '#D94F4F' } },
      ],
    },
  ],
}))

const trendLineOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'axis' },
  grid: { left: 55, right: 20, top: 20, bottom: 30 },
  xAxis: { type: 'category', data: trend.value.map((i) => i.date.slice(5)), boundaryGap: false },
  yAxis: { type: 'value', minInterval: 1, name: t('评论条数') },
  series: [
    {
      name: t('评论样本'),
      type: 'line',
      smooth: true,
      areaStyle: { opacity: 0.25 },
      data: trend.value.map((i) => i.count),
    },
    {
      name: t('涉及话题数'),
      type: 'line',
      smooth: true,
      symbolSize: 5,
      lineStyle: { type: 'dashed' },
      data: trend.value.map((i) => i.topics),
    },
  ],
}))

const platformBarOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'axis', formatter: t('{b}<br/>评论 {c} 条') },
  grid: { left: 45, right: 20, top: 20, bottom: 44 },
  xAxis: {
    type: 'category',
    data: byPlatform.value.map((i) => t(i.platform)),
    axisLabel: { fontSize: 10, interval: 0, rotate: 18 },
  },
  yAxis: { type: 'value', name: t('评论条数'), minInterval: 1 },
  series: [
    {
      type: 'bar',
      barWidth: '45%',
      data: byPlatform.value.map((i) => i.count),
      itemStyle: { color: themeAccent() },
      label: { show: true, position: 'top', fontSize: 10, color: themeTitle() },
    },
  ],
}))


const PLAIN_BACKGROUND = 'var(--map-bg, radial-gradient(ellipse at 50% 42%, #FCFEFC 0%, #F1F6F1 46%, #E3EBE4 100%))'

let opinionMap: L.Map | null = null
let cityLayer: L.LayerGroup | null = null
let chinaBounds: L.LatLngBounds | null = null
let riverLayer: L.LayerGroup | null = null

function drawCityMentions(map: L.Map, animate: boolean) {
  if (!cityLayer) cityLayer = L.layerGroup()
  cityLayer.clearLayers()
  if (!map.hasLayer(cityLayer)) cityLayer.addTo(map)
  const spots: L.LatLng[] = []
  const maxCount = Math.max(...byCity.value.map((c) => c.count), 1)
  byCity.value.filter((g) => g.count > 0).forEach((g) => {
    const ratio = g.count / maxCount
    const latlng = L.latLng(g.lat, g.lng)
    spots.push(latlng)
    L.circleMarker(latlng, {
      className: 'sd-px-dot',
      radius: 8 + ratio * 16,
      fillColor: themeAccent(),
      color: themeAccent(),
      weight: 1,
      fillOpacity: 0.4 + ratio * 0.4,
    })
      .addTo(cityLayer!)
      .bindTooltip(t('{city}市：{n} 条关联评论样本', { city: g.city, n: g.count }), { className: 'sd-tooltip', direction: 'top', offset: [0, -4] })
      .bindPopup(`<b>${t('{city}市', { city: g.city })}</b><br/>${t('该市关联评论样本：{n} 条', { n: g.count })}`)
  })
  const bounds = L.latLngBounds(spots)
  if (spots.length === 1) {
    bounds.extend([spots[0].lat - 0.35, spots[0].lng - 0.35]).extend([spots[0].lat + 0.35, spots[0].lng + 0.35])
  }
  if (animate) {
    playNationalIntro(map, {
      china: chinaBounds!,
      focus: spots.length ? bounds.pad(0.35) : bounds,
      paddingTopLeft: [16, 16],
      paddingBottomRight: [16, 16],
      duration: 750,
    })
  }
}

async function onMapReady(map: L.Map) {
  const national = await setupNationalBase(map)
  opinionMap = map
  chinaBounds = national.bounds
  map.setMaxBounds(national.bounds.pad(0.2))
  ensureRiverPane(map, 385)
  riverLayer = buildYellowRiverLayer()
  bindRiverZoomEmphasis(map, riverLayer)
  riverLayer.addTo(map)
  drawCityMentions(map, true)
}


watch([scope, byCity], () => {
  if (opinionMap) drawCityMentions(opinionMap, false)
})

watch(locale, () => {
  opinionMap?.closePopup()
  if (opinionMap) drawCityMentions(opinionMap, false)
})
</script>

<style scoped>
.opinion-parent {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.stat-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 14px;
}
.chart-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.map-card {
  display: flex;
  flex-direction: column;
}
.map-wrap {
  flex: 1;
  height: 280px;
  border-radius: 4px;
  overflow: hidden;
}
</style>
