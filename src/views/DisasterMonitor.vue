<template>
  <div class="disaster-page">
    <div class="map-side">
      <MapContainer
        :center="CHINA_CENTER"
        :zoom="CHINA_ZOOM"
        :min-zoom="3"
        :max-zoom="11"
        :zoom-snap="0.25"
        :scroll-wheel-zoom="true"
        :base-map="false"
        :base-background="PLAIN_BACKGROUND"
        @ready="onMapReady"
      >
        <div class="map-headline">
          <div class="headline-title">{{ t('灾难监控与预测 · {scope}', { scope: scopeLabel }) }}</div>
        </div>

        <div class="layer-legend" :class="{ collapsed: layerCollapsed }">
          <div class="legend-head-row">
            <div v-show="!layerCollapsed" class="legend-title">{{ t('图层') }}</div>
            <button
              class="panel-toggle"
              type="button"
              :aria-label="layerCollapsed ? t('展开') : t('收起')"
              @click="layerCollapsed = !layerCollapsed"
            >
              {{ layerCollapsed ? '+' : '–' }}
            </button>
          </div>
          <template v-if="!layerCollapsed">
            <label v-for="(label, key) in layerLabels" :key="key" class="legend-item">
              <input type="checkbox" v-model="layers[key as LayerKey]" />
              <span class="legend-dot" :style="{ background: layerColors[key as LayerKey] }"></span>
              {{ label }}
            </label>
          </template>
        </div>

        <div class="basin-legend" :class="{ collapsed: legendCollapsed }">
          <div class="legend-head-row">
            <div v-show="!legendCollapsed" class="legend-head">{{ t('灾害风险指数 · {scope}', { scope: scopeLabel }) }}</div>
            <button
              class="panel-toggle"
              type="button"
              :aria-label="legendCollapsed ? t('展开') : t('收起')"
              @click="legendCollapsed = !legendCollapsed"
            >
              {{ legendCollapsed ? '+' : '–' }}
            </button>
          </div>
          <template v-if="!legendCollapsed">
            <div class="legend-bar" :style="{ background: riskGradient }"></div>
            <div class="legend-axis">
              <span>{{ minRisk }}</span>
              <span class="legend-hint">{{ t('低') }} <AppIcon name="arrow-right" :size="11" /> {{ t('高') }}</span>
              <span>{{ maxRisk }}</span>
            </div>
            <div class="legend-foot"><span class="legend-swatch no-data"></span>{{ t('不在分析范围 · 不参与着色') }}</div>
            <div class="legend-foot"><span class="legend-swatch china"></span>{{ t('其他省份 · 全国底图（非聚焦）') }}</div>
            <div class="legend-foot"><span class="legend-swatch quake"></span>{{ t('地震：实心在山东境内，虚线在邻省') }}</div>
          </template>
        </div>
      </MapContainer>
    </div>

    <div class="panel-side">
      <div class="common-card">
        <div class="card-title">
          <span>{{ t('每日预警 · {scope}', { scope: scopeLabel }) }}</span>
        </div>
        <div class="warn-list">
          <div
            v-for="w in scopeOfficialAlerts"
            :key="w.id"
            class="warn-item"
            @click="locateWarning(w)"
          >
            <div class="warn-head">
              <span class="tag" :class="levelTag(w.level)">{{ w.level ? t(w.level) : t('气象') }}</span>
              <span class="warn-type">{{ w.type ? t('{type}预警', { type: w.type }) : t('气象预警') }}</span>
            </div>
            <div class="warn-loc">
              <AppIcon name="pin" :size="12" /> {{ officialArea(w) }} · {{ shortTime(w.issuedAt) }}
            </div>
            <div class="warn-measure" v-if="expandedWarn === w.id">
              {{ t('处置建议：{detail}', { detail: adviceFor(w) }) }}
              <div class="warn-origin">{{ w.title }}</div>
              <a v-if="w.url" :href="w.url" target="_blank" rel="noopener" class="warn-link" @click.stop>
                {{ t('查看官方原文') }}
              </a>
            </div>
            <div class="warn-expand" @click.stop="expandedWarn = expandedWarn === w.id ? '' : w.id">
              <template v-if="expandedWarn === w.id">{{ t('收起') }} <AppIcon name="caret-up" :size="11" /></template>
              <template v-else>{{ t('查看处置建议') }} <AppIcon name="caret-down" :size="11" /></template>
            </div>
          </div>

          <template v-if="!scopeOfficialAlerts.length">
            <div v-if="!scopeAlerts.length" class="warn-empty">
              <div class="warn-empty-head">{{ t('当前范围内（{scope}）无城市达到预警阈值', { scope: scopeLabel }) }}</div>
            </div>
            <div
              v-for="w in scopeAlerts"
              :key="w.id"
              class="warn-item"
              @click="locateWarning(w)"
            >
              <div class="warn-head">
                <span class="tag" :class="levelTag(w.level)">{{ t(w.level) }}</span>
                <span class="warn-type">{{ t('{type}预警', { type: w.type }) }}</span>
              </div>
              <div class="warn-loc"><AppIcon name="pin" :size="12" /> {{ t('{city}市 · {detail}', { city: w.city, detail: t(w.detailKey, w.detailVars) }) }}</div>
              <div class="warn-measure" v-if="expandedWarn === w.id">
                {{ t('处置建议：{detail}', { detail: adviceFor(w) }) }}
              </div>
              <div class="warn-expand" @click.stop="expandedWarn = expandedWarn === w.id ? '' : w.id">
                <template v-if="expandedWarn === w.id">{{ t('收起') }} <AppIcon name="caret-up" :size="11" /></template>
                <template v-else>{{ t('查看处置建议') }} <AppIcon name="caret-down" :size="11" /></template>
              </div>
            </div>
          </template>
        </div>
      </div>

      <div class="common-card">
        <div class="card-title">
          <span>{{ t('实时气象') }}</span>
          <span class="card-title-note">{{ shortTime(weatherObservedAt) }}</span>
        </div>
        <div v-if="scopeWeather.length" class="wx-grid">
          <div v-for="w in scopeWeather" :key="w.city" class="wx-item">
            <div class="wx-row">
              <span class="wx-city">{{ tv(w.city) }}</span>
              <span class="wx-temp">{{ w.temp }}℃</span>
            </div>
            <div class="wx-desc">{{ t(w.weather) }} · {{ t(w.windDirection) }}{{ t(w.windLevel) }}</div>
            <div class="wx-meta">{{ t('湿度') }} {{ w.humidity }}% · {{ t('降水') }} {{ w.precipitation }}mm</div>
          </div>
        </div>
        <div v-else class="warn-empty-head">{{ t('当前范围内暂未接入气象实况') }}</div>
      </div>

      <div class="common-card">
        <div class="card-title">
          <span>{{ t('地震预警') }}</span>
          <span class="card-title-note">{{ t('M≥{m} · {since} 起', { m: quakeMinMagnitude, since: quakeSince.slice(0, 4) }) }}</span>
        </div>
        <div v-if="scopeQuakes.length" class="quake-list">
          <div v-for="q in scopeQuakes" :key="q.id" class="quake-item">
            <div class="quake-head">
              <span class="quake-mag" :class="{ strong: q.magnitude >= 4 }">M{{ q.magnitude.toFixed(1) }}</span>
              <span class="quake-place" :title="q.place">{{ q.place }}</span>
            </div>
            <div class="quake-meta">
              {{ q.timeCn }} · {{ t('最近') }}
              {{ t('{city}市约 {n} 公里', { city: q.nearestCity, n: Math.round(q.nearestCityKm) }) }}
            </div>
            <div class="quake-meta">
              {{ t('震源深度') }} {{ q.depthKm }} km · {{ q.insideShandong ? t('山东境内') : t('邻省') }}
            </div>
          </div>
        </div>
        <div v-else class="warn-empty-head">{{ t('当前范围内暂无符合条件的地震事件') }}</div>
      </div>

      <ChartCard :title="t('实时台风可能走向')" :option="typhoonOption" height="220px">
        <template #extra>
          <span class="typhoon-status">
            {{ t('{name} · {level}', { name: TYPHOON.name, level: t(TYPHOON.level) }) }}
          </span>
        </template>
      </ChartCard>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, computed, watch } from 'vue'
