<template>
  <div class="comment-heat">
    <div class="heat-layout">
      <div class="common-card heat-map">
        <div class="card-title">
          <span>{{ t('评论热力分布（按评论关联城市）· {scope}', { scope: scopeLabel }) }}</span>
          <div class="legend-row">
            <span class="legend-label">{{ t('低') }}</span>
            <span class="legend-bar"></span>
            <span class="legend-label">{{ t('高') }}</span>
          </div>
        </div>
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

      <div class="heat-time">
        <ChartCard :title="t('各平台评论量（按情感构成）· {scope}', { scope: scopeLabel })" :option="platformBarOption" height="480px" />
      </div>
    </div>

    <div class="common-card evidence-card">
      <div class="card-title">
        <span>{{ t('热点城市实景核验 · 已覆盖 {n}/{total} 市', { n: evidenceCoverage().cities, total: evidenceCoverage().total }) }}</span>
      </div>
      <div class="evidence-city-row">
        <button
          v-for="c in mentioned.slice(0, 10)"
          :key="c.city"
          type="button"
          class="evidence-city-btn"
          :class="{ active: activeEvidenceCity === c.city }"
          @click="evidenceCity = c.city"
        >{{ t('{city}市', { city: c.city }) }}</button>
      </div>
      <div v-if="cityEvidence.length" class="evidence-grid">
        <div v-for="ev in cityEvidence" :key="ev.city + ev.title" class="evidence-item">
          <img class="evidence-img" :src="ev.imageUrl" :alt="ev.title" loading="lazy" />
          <div class="evidence-body">
            <div class="evidence-title">{{ t('{city}市 · {title}', { city: ev.city, title: ev.title }) }}</div>
            <div class="evidence-caption">{{ ev.caption }}</div>
            <div class="evidence-meta">{{ ev.credit }} · {{ t('许可：{license}', { license: ev.license }) }}</div>
            <a class="evidence-link" :href="ev.sourceUrl" target="_blank" rel="noopener noreferrer">{{ t('查看公开来源') }}</a>
          </div>
        </div>
      </div>
      <div v-else class="evidence-empty">{{ t('暂无已核验实景证据') }}</div>
    </div>
  </div>
</template>

﻿<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import L from 'leaflet'
import type { GeoJsonObject } from 'geojson'
import ChartCard from '../../components/common/ChartCard.vue'
import MapContainer from '../../components/common/MapContainer.vue'
import { useSocialOpinion } from '../../config/scopeSocial'
import { inScope, jitter, scope, scopeCity, scopeLabel } from '../../config/scopeData'
import { scopeCities, switchScopeToCity } from '../../config/cityScope'
import {
  CHINA_CENTER, CHINA_ZOOM, bindCityLabelZoom, bindRiverZoomEmphasis, buildYellowRiverLayer, ensureRiverPane,
  playNationalIntro, setupNationalBase,
} from '../../config/chinaMap'
import { NO_DATA_COLOR } from '../../config/heatScale'
import { loadCounties, type CountyFeatureCollection } from '../../config/localGeo'
import { isDeepColor, mapHeatColors } from '../../config/mapPalette'
import { createPressPicker } from '../../config/cityPick'
import type { PressPicker } from '../../config/cityPick'
import { themeAccent, themeLegend } from '../../config/theme'
import { t, tv, locale } from '../../config/i18n'
import { evidenceCoverage, evidenceForCity } from '../../config/socialEvidence'
import shandongGeoJson from '../../mock/shandong_cities.json'

const { summary, byCity, byPlatform } = useSocialOpinion()

const PLAIN_BACKGROUND = 'var(--map-bg, radial-gradient(ellipse at 50% 42%, #FCFEFC 0%, #F1F6F1 46%, #E3EBE4 100%))'

const HEAT_COLORS_FALLBACK = ['#EDFBF2', '#CFF3DC', '#A8E7BE', '#74D79B', '#3EC57A']
const mentioned = computed(() => byCity.value.filter((c) => c.count > 0))
const evidenceCity = ref('')
const activeEvidenceCity = computed(() =>
  evidenceCity.value || scopeCity.value || mentioned.value[0]?.city || '')
const cityEvidence = computed(() => evidenceForCity(activeEvidenceCity.value))
const maxValue = computed(() => Math.max(...mentioned.value.map((c) => c.count), 1))
const minValue = computed(() => Math.min(...mentioned.value.map((c) => c.count), maxValue.value))