import L from 'leaflet'
import type { GeoJsonObject } from 'geojson'
import MapContainer from '../components/common/MapContainer.vue'
import ChartCard from '../components/common/ChartCard.vue'
import AppIcon from '../components/common/AppIcon.vue'
import {
  cityWeather, officialAlerts, quakeEvents,
  quakeMinMagnitude, quakeSince, shortTime, weatherAlerts, weatherByCity, weatherObservedAt, weatherScore,
} from '../api/crawled'
import type { OfficialAlert, QuakeEvent, WeatherAlert } from '../api/crawled'
import { scopeCities, switchScopeToCity } from '../config/cityScope'
import { inScope, scope, scopeCity, scopeLabel } from '../config/scopeData'
import { NO_DATA_BORDER, NO_DATA_COLOR, heatColor, heatGradient, heatLevel } from '../config/heatScale'
import { isDeepColor, mapFocusColor } from '../config/mapPalette'
import { createPressPicker } from '../config/cityPick'
import type { PressPicker } from '../config/cityPick'
import { themeAccentAlpha } from '../config/theme'
import { t, tv, locale } from '../config/i18n'
import {
  CHINA_CENTER, CHINA_ZOOM, bindCityLabelZoom, bindRiverZoomEmphasis, buildYellowRiverLayer, ensureRiverPane,
  playNationalIntro, setupNationalBase,
} from '../config/chinaMap'
import type { AdminCityFeatureCollection } from '../types'

type LayerKey = 'river' | 'weather' | 'quake'

const layerLabels = computed<Record<LayerKey, string>>(() => ({
  river: t('黄河干流'),
  weather: t('气象实况（{n} 市）', { n: scopeWeather.value.length }),
  quake: t('地震活动（{since} 起 M≥{magnitude}，范围内 {n} 条）', {
    since: quakeSince.slice(0, 4), magnitude: quakeMinMagnitude, n: scopeQuakes.value.length,
  }),
}))
const layerColors: Record<LayerKey, string> = {
  river: '#7FA6C4',
  weather: '#E8A838',
  quake: '#9B2C2C',
}

const layers = ref<Record<LayerKey, boolean>>({
  river: false,
  weather: false,
  quake: false,
})
const layerCollapsed = ref(true)
const legendCollapsed = ref(true)

function openDefaultLayers() {
  layers.value.river = true
  layers.value.weather = true
  layers.value.quake = true
}

let cancelIntro: (() => void) | null = null
const PLAIN_BACKGROUND = 'var(--map-bg, radial-gradient(ellipse at 50% 42%, #FCFEFC 0%, #F1F6F1 46%, #E3EBE4 100%))'

const riskCities = computed<string[]>(() => [...scopeCities(scope.value)])
const scopeWeather = computed(() => cityWeather.filter((w) => inScope(w.city)))
const scopeQuakes = computed(() => quakeEvents.filter((q) => inScope(q.nearestCity)))
const scopeAlerts = computed(() => weatherAlerts.filter((a) => inScope(a.city)))
const scopeOfficialAlerts = computed(() =>
  officialAlerts.filter((a) => (a.city ? inScope(a.city) : scope.value === 'all')),
)

// 台风路径为演示数据：西北太平洋系统向西北移动、靠近山东半岛的典型路径
const TYPHOON = {
  name: '海葵',
  level: '强热带风暴',
  past: [
    [124.2, 23.8], [123.4, 25.6], [122.7, 27.4], [122.0, 29.2], [121.3, 31.0],
  ] as [number, number][],
  forecast: [
    [121.3, 31.0], [120.6, 32.6], [119.8, 34.1], [118.9, 35.3], [117.8, 36.4],
  ] as [number, number][],
  current: [121.3, 31.0] as [number, number],
  landfall: [118.9, 35.3] as [number, number],
}

const typhoonOption = computed<Record<string, unknown>>(() => ({
  grid: { left: 30, right: 12, top: 22, bottom: 40 },
  legend: {
    bottom: 0,
    itemWidth: 12,
    itemHeight: 6,
    textStyle: { fontSize: 10 },
    data: [t('历史路径'), t('预测路径')],
  },
  tooltip: {
    trigger: 'item',
    formatter: (p: { seriesName?: string; value?: number[] }) =>
      `${p.seriesName ?? ''}<br/>${t('经度')} ${p.value?.[0] ?? ''}°E · ${t('纬度')} ${p.value?.[1] ?? ''}°N`,
  },
  xAxis: {
    type: 'value', min: 116, max: 126,
    splitNumber: 4,
    axisLabel: { fontSize: 9, formatter: '{value}°' },
    splitLine: { show: false },
  },
  yAxis: {
    type: 'value', min: 23, max: 38,
    interval: 3,
    axisLabel: { fontSize: 9, formatter: '{value}°' },
    splitLine: { lineStyle: { opacity: 0.15 } },
  },
  series: [
    {
      name: t('历史路径'),
      type: 'line',
      data: TYPHOON.past,
      symbolSize: 5,
      lineStyle: { color: '#E07B39', width: 2 },
      itemStyle: { color: '#E07B39' },
    },
    {
      name: t('预测路径'),
      type: 'line',
      data: TYPHOON.forecast,
      symbol: 'emptyCircle',
      symbolSize: 6,
      lineStyle: { color: '#D94F4F', width: 2, type: 'dashed' },
      itemStyle: { color: '#D94F4F' },
    },
    {
      name: t('历史路径'),
      type: 'scatter',
      data: [TYPHOON.current],
      symbolSize: 12,
      itemStyle: { color: '#D94F4F', borderColor: '#FFFFFF', borderWidth: 2 },
      label: { show: true, formatter: t('中心'), position: 'right', fontSize: 10, color: '#D94F4F' },
      z: 5,
    },
    {
      name: t('预测路径'),
      type: 'scatter',
      data: [TYPHOON.landfall],
      symbolSize: 9,
      itemStyle: { color: '#FFFFFF', borderColor: '#D94F4F', borderWidth: 2 },
      label: { show: true, formatter: t('可能登陆'), position: 'left', fontSize: 10, color: '#B8433F' },
      z: 5,
    },
  ],
}))

const QUAKE_W = 6

const ALERT_ADVICE: Record<string, string> = {
  暴雨: '排查景区低洼路段与山洪沟道，涉水项目视情关停，必要时组织游客转移',
  暴雪: '及时清除道路与场馆积雪，检查大跨度建筑和临时设施，必要时关闭景区',
  道路结冰: '加强道路巡查与除冰撒盐，索道、观光车视情停运，提示游客防滑',
  高温: '景区增设遮阳与饮水点，调整户外作业时段，向游客提示防暑',
  大风: '索道、游船等户外项目视情关停，加固围挡与临时设施，疏导高空区域游客',
  雷雨大风: '暂停索道、游船与高空项目，加固临时设施，疏导游客进入室内避险',
  寒潮: '提示游客添衣保暖，检查景区供暖，山区道路注意结冰、视情限流',
  霜冻: '做好植被与景观防冻，提示游客注意保暖，关注早间道路湿滑',
  冰雹: '暂停户外项目与大型活动，引导游客进入坚固室内场所避险',
  大雾: '码头、索道与临水临崖路段视情暂停，加强交通引导与能见度提示',
  霾: '提示游客减少户外活动，加强空气质量与能见度告知',
  沙尘暴: '暂停户外大型活动，加强能见度提示，景区设备做好防尘',
  沙尘: '暂停户外大型活动，加强能见度提示，景区设备做好防尘',
  台风: '关闭涉海涉水项目，加固设施，沿海景区停止开放并疏散游客',
  干旱: '关注涉水景观水位与用水保障，落实景区防火措施',
  森林火险: '严控野外用火，加强林区巡护与火源管控，必要时封闭林区景点',
  雷电: '暂停户外大型活动与高空项目，疏导游客进入室内场馆避险',
}