function heatRatio(value: number): number {
  if (maxValue.value === minValue.value) return 1
  return (value - minValue.value) / (maxValue.value - minValue.value)
}

function heatColor(value: number): string {
  const HEAT_COLORS = mapHeatColors() ?? HEAT_COLORS_FALLBACK
  const idx = Math.min(HEAT_COLORS.length - 1, Math.floor(heatRatio(value) * HEAT_COLORS.length))
  return HEAT_COLORS[idx]
}

const cityValueMap = computed(() => {
  const m = new Map<string, number>()
  byCity.value.forEach((c) => { if (c.count > 0) m.set(c.city, c.count) })
  return m
})

interface CityFeature {
  properties: { name?: string; centroid?: [number, number]; center?: [number, number] }
}

function buildCityLabels(): L.LayerGroup {
  const g = L.layerGroup()
  const features = (shandongGeoJson as unknown as { features: CityFeature[] }).features
  features.forEach((f) => {
    const name = String(f.properties.name ?? '').replace('市', '')
    const centroid = f.properties.centroid ?? f.properties.center
    if (!name || !centroid) return
    const [lng, lat] = centroid
    const v = cityValueMap.value.get(name)
    const onDeep = v !== undefined && isDeepColor(heatColor(v))
    L.marker([lat, lng], {
      icon: L.divIcon({
        className: 'sd-city-label',
        html: `<div class="sd-city-label-inner${onDeep ? ' on-deep' : ''}"><span class="sd-city-name">${tv(name)}</span></div>`,
        iconSize: [0, 0],
      }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 600,
    }).addTo(g)
  })
  return g
}

function cityPopup(name: string, v: number | undefined): string {
  if (!inScope(name)) {
    return `<div style="font-size:13px"><b style="color:var(--text-gold)">${tv(name)}</b><br/>
      ${t('不在当前分析范围内（{scope}）', { scope: scopeLabel.value })}</div>`
  }
  if (v === undefined) {
    return `<div style="font-size:13px"><b style="color:var(--text-gold)">${tv(name)}</b><br/>
      ${t('当前筛选下暂无该市评论')}</div>`
  }
  return `<div style="font-size:13px">
    <b style="color:var(--text-gold)">${tv(name)}</b><br/>
    ${t('评论样本：')}<span style="font-weight:700">${v}</span> ${t('条')}
  </div>`
}

function cityStyle(name: string) {
  const v = cityValueMap.value.get(name)
  return {
    color: '#FFFFFF',
    weight: 1.5,
    fillColor: v !== undefined ? heatColor(v) : NO_DATA_COLOR(),
    fillOpacity: 0.85,
  }
}

let heatMap: L.Map | null = null
let choroplethLayer: L.GeoJSON | null = null
let heatLabelLayer: L.LayerGroup | null = null
let riverLayer: L.LayerGroup | null = null
const cityPolygons = new Map<string, L.Polygon>()
let pickCity: PressPicker<string> | null = null

function onClickCity(name: string) {
  const city = switchScopeToCity(name)
  if (!city) return
  if (scope.value === city) flyToScope()
}

function scopeBounds(): L.LatLngBounds | null {
  const city = scopeCity.value
  if (city) return cityPolygons.get(city)?.getBounds() ?? null
  const polys = scopeCities(scope.value).map((c) => cityPolygons.get(c)).filter((p): p is L.Polygon => !!p)
  if (!polys.length) return null
  const bounds = L.latLngBounds([])
  polys.forEach((p) => bounds.extend(p.getBounds()))
  return bounds
}

function flyToScope() {
  if (!heatMap) return
  const target = scopeBounds() ?? choroplethLayer?.getBounds()
  if (target) heatMap.fitBounds(target, { padding: [24, 24], animate: true, duration: 0.7 })
}

let countyGroup: L.GeoJSON | null = null
let countyToken = 0
let countyTimer: ReturnType<typeof setTimeout> | null = null

function countyValueOf(city: string, county: string): number {
  const base = cityValueMap.value.get(city) ?? 0
  return Math.max(0, Math.round(base * jitter(`heat-${city}-${county}`, 0.3)))
}

function clearCountyLayer() {
  countyToken += 1
  if (countyGroup && heatMap) heatMap.removeLayer(countyGroup)
  countyGroup = null
}

async function syncCountyLayer() {
  if (!heatMap) return
  const city = scopeCity.value
  if (!city) { clearCountyLayer(); return }
  const token = ++countyToken
  let fc: CountyFeatureCollection
  try {
    fc = await loadCounties(city)
  } catch (err) {
    console.error(err)
    return
  }
  if (token !== countyToken || !heatMap || scopeCity.value !== city) return
  if (countyGroup) heatMap.removeLayer(countyGroup)

  const options = {
    pane: 'sd-county',
    className: 'sd-grow',
    keyboard: false,
    style: (feature?: { properties?: { name?: string } }) => {
      const county = String(feature?.properties?.name ?? '')
      return {
        fillColor: heatColor(countyValueOf(city, county)),
        fillOpacity: 0.7,
        color: '#FFFFFF',
        weight: 1.3,
        opacity: 0.9,
        dashArray: '4 3',
      }
    },
    onEachFeature: (feature: { properties?: { name?: string } }, featLayer: L.Layer) => {
      const county = String(feature?.properties?.name ?? '')
      featLayer.bindTooltip(t('{county}　评论约 {n} 条（按市级评论量分配，演示口径）', { county, n: countyValueOf(city, county) }), {
        className: 'sd-tooltip', direction: 'top', offset: [0, -4], sticky: true,
      })
    },
  } as unknown as L.GeoJSONOptions
  countyGroup = L.geoJSON(fc as unknown as GeoJsonObject, options).addTo(heatMap)
}

function scheduleCountyLayer() {
  if (countyTimer) clearTimeout(countyTimer)
  countyTimer = setTimeout(() => { countyTimer = null; void syncCountyLayer() }, 0)
}

function refreshHeatMap() {
  if (!heatMap || !choroplethLayer) return
  choroplethLayer.setStyle((feature) => cityStyle(String(feature?.properties?.name || '').replace('市', '')))
  choroplethLayer.eachLayer((layer) => {
    const name = String((layer as L.GeoJSON & { feature?: CityFeature }).feature?.properties?.name || '').replace('市', '')
    layer.bindTooltip(cityPopup(name, cityValueMap.value.get(name)), {
      className: 'sd-tooltip', direction: 'top', offset: [0, -4], sticky: true,
    })
  })
  if (heatLabelLayer) {
    heatMap.removeLayer(heatLabelLayer)
    heatLabelLayer = buildCityLabels().addTo(heatMap)
  }
}

async function onMapReady(map: L.Map) {
  const national = await setupNationalBase(map)
  heatMap = map
  pickCity = createPressPicker<string>(map, (name) => onClickCity(name))

  map.createPane('sd-county')
  ;(map.getPane('sd-county') as HTMLElement).style.zIndex = '410'
  ensureRiverPane(map, 405)
  riverLayer = buildYellowRiverLayer()
  bindRiverZoomEmphasis(map, riverLayer)
  riverLayer.addTo(map)

  const options = {
    className: 'sd-grow-city',
    keyboard: false,
    style: (feature?: { properties?: { name?: string } }) => cityStyle(String(feature?.properties?.name || '').replace('市', '')),
    onEachFeature: (feature: { properties?: { name?: string } }, featLayer: L.Layer) => {
      const name = (feature?.properties?.name || '').replace('市', '')
      cityPolygons.set(name, featLayer as L.Polygon)
      featLayer.bindTooltip(cityPopup(name, cityValueMap.value.get(name)), {
        className: 'sd-tooltip', direction: 'top', offset: [0, -4], sticky: true,
      })
      pickCity?.(featLayer, name)
      featLayer.on({
        mouseover: (e) => {
          const l = e.target as L.Path
          l.setStyle({ fillOpacity: 1, weight: 2.5, color: themeAccent() })
          l.bringToFront()
        },
        mouseout: (e) => {
          const l = e.target as L.Path
          l.setStyle({ fillOpacity: 0.85, weight: 1.5, color: '#FFFFFF' })
        },
      })
    },
  } as unknown as L.GeoJSONOptions
  const choropleth = L.geoJSON(shandongGeoJson as unknown as GeoJsonObject, options).addTo(map)
  choroplethLayer = choropleth

  bindCityLabelZoom(map)
  heatLabelLayer = buildCityLabels().addTo(map)

  map.setMaxBounds(national.bounds.pad(0.2))
  playNationalIntro(map, {
    china: national.bounds,
    focus: choropleth.getBounds(),
    paddingTopLeft: [18, 18],
    paddingBottomRight: [18, 18],
    duration: 750,
    zoomOffset: 0.4,
  })

  scheduleCountyLayer()
}

watch([scope, summary, byCity], () => {
  refreshHeatMap()
  scheduleCountyLayer()
  flyToScope()
})

watch(locale, () => {
  heatMap?.closePopup()
  refreshHeatMap()
  scheduleCountyLayer()
})


const platformBarOption = computed<Record<string, unknown>>(() => {
  const rows = [...byPlatform.value].reverse()
  const seriesOf = (name: string, key: 'positive' | 'neutral' | 'negative', color: string) => ({
    name,
    type: 'bar',
    stack: 'total',
    barWidth: 22,
    itemStyle: { color },
    emphasis: { focus: 'series' },
    data: rows.map((r) => r[key]),
  })
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: { bottom: 0, textStyle: { color: themeLegend() } },
    grid: { left: 92, right: 30, top: 16, bottom: 54 },
    xAxis: { type: 'value', name: t('评论条数'), minInterval: 1 },
    yAxis: {
      type: 'category',
      data: rows.map((r) => tv(r.platform)),
      axisLabel: { fontSize: 11 },
    },
    series: [
      seriesOf(t('正面'), 'positive', '#00A052'),
      seriesOf(t('中性'), 'neutral', '#3A7BD5'),
      seriesOf(t('负面'), 'negative', '#D94F4F'),
    ],
  }
})
</script>