function adviceFor(w: { type: string }): string {
  return t(ALERT_ADVICE[w.type] ?? '按等级启动相应应急响应，加强值班值守与信息报送')
}

function officialArea(w: OfficialAlert): string {
  if (w.city) return t('{city}市', { city: w.city })
  return w.areaName || t('山东省')
}

function shortCity(name: string): string {
  return name.replace(/市$/, '')
}

interface CityRisk {
  obs: (typeof cityWeather)[number] | undefined
  obsScore: number
  alerts: WeatherAlert[]
  quakes: QuakeEvent[]
  index: number
}

function cityRisk(city: string): CityRisk {
  const obs = weatherByCity.get(city)
  const obsScore = obs ? weatherScore(obs) : 0
  const alerts = weatherAlerts.filter((a) => a.city === city)
  const quakes = quakeEvents.filter((q) => q.nearestCity === city)
  const index = obsScore + quakes.length * QUAKE_W
  return { obs, obsScore, alerts, quakes, index }
}

const riskMap = computed(() => new Map(riskCities.value.map((c) => [c, cityRisk(c)])))
const riskValues = computed(() => riskCities.value.map((c) => riskMap.value.get(c)!.index))
const maxRisk = computed(() => Math.max(...riskValues.value, 1))
const minRisk = computed(() => (riskValues.value.length ? Math.min(...riskValues.value) : 0))
const riskGradient = heatGradient()

const mapInst = shallowRef<L.Map | null>(null)
const layerGroups: Partial<Record<LayerKey, L.LayerGroup>> = {}
let choropleth: L.GeoJSON | null = null
let riskLabelLayer: L.LayerGroup | null = null
let basinFc: AdminCityFeatureCollection | null = null
const cityLayers = new Map<string, L.Polygon>()
let pickCity: PressPicker<string> | null = null

function riskOf(city: string): CityRisk | undefined {
  return riskMap.value.get(city)
}

function cityStyle(name: string): L.PathOptions {
  const risk = riskOf(shortCity(name))
  if (!risk) {
    return { fillColor: NO_DATA_COLOR(), fillOpacity: 0.9, color: NO_DATA_BORDER(), weight: 1, opacity: 1 }
  }
  return {
    fillColor: heatColor(risk.index, minRisk.value, maxRisk.value),
    fillOpacity: 0.92,
    color: themeAccentAlpha(0.45),
    weight: 1.2,
    opacity: 0.7,
  }
}

function cityTooltip(name: string): string {
  const city = shortCity(name)
  const risk = riskOf(city)
  const obs = weatherByCity.get(city)
  const quakes = quakeEvents.filter((q) => q.nearestCity === city)
  const rows: string[] = []
  if (obs) {
    rows.push(`<div class="sd-tip-row"><span>${t('气象实况')}</span><b>${t(obs.weather)} ${obs.temp}℃</b></div>`)
    rows.push(`<div class="sd-tip-row"><span>${t('风 / 湿度')}</span><b>${t(obs.windDirection)}${t(obs.windLevel)} · ${obs.humidity}%</b></div>`)
  }
  if (risk) {
    rows.push(`<div class="sd-tip-row"><span>${t('风险指数')}</span>
      <b style="color:${heatColor(risk.index, minRisk.value, maxRisk.value)}">${risk.index}（${t(heatLevel(risk.index, minRisk.value, maxRisk.value))}）</b></div>`)
    rows.push(`<div class="sd-tip-row"><span>${t('阈值预警')}</span>
      <b>${risk.alerts.length ? risk.alerts.map((a) => t(a.type) + t(a.level)).join('、') : t('无')}</b></div>`)
  }
  rows.push(`<div class="sd-tip-row"><span>${t('近十年地震')}</span><b>${t('{n} 次', { n: quakes.length })}</b></div>`)
  const head = `<div class="sd-tip-name">${tv(name)}${risk ? `<span class="sd-tip-tag">${t('范围内')}</span>` : ''}</div>`
  const foot = risk
    ? `<div class="sd-tip-none">${t('单击该市：切换分析范围')}</div>`
    : `<div class="sd-tip-none">${t('不在当前分析范围 · 不参与风险着色')}</div>`
  return `<div class="sd-tip">${head}${rows.join('')}${foot}</div>`
}

function onClickCity(name: string) {
  const city = switchScopeToCity(name)
  if (!city) return
  if (scope.value === city) flyToScope()
}

function flyToScope() {
  const map = mapInst.value
  if (!map) return
  cancelIntro?.()
  const city = scopeCity.value
  if (city) {
    const poly = cityLayers.get(city)
    if (poly) {
      map.fitBounds(poly.getBounds(), { paddingTopLeft: [30, 74], paddingBottomRight: [24, 56], animate: true, duration: 0.7 })
      return
    }
  }
  blurToProvince()
}

function blurToProvince() {
  const map = mapInst.value
  const layer = choropleth
  if (!map || !layer) return
  cancelIntro?.()
  map.fitBounds(layer.getBounds(), { paddingTopLeft: [30, 74], paddingBottomRight: [24, 56], animate: true, duration: 0.7 })
}

function buildBasinBase(fc: AdminCityFeatureCollection): L.LayerGroup {
  const base = L.layerGroup()

  const options = {
    pane: 'sd-heat',
    className: 'sd-grow-city',
    keyboard: false,
    style: (feature?: { properties?: { name?: string } }) => cityStyle(String(feature?.properties?.name ?? '')),
    onEachFeature: (feature: { properties?: { name?: string } }, featLayer: L.Layer) => {
      const name = String(feature?.properties?.name ?? '')
      const path = featLayer as L.Path
      cityLayers.set(shortCity(name), path as L.Polygon)
      featLayer.bindTooltip(() => cityTooltip(name), {
        className: 'sd-tooltip',
        direction: 'top',
        offset: [0, -4],
        sticky: true,
      })
      pickCity?.(featLayer, name)
      featLayer.on('mouseover', () => {
        path.setStyle({ weight: 2.6, color: mapFocusColor(), opacity: 1, fillOpacity: 1 })
        path.bringToFront()
      })
      featLayer.on('mouseout', () => {
        path.setStyle(cityStyle(name))
      })
    },
  } as unknown as L.GeoJSONOptions
  choropleth = L.geoJSON(fc as unknown as GeoJsonObject, options)
  choropleth.addTo(base)

  riskLabelLayer = L.layerGroup()
  fc.features.forEach((f) => {
    labelLayerOf(f).addTo(riskLabelLayer!)
  })
  riskLabelLayer.addTo(base)

  return base
}

function labelLayerOf(f: AdminCityFeatureCollection['features'][number]): L.Marker {
  const name = f.properties.name
  const [lng, lat] = f.properties.centroid
  const risk = riskOf(shortCity(name))
  const onDeep = risk ? isDeepColor(heatColor(risk.index, minRisk.value, maxRisk.value)) : false
  return L.marker([lat, lng], {
    icon: L.divIcon({
      className: 'sd-city-label',
      html: risk
        ? `<div class="sd-city-label-inner hot${onDeep ? ' on-deep' : ''}">
             <span class="sd-city-name">${t(shortCity(name))}</span>
             <span class="sd-city-risk">${risk.index}</span>
           </div>`
        : `<div class="sd-city-label-inner"><span class="sd-city-name">${t(shortCity(name))}</span></div>`,
      iconSize: [0, 0],
    }),
    interactive: false,
    keyboard: false,
    zIndexOffset: 600,
  })
}

function refreshScopeView() {
  const map = mapInst.value
  if (!map) return
  if (choropleth) {
    choropleth.setStyle((feature) => cityStyle(String(feature?.properties?.name ?? '')))
    choropleth.eachLayer((layer) => {
      const name = String((layer as L.GeoJSON & { feature?: { properties?: { name?: string } } }).feature?.properties?.name ?? '')
      layer.bindTooltip(() => cityTooltip(name), {
        className: 'sd-tooltip', direction: 'top', offset: [0, -4], sticky: true,
      })
    })
  }
  if (basinFc) {
    if (riskLabelLayer) map.removeLayer(riskLabelLayer)
    riskLabelLayer = L.layerGroup()
    basinFc.features.forEach((f) => { labelLayerOf(f).addTo(riskLabelLayer!) })
    riskLabelLayer.addTo(map)
  }
  rebuildMonitorLayers()
}

function buildRiverLayer(map: L.Map): L.LayerGroup {
  const g = buildYellowRiverLayer()
  bindRiverZoomEmphasis(map, g)
  return g
}

async function setupBasinBase(map: L.Map) {
  const [national, res] = await Promise.all([
    setupNationalBase(map),
    fetch(`${import.meta.env.BASE_URL}shandong.json`),
  ])
  if (!res.ok) throw new Error(t('行政区划数据加载失败：{n}', { n: res.status }))
  const fc = (await res.json()) as AdminCityFeatureCollection
  basinFc = fc

  buildBasinBase(fc).addTo(map)

  map.setMaxBounds(national.bounds.pad(0.2))
  cancelIntro = playNationalIntro(map, {
    china: national.bounds,
    focus: choropleth!.getBounds(),
    paddingTopLeft: [24, 74],
    paddingBottomRight: [24, 40],
    duration: 750,
    zoomOffset: 0.1,
    onFinish: openDefaultLayers,
  })
}

function weatherColor(code: number): string {
  if (code >= 95) return '#D94F4F'
  if (code >= 85) return '#7FB3D5'
  if (code >= 80) return '#3A7BD5'
  if (code >= 71) return '#7FB3D5'
  if (code >= 51) return '#3A7BD5'
  if (code === 45 || code === 48) return '#8C8578'
  if (code === 3) return '#9AA7B5'
  if (code === 2) return '#C8A45C'
  return '#E8A838'
}