<style scoped>
.comment-heat {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.evidence-card { padding: 12px 14px; }
.evidence-city-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 6px 0 10px;
}
.evidence-city-btn {
  padding: 3px 10px;
  font-size: 12px;
  border-radius: 4px;
  border: 1px solid var(--border-light);
  background: var(--bg-secondary);
  color: var(--text-secondary);
  cursor: pointer;
}
.evidence-city-btn.active {
  border-color: var(--color-gold);
  color: var(--text-gold);
  font-weight: 600;
}
.evidence-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 10px;
}
.evidence-item {
  display: flex;
  gap: 10px;
  padding: 8px;
  border: 1px solid var(--border-light);
  border-radius: 5px;
  background: var(--bg-secondary);
}
.evidence-img {
  width: 140px;
  height: 96px;
  object-fit: cover;
  border-radius: 4px;
  flex-shrink: 0;
}
.evidence-body {
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-secondary);
  min-width: 0;
}
.evidence-title { font-weight: 700; color: var(--text-primary); }
.evidence-caption { margin-top: 2px; }
.evidence-meta { margin-top: 2px; color: var(--text-muted); }
.evidence-link {
  display: inline-block;
  margin-top: 2px;
  color: var(--text-gold);
  text-decoration: none;
}
.evidence-link:hover { text-decoration: underline; }
.evidence-empty {
  padding: 12px;
  font-size: 12px;
  color: var(--text-muted);
}
.heat-layout {
  display: flex;
  gap: 14px;
  margin-bottom: 10px;
}
.heat-map {
  flex: 0 0 60%;
  display: flex;
  flex-direction: column;
}
.heat-time {
  flex: 1;
  display: flex;
}
.heat-time > * {
  flex: 1;
}
.map-wrap {
  flex: 1;
  height: 480px;
  border-radius: 4px;
  overflow: hidden;
}
.legend-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}
.legend-bar {
  width: 90px;
  height: 10px;
  border-radius: 3px;
  background: linear-gradient(90deg, var(--map-heat, #EDFBF2, #CFF3DC, #A8E7BE, #74D79B, #3EC57A));
}
.legend-label {
  font-size: 11px;
  color: var(--text-secondary);
}

:deep(.sd-city-label) {
  background: transparent;
  border: none;
}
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
:deep(.sd-city-label-inner.on-deep .sd-city-name) {
  color: #FFFFFF;
  text-shadow: var(--map-label-strong-shadow);
}
:deep(.sd-far-view .sd-city-label) { display: none; }

.data-note {
  font-size: 11px;
  line-height: 1.7;
  color: var(--text-muted);
}
</style>