function levelColor(level: string): string {
  if (level === '红色') return '#D94F4F'
  if (level === '橙色') return '#E07B39'
  if (level === '黄色') return '#E8A838'
  return '#3A7BD5'
}

function obsPopup(w: (typeof cityWeather)[number]): string {
  const official = officialAlerts.filter((a) => a.city === w.city)
  const threshold = weatherAlerts.filter((a) => a.city === w.city)
  const alertLabel = official.length ? t('官方预警') : t('阈值预警')
  const alertText = official.length
    ? official.map((a) => `${a.title}（${shortTime(a.issuedAt)}）`).join('<br/>')
    : threshold.length
      ? threshold.map((a) => t('{type}预警（{level}）：{detail}', { type: a.type, level: a.level, detail: t(a.detailKey, a.detailVars) })).join('<br/>')
      : t('未触发阈值')
  return `<div style="font-size:13px;max-width:250px;line-height:1.75">
    <b style="color:var(--map-title)">${t('气象实况 · {city}市', { city: w.city })}</b><br/>
    ${t(w.weather)} ${w.temp}℃ · ${t('湿度')} ${w.humidity}%<br/>
    ${t(w.windDirection)}${t(w.windLevel)}（${w.windSpeedKmh}km/h）<br/>
    ${t('实况降水')} ${w.precipitation}mm<br/>
    ${t('今日：')}${t(w.today.weather)} ${w.today.tempLow}~${w.today.tempHigh}℃ · ${t('降水')} ${w.today.precipitation}mm<br/>
    ${t('明日：')}${t(w.tomorrow.weather)} ${w.tomorrow.tempLow}~${w.tomorrow.tempHigh}℃<br/>
    <span style="color:var(--map-title)">${alertLabel}</span>：${alertText}<br/>
    <span style="color:var(--map-label-name);font-size:11px">${t('观测')} ${shortTime(w.observedAt)} · Open-Meteo</span>
  </div>`
}

function quakePopup(q: QuakeEvent): string {
  const link = q.url
    ? `<a href="${q.url}" target="_blank" rel="noopener" style="color:#3A7BD5">${t('USGS 事件页')}</a>`
    : ''
  return `<div style="font-size:13px;max-width:250px;line-height:1.75">
    <b style="color:#8C2F22">M${q.magnitude.toFixed(1)} ${t('地震')}</b><br/>
    ${q.timeCn}${t('（北京时间）')}<br/>
    ${t('震中：')}${q.place}${q.direction ? `（${t('{n} 公里 {dir}', { n: q.directionKm, dir: q.direction })}）` : ''}<br/>
    ${t('震源深度：')}${q.depthKm} ${t('公里')}<br/>
    ${t('最近地级市：')}${t('{city}市约 {n} 公里', { city: q.nearestCity, n: Math.round(q.nearestCityKm) })}<br/>
    ${q.insideShandong ? t('震中在山东境内及邻域') : t('震中在邻省，山东境外')}${link ? '<br/>' + link : ''}
  </div>`
}

function buildWeatherLayer(): L.LayerGroup {
  const weatherLayer = L.layerGroup()
  scopeWeather.value.forEach((w) => {
    const alert = officialAlerts.find((a) => a.city === w.city)
      ?? weatherAlerts.find((a) => a.city === w.city)
    const marker = L.circleMarker([w.lat, w.lng], {
      className: 'sd-px-dot',
      radius: 5,
      color: alert ? levelColor(alert.level) : '#FFFFFF',
      weight: alert ? 2.2 : 1.2,
      fillColor: weatherColor(w.weatherCode),
      fillOpacity: 0.78,
    })
    marker.on('mouseover', () => marker.bringToFront())
    marker.addTo(weatherLayer).bindPopup(obsPopup(w))
  })
  return weatherLayer
}

function buildQuakeLayer(): L.LayerGroup {
  const quakeLayer = L.layerGroup()
  scopeQuakes.value.forEach((q) => {
    const marker = L.circleMarker([q.lat, q.lng], {
      className: 'sd-px-dot',
      radius: Math.min(10, 3 + (q.magnitude - 3) * 2.4),
      color: q.insideShandong ? '#9B2C2C' : '#C08A6A',
      weight: 1.4,
      dashArray: q.insideShandong ? undefined : '3 3',
      fillColor: q.insideShandong ? '#9B2C2C' : '#C08A6A',
      fillOpacity: q.insideShandong ? 0.5 : 0.22,
    })
    marker.on('mouseover', () => marker.bringToFront())
    marker.addTo(quakeLayer).bindPopup(quakePopup(q))
  })
  return quakeLayer
}

function rebuildMonitorLayers() {
  const map = mapInst.value
  const builders: [LayerKey, () => L.LayerGroup][] = [
    ['weather', buildWeatherLayer],
    ['quake', buildQuakeLayer],
  ]
  builders.forEach(([key, build]) => {
    const old = layerGroups[key]
    if (old && map?.hasLayer(old)) map.removeLayer(old)
    layerGroups[key] = build()
  })
  applyLayers()
}

function onMapReady(map: L.Map) {
  mapInst.value = map
  map.createPane('sd-heat')
  ;(map.getPane('sd-heat') as HTMLElement).style.zIndex = '380'
  ensureRiverPane(map, 420)
  bindCityLabelZoom(map)
  pickCity = createPressPicker<string>(map, (name) => onClickCity(name))

  layerGroups.river = buildRiverLayer(map)

  layerGroups.weather = buildWeatherLayer()
  layerGroups.quake = buildQuakeLayer()

  applyLayers()
  setupBasinBase(map).catch((err) => {
    console.error(err)
    openDefaultLayers()
  })
}

function applyLayers() {
  const map = mapInst.value
  if (!map) return
  const keys = Object.keys(layerGroups) as LayerKey[]
  keys.forEach(key => {
    const g = layerGroups[key]
    if (!g) return
    if (layers.value[key]) {
      if (!map.hasLayer(g)) map.addLayer(g)
    } else {
      if (map.hasLayer(g)) map.removeLayer(g)
    }
  })
}

watch(layers, () => applyLayers(), { deep: true })


function levelTag(level: string): string {
  if (level === '红色') return 'tag-red'
  if (level === '橙色') return 'tag-orange'
  if (level === '黄色') return 'tag-gold'
  return 'tag-blue'
}

const expandedWarn = ref('')
function locateWarning(w: { city: string }) {
  cancelIntro?.()
  const map = mapInst.value
  if (!map) return
  if (!w.city) {
    map.setView([36.65, 117.12], 7)
    return
  }
  const c = weatherByCity.get(w.city)
  map.setView([c?.lat ?? 36.65, c?.lng ?? 117.12], 8)
}

watch(scope, () => {
  refreshScopeView()
  flyToScope()
})

watch(locale, () => {
  mapInst.value?.closePopup()
  refreshScopeView()
})
</script>

<style scoped>
.disaster-page {
  display: flex;
  gap: 14px;
  height: calc(100vh - var(--topbar-height) - 32px);
}
.map-side {
  flex: 0 0 66%;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  overflow: hidden;
  position: relative;
}
.panel-side {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-right: 2px;
}

.map-headline {
  position: absolute;
  top: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1100;
  text-align: center;
  pointer-events: none;
}
.headline-title {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 2px;
  color: var(--map-title);
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.9);
}
.layer-legend {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 1100;
  background: rgba(255, 255, 255, 0.94);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 10px 12px;
  min-width: 130px;
}
.legend-title {
  font-size: 12px;
  color: var(--text-gold);
  margin-bottom: 6px;
  font-weight: 600;
}
.legend-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.legend-head-row .legend-title { margin-bottom: 0; }
.layer-legend:not(.collapsed) .legend-head-row { margin-bottom: 6px; }
.panel-toggle {
  cursor: pointer;
  color: var(--text-muted);
  font-family: inherit;
  font-size: 16px;
  padding: 0 4px;
  line-height: 1;
  border: none;
  background: transparent;
  transition: color 0.2s ease;
}
.panel-toggle:hover { color: var(--text-gold); }
.layer-legend.collapsed {
  min-width: 0;
  padding: 0;
  border-color: transparent;
  background: transparent;
  box-shadow: none;
}
.layer-legend.collapsed .legend-head-row { gap: 0; }
.layer-legend.collapsed .panel-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid var(--border-light);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: var(--shadow-card);
  color: var(--text-gold);
  font-size: 20px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
  padding: 2px 0;
  cursor: pointer;
}
.legend-item input { accent-color: var(--color-gold); }
.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}

.basin-legend {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 1100;
  width: 214px;
  padding: 8px 10px 9px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid var(--border-light);
  border-radius: 6px;
  backdrop-filter: blur(6px);
  box-shadow: 0 2px 10px rgba(94, 76, 48, 0.12);
}
.legend-head {
  font-size: 12px;
  color: var(--text-gold);
  margin-bottom: 6px;
}
.basin-legend .legend-head-row .legend-head { margin-bottom: 0; }
.basin-legend:not(.collapsed) .legend-head-row { margin-bottom: 6px; }
.basin-legend.collapsed {
  width: auto;
  padding: 0;
  border-color: transparent;
  background: transparent;
  backdrop-filter: none;
  box-shadow: none;
}
.basin-legend.collapsed .legend-head-row { gap: 0; }
.basin-legend.collapsed .panel-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid var(--border-light);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(6px);
  box-shadow: var(--shadow-card);
  color: var(--text-gold);
  font-size: 20px;
}
.legend-bar {
  height: 9px;
  border-radius: 5px;
  border: 1px solid var(--border-color);
}
.legend-axis {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 4px;
}
.legend-hint { display: inline-flex; align-items: center; gap: 3px; color: var(--text-muted); }
.legend-foot {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid var(--border-color);
  font-size: 11px;
  color: var(--text-muted);
}
.legend-swatch {
  display: inline-block;
  width: 12px;
  height: 8px;
  border-radius: 2px;
}
.legend-swatch.no-data {
  background: var(--map-nodata);
  border: 1px solid var(--map-nodata-border);
}
.legend-swatch.china {
  background: var(--map-nodata);
  border: 1px dashed var(--map-nodata-border);
}
.legend-swatch.quake {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #9B2C2C;
  opacity: 0.6;
}

:deep(.sd-city-label) {
  background: transparent;
  border: none;
}
:deep(.sd-far-view .sd-city-label) { display: none; }
:deep(.sd-city-label-inner) {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  white-space: nowrap;
  line-height: 1.35;
  pointer-events: none;
}
:deep(.sd-city-label-inner .sd-city-name) {
  font-size: 12px;
  color: var(--map-label-name);
  text-shadow: 0 0 3px rgba(255, 255, 255, 0.95), 0 1px 2px rgba(255, 255, 255, 0.9);
}
:deep(.sd-city-label-inner .sd-city-risk) {
  font-size: 12px;
  font-weight: 700;
  color: var(--map-label-value);
  text-shadow: 0 0 4px rgba(255, 255, 255, 0.95), 0 1px 2px rgba(255, 255, 255, 0.9);
}
:deep(.sd-city-label-inner.hot .sd-city-name) {
  font-size: 13px;
  color: var(--map-label-hot);
}
:deep(.sd-city-label-inner.on-deep .sd-city-name),
:deep(.sd-city-label-inner.on-deep .sd-city-risk) {
  color: #FFFFFF;
  text-shadow: var(--map-label-strong-shadow);
}

:deep(.leaflet-tooltip.sd-tooltip) {
  padding: 8px 10px;
  background: rgba(255, 255, 255, 0.96);
  border: 1px solid var(--border-light);
  border-radius: 6px;
  box-shadow: 0 2px 10px rgba(94, 76, 48, 0.12);
  color: var(--text-primary);
  font-size: 12px;
}
:deep(.sd-tooltip.leaflet-tooltip-top::before) {
  border-top-color: #FFFFFF;
}
:deep(.sd-tooltip.leaflet-tooltip-bottom::before) {
  border-bottom-color: #FFFFFF;
}
:deep(.sd-tip-name) {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 4px;
}
:deep(.sd-tip-tag) {
  display: inline-block;
  margin-left: 6px;
  padding: 0 5px;
  font-size: 10px;
  font-weight: 400;
  color: var(--text-gold);
  background: rgba(var(--rgb-gold), 0.16);
  border-radius: 8px;
}
:deep(.sd-tip-row) {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  line-height: 1.7;
  color: var(--text-secondary);
}
:deep(.sd-tip-none) {
  color: var(--text-muted);
  font-size: 11px;
  margin-top: 2px;
}
:deep(.sd-popup) {
  max-width: 272px;
}
:deep(.sd-popup-title) {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-gold);
  margin-bottom: 6px;
}
:deep(.sd-popup-row) {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.8;
}
:deep(.sd-popup-row b) {
  color: var(--text-primary);
  font-weight: 600;
}

.warn-list { display: flex; flex-direction: column; gap: 8px; }
.warn-source {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 2px;
  font-size: 11px;
  color: var(--text-muted);
}
.warn-source-dot {
  flex: 0 0 auto;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--border-color);
}
.warn-source-dot.live {
  background: #00A052;
  box-shadow: 0 0 0 3px rgba(0, 160, 82, 0.12);
}
.warn-empty {
  background: var(--bg-secondary);
  border: 1px dashed var(--border-color);
  border-radius: 6px;
  padding: 10px;
}
.warn-empty-head {
  font-size: 13px;
  color: var(--text-primary);
  margin-bottom: 6px;
}
.warn-empty-sub {
  font-size: 11px;
  color: var(--text-muted);
  margin-bottom: 4px;
}
.warn-rule {
  font-size: 11px;
  line-height: 1.7;
  color: var(--text-secondary);
}
.warn-item {
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 8px 10px;
  cursor: pointer;
}
.warn-item:hover { border-color: var(--color-gold); }
.warn-head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.warn-type { font-size: 13px; color: var(--text-primary); }
.warn-loc {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--text-secondary);
  margin-top: 4px;
}
.warn-measure {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-gold);
  background: rgba(var(--rgb-gold), 0.08);
  padding: 6px 8px;
  border-radius: 4px;
  line-height: 1.5;
}
.warn-origin {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-color);
  font-size: 11px;
  color: var(--text-secondary);
}
.warn-link {
  display: inline-block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--color-gold);
  text-decoration: underline;
}
.warn-expand {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-muted);
}
.warn-expand:hover { color: var(--text-gold); }

.card-title-note {
  font-size: 11px;
  font-weight: 400;
  color: var(--text-muted);
}

.wx-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.wx-item {
  min-width: 0;
  padding: 6px 8px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: 6px;
}
.wx-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.wx-city {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
}
.wx-temp {
  font-family: 'DIN', 'Arial', sans-serif;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-gold);
  white-space: nowrap;
}
.wx-desc,
.wx-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wx-desc {
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-secondary);
}
.wx-meta {
  margin-top: 1px;
  font-size: 10px;
  color: var(--text-muted);
}
.typhoon-status {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 400;
  color: var(--text-muted);
  white-space: nowrap;
}

.quake-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.quake-item {
  padding: 7px 9px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  border-radius: 6px;
}
.quake-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.quake-mag {
  flex: 0 0 auto;
  font-family: 'DIN', 'Arial', sans-serif;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-gold);
}
.quake-mag.strong { color: #D94F4F; }
.quake-place,
.quake-meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.quake-place {
  font-size: 12px;
  color: var(--text-primary);
}
.quake-meta {
  margin-top: 2px;
  font-size: 11px;
  color: var(--text-secondary);
}
</style>
