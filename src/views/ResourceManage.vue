<template>
  <div class="resource-admin">
    <div class="admin-head common-card">
      <div class="head-main">
        <span class="admin-chip"><AppIcon name="resource" :size="14" />{{ t('文旅资源管理') }}</span>
        <span class="head-title">{{ t('文旅资源管理') }}</span>
        <span v-if="isAdmin" class="head-sub">{{ t('在地图上点选资源点即可编辑或删除；新增资源点时直接在地图上拾取位置。') }}</span>
        <span v-else class="head-sub">{{ t('当前为只读浏览模式，管理员登录后可编辑资源点。') }}</span>
      </div>
      <div class="head-actions">
        <span class="count-chip">{{ t('共 {n} 个资源点', { n: resources.length }) }}</span>
        <span v-if="conflictCount > 0" class="count-chip danger">{{ t('{n} 处红线冲突', { n: conflictCount }) }}</span>
        <button class="btn" type="button" @click="exportExcel">{{ t('导出Excel') }}</button>
        <button v-if="isAdmin" class="btn" type="button" @click="resetData">{{ t('恢复演示数据') }}</button>
        <button
          v-if="isAdmin"
          class="btn btn-primary"
          :class="{ active: mode === 'add' }"
          type="button"
          @click="startAdd"
        >
          {{ mode === 'add' ? t('正在地图选点…') : `+ ${t('新增资源点')}` }}
        </button>
      </div>
    </div>

    <div class="layout">
      <div class="map-card">
        <MapContainer
          :center="[36.6, 118.2]"
          :zoom="7"
          :min-zoom="4"
          :max-zoom="13"
          :zoom-snap="0.25"
          :scroll-wheel-zoom="true"
          :base-map="false"
          :base-background="PLAIN_BACKGROUND"
          @ready="onMapReady"
        >
          <div class="map-headline">{{ t('资源点位管理地图 · 点击 / 拖动点位') }}</div>

          <div class="map-legend" :class="{ collapsed: legendCollapsed }">
            <div class="legend-head-row">
              <div v-show="!legendCollapsed" class="legend-head">{{ t('资源点状态') }}</div>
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
              <div class="legend-row"><i class="dot normal"></i>{{ t('正常') }}<b>{{ statusCounts.normal }}</b></div>
              <div class="legend-row"><i class="dot warn"></i>{{ t('维护中') }}<b>{{ statusCounts.maintain }}</b></div>
              <div class="legend-row"><i class="dot off"></i>{{ t('已关闭') }}<b>{{ statusCounts.closed }}</b></div>
              <div class="legend-row"><i class="dot conflict"></i>{{ t('红线冲突') }}<b>{{ conflictCount }}</b></div>
              <div class="legend-tip">{{ t('点击点位：编辑 / 删除；拖动选中点位：调整坐标') }}</div>
            </template>
          </div>

          <div v-if="mode === 'add'" class="map-add-tip">
            <AppIcon name="pin" :size="13" />
            {{ t('新增模式：点击地图拾取新资源点位置（也可拖动临时标记微调）') }}
          </div>
        </MapContainer>
      </div>

      <aside class="side-panel">
        <div v-if="mode === 'view'" class="side-card common-card list-card">
          <div class="card-title">
            <span>{{ t('资源清单（{n} 条）', { n: filteredResources.length }) }}</span>
            <button v-if="filtersActive" class="mini-btn" type="button" @click="clearFilters">{{ t('清空筛选') }}</button>
          </div>

          <div class="filter-grid">
            <input
              v-model="keyword"
              class="filter-search"
              type="search"
              :placeholder="t('搜索资源名称 / 类型 / 城市')"
            />
            <select v-model="filterType">
              <option value="all">{{ t('全部类型') }}</option>
              <option v-for="it in typeOptions" :key="it" :value="it">{{ tv(it) }}</option>
            </select>
            <select v-model="filterCity">
              <option value="all">{{ t('全部城市') }}</option>
              <option v-for="c in cityOptions" :key="c" :value="c">{{ tv(c) }}</option>
            </select>
          </div>
          <div v-if="isAdmin" class="list-hint">{{ t('点击任意一条可定位到地图点位并打开编辑') }}</div>

          <div class="res-list">
            <div
              v-for="r in filteredResources"
              :key="r.id"
              class="res-row"
              :class="{ conflict: isConflict(r.id) }"
              @click="openResource(r.id, true)"
            >
              <i class="res-dot" :class="statusClass(r.status)"></i>
              <div class="res-main">
                <div class="res-name">
                  <span class="res-name-text">{{ tv(r.name) }}</span>
                  <span v-if="isConflict(r.id)" class="tag tag-red">{{ t('冲突') }}</span>
                </div>
                <div class="res-meta">
                  {{ tv(r.type) }} · {{ tv(r.level) }} · {{ t('{city}市', { city: normCity(r.city) }) }}
                </div>
              </div>
              <span class="tag" :class="statusTag(r.status)">{{ tv(r.status) }}</span>
            </div>
            <div v-if="filteredResources.length === 0" class="empty">{{ t('暂无符合条件的资源') }}</div>
          </div>
        </div>

        <div v-else class="side-card common-card editor-card">
          <div class="card-title">
            <span>{{ mode === 'add' ? t('新增资源点') : t('编辑资源点') }}</span>
            <span class="close-btn" :title="t('取消')" @click="cancelEdit"><AppIcon name="close" :size="12" /></span>
          </div>

          <div v-if="selectedConflict" class="conflict-box">
            <div class="conflict-title"><AppIcon name="warn" :size="13" />{{ t('生态红线冲突') }}</div>
            <div class="conflict-reason">{{ tv(selectedConflict.reason) }}</div>
          </div>

          <div v-if="mode === 'edit' && selected" class="editor-meta">
            <span>{{ t('更新时间：{time}', { time: selected.updateTime }) }}</span>
            <span class="editor-meta-hint">{{ t('直接拖动地图上的选中点位，坐标会同步更新') }}</span>
          </div>

          <label class="form-row">
            <span>{{ t('资源名称') }}</span>
            <input v-model="draft.name" :placeholder="t('请输入资源名称')" />
          </label>
          <label class="form-row">
            <span>{{ t('资源类型') }}</span>
            <select v-model="draft.type" @change="onTypeChange">
              <option v-for="it in typeOptions" :key="it" :value="it">{{ tv(it) }}</option>
            </select>
          </label>
          <label class="form-row">
            <span>{{ t('资源等级') }}</span>
            <select v-model="draft.level">
              <option v-for="l in draftLevelOptions" :key="l" :value="l">{{ tv(l) }}</option>
            </select>
          </label>
          <label class="form-row">
            <span>{{ t('所在城市') }}</span>
            <select v-model="draft.city">
              <option v-for="c in cityOptions" :key="c" :value="c">{{ tv(c) }}</option>
            </select>
          </label>
          <label class="form-row">
            <span>{{ t('状态') }}</span>
            <select v-model="draft.status">
              <option v-for="s in STATUS_OPTIONS" :key="s" :value="s">{{ tv(s) }}</option>
            </select>
          </label>

          <div class="coord-head">{{ t('点位坐标（随地图拖动 / 点选自动更新）') }}</div>
          <div class="coord-grid">
            <label>
              <span>{{ t('经度') }}</span>
              <input v-model.number="draft.lng" type="number" step="0.0001" />
            </label>
            <label>
              <span>{{ t('纬度') }}</span>
              <input v-model.number="draft.lat" type="number" step="0.0001" />
            </label>
          </div>

          <p v-if="draftError" class="form-error">{{ draftError }}</p>

          <div class="editor-foot">
            <button v-if="mode === 'edit'" class="btn btn-danger" type="button" @click="deleteSelected">
              {{ t('删除该点位') }}
            </button>
            <span class="foot-spacer"></span>
            <button class="btn" type="button" @click="cancelEdit">{{ t('取消') }}</button>
            <button class="btn btn-primary" type="button" @click="saveDraft">{{ t('保存') }}</button>
          </div>
        </div>
      </aside>
    </div>

    <transition name="toast-fade">
      <div v-if="toastText" class="page-toast">{{ toastText }}</div>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import L from 'leaflet'
import type { GeoJsonObject } from 'geojson'
import MapContainer from '../components/common/MapContainer.vue'
import AppIcon from '../components/common/AppIcon.vue'
import { mockConflictList, mockHomeData, mockResourceList, mockResourceTree } from '../mock'
import { CITY_CENTERS } from '../config/cityCounties'
import { SHANDONG_CITIES } from '../config/shandongRegions'
import { setupNationalBase } from '../config/chinaMap'
import { nearestCity, normCity } from '../config/scopeData'
import { themeAccent, themeAccentAlpha } from '../config/theme'
import { locale, t, tv } from '../config/i18n'
import { isAdmin } from '../config/userProfile'
import { iconSvg } from '../config/icons'
import type { AdminCityFeatureCollection, ConflictItem, ResourceItem } from '../types'

interface EditableResource extends ResourceItem {
  lng: number
  lat: number
}

type EditorMode = 'view' | 'edit' | 'add'

interface StoredPayload {
  version: number
  rows: EditableResource[]
}

const STORAGE_KEY = 'sd-resource-admin-points-v1'
const PLAIN_BACKGROUND = 'var(--map-bg, radial-gradient(ellipse at 50% 42%, #FCFEFC 0%, #F1F6F1 46%, #E3EBE4 100%))'

const RESOURCE_TYPES = mockResourceTree.map((node) => node.type)
const STATUS_OPTIONS: ResourceItem['status'][] = ['正常', '维护中', '已关闭']
const CITY_OPTIONS = [...SHANDONG_CITIES]

const LEVELS_BY_TYPE: Record<string, string[]> = {
  'A级景区': ['5A', '4A', '3A', '2A', '1A'],
  '文博场馆': ['一级', '二级', '三级', '5A'],
  '非遗项目': ['国家级', '省级', '市级'],
  '乡村旅游点': ['全国重点村', '省级重点村', '省级特色村', '省级'],
}

const TYPE_ICONS: Record<string, string> = {
  'A级景区': 'scenic',
  '文博场馆': 'heritage',
  '非遗项目': 'music',
  '乡村旅游点': 'leaf',
}

function baseLevels(type: string): string[] {
  return LEVELS_BY_TYPE[type] ?? ['5A', '4A', '3A']
}

function levelOptionsFor(type: string, current: string): string[] {
  const base = baseLevels(type)
  return current && !base.includes(current) ? [...base, current] : base
}

function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function hash01(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967295
}

function treeTypeOf(raw: string): string {
  if (raw.includes('文博') || raw.includes('博物') || raw.includes('场馆')) return '文博场馆'
  if (raw.includes('非遗')) return '非遗项目'
  if (raw.includes('村') || raw.includes('乡')) return '乡村旅游点'
  return 'A级景区'
}

function levelOfFlow(flow: number): string {
  if (flow >= 25000) return '5A'
  if (flow >= 15000) return '4A'
  if (flow >= 8000) return '3A'
  return '2A'
}

function cityCenter(name: string): { lng: number; lat: number } {
  return CITY_CENTERS[normCity(name) as keyof typeof CITY_CENTERS] ?? CITY_CENTERS.济南
}

function demoResources(): EditableResource[] {
  const seen = new Set<string>()
  const rows: EditableResource[] = []

  mockResourceList.forEach((r) => {
    const home = mockHomeData.resourcePoints.find((p) => p.name === r.name)
    const center = cityCenter(r.city)
    const lng = center.lng + (hash01(`lng-${r.id}`) - 0.5) * 0.16
    const lat = center.lat + (hash01(`lat-${r.id}`) - 0.5) * 0.12
    rows.push({
      ...r,
      lng: home?.lng ?? Number(lng.toFixed(4)),
      lat: home?.lat ?? Number(lat.toFixed(4)),
    })
    seen.add(r.name)
  })

  mockHomeData.resourcePoints.forEach((p, i) => {
    if (seen.has(p.name)) return
    rows.push({
      id: `pt-${p.id}`,
      name: p.name,
      type: treeTypeOf(p.type),
      level: levelOfFlow(p.flow),
      city: normCity(p.city),
      status: p.status === '预警' ? '维护中' : '正常',
      updateTime: `2026-09-${String(10 + ((i * 3) % 14)).padStart(2, '0')}`,
      lng: p.lng,
      lat: p.lat,
    })
  })

  return rows
}

function isStatus(value: unknown): value is ResourceItem['status'] {
  return value === '正常' || value === '维护中' || value === '已关闭'
}

function parseStored(raw: string): EditableResource[] | null {
  try {
    const data = JSON.parse(raw) as Partial<StoredPayload>
    if (!data || data.version !== 1 || !Array.isArray(data.rows)) return null
    const rows: EditableResource[] = []
    data.rows.forEach((item) => {
      if (!item || typeof item !== 'object') return
      const r = item as Partial<EditableResource>
      if (typeof r.id !== 'string' || !r.id) return
      if (typeof r.name !== 'string' || !r.name) return
      if (typeof r.lng !== 'number' || !Number.isFinite(r.lng)) return
      if (typeof r.lat !== 'number' || !Number.isFinite(r.lat)) return
      if (!isStatus(r.status)) return
      rows.push({
        id: r.id,
        name: r.name,
        type: typeof r.type === 'string' && r.type ? r.type : RESOURCE_TYPES[0],
        level: typeof r.level === 'string' && r.level ? r.level : baseLevels(r.type ?? '')[0] ?? '5A',
        city: typeof r.city === 'string' && r.city ? normCity(r.city) : '济南',
        status: r.status,
        updateTime: typeof r.updateTime === 'string' && r.updateTime ? r.updateTime : today(),
        lng: r.lng,
        lat: r.lat,
      })
    })
    return rows
  } catch {
    return null
  }
}

function loadResources(): EditableResource[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const rows = parseStored(raw)
      if (rows) return rows
    }
  } catch {
  }
  return demoResources()
}

const resources = ref<EditableResource[]>(loadResources())
const mode = ref<EditorMode>('view')
const selectedId = ref('')
const legendCollapsed = ref(true)
const keyword = ref('')
const filterType = ref('all')
const filterCity = ref('all')
const draftError = ref('')
const toastText = ref('')

const conflictMap = new Map<string, ConflictItem>(mockConflictList.map((c) => [c.id, c]))

const typeOptions = RESOURCE_TYPES
const cityOptions = CITY_OPTIONS

const selected = computed<EditableResource | null>(
  () => resources.value.find((r) => r.id === selectedId.value) ?? null,
)
const selectedConflict = computed<ConflictItem | null>(() =>
  selected.value ? conflictMap.get(selected.value.id) ?? null : null,
)
const conflictCount = computed(() => resources.value.filter((r) => conflictMap.has(r.id)).length)
const statusCounts = computed(() => ({
  normal: resources.value.filter((r) => r.status === '正常').length,
  maintain: resources.value.filter((r) => r.status === '维护中').length,
  closed: resources.value.filter((r) => r.status === '已关闭').length,
}))
const filtersActive = computed(
  () => !!keyword.value.trim() || filterType.value !== 'all' || filterCity.value !== 'all',
)

const filteredResources = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return resources.value.filter((r) => {
    if (filterType.value !== 'all' && r.type !== filterType.value) return false
    if (filterCity.value !== 'all' && normCity(r.city) !== filterCity.value) return false
    if (!kw) return true
    const haystack = [r.name, tv(r.name), r.type, tv(r.type), r.level, tv(r.level), r.city, tv(r.city)]
      .join(' ')
      .toLowerCase()
    return haystack.includes(kw)
  })
})

const draft = reactive({
  name: '',
  type: RESOURCE_TYPES[0],
  level: baseLevels(RESOURCE_TYPES[0])[0] ?? '5A',
  city: '济南',
  status: '正常' as ResourceItem['status'],
  lng: CITY_CENTERS.济南.lng,
  lat: CITY_CENTERS.济南.lat,
})
const draftLevelOptions = computed(() => levelOptionsFor(draft.type, draft.level))

// 资源名称以中文为原始数据；非中文界面在名称输入框中展示译文，
// 只有用户实际改写名称时才把输入内容作为新的原始名称保存。
const draftNameCanonical = ref('')
const draftNameLocalized = ref('')

let mapInst: L.Map | null = null
let markerLayer: L.LayerGroup | null = null
let markers = new Map<string, L.Marker>()
let draftMarker: L.Marker | null = null
let shandongFc: AdminCityFeatureCollection | null = null
let cityLabelLayer: L.LayerGroup | null = null
let toastTimer: number | undefined

function isConflict(id: string): boolean {
  return conflictMap.has(id)
}

function statusClass(status: ResourceItem['status']): string {
  if (status === '正常') return 'ok'
  if (status === '维护中') return 'warn'
  return 'off'
}

function statusTag(status: ResourceItem['status']): string {
  if (status === '正常') return 'tag-green'
  if (status === '维护中') return 'tag-orange'
  return 'tag-red'
}

function statusColor(status: ResourceItem['status']): string {
  if (status === '正常') return '#00A052'
  if (status === '维护中') return '#D9A13B'
  return '#D94F4F'
}

function showToast(message: string) {
  toastText.value = message
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    toastText.value = ''
  }, 2600)
}

function markerIcon(r: EditableResource, selectedPoint: boolean): L.DivIcon {
  const classes = ['res-poi']
  if (selectedPoint) classes.push('selected')
  if (isConflict(r.id)) classes.push('conflict')
  return L.divIcon({
    className: 'res-poi-wrap',
    html: `<span class="${classes.join(' ')}" style="--res-color:${statusColor(r.status)}">${iconSvg(TYPE_ICONS[r.type] ?? 'pin', 12)}</span>`,
    iconSize: [0, 0],
  })
}

function draftIcon(): L.DivIcon {
  return L.divIcon({
    className: 'res-poi-wrap',
    html: `<span class="res-poi draft">${iconSvg('pin', 13)}</span>`,
    iconSize: [0, 0],
  })
}

function rebuildMarkers() {
  if (!mapInst) return
  if (markerLayer) mapInst.removeLayer(markerLayer)
  const group = L.layerGroup()
  const next = new Map<string, L.Marker>()

  resources.value.forEach((r) => {
    const isSelected = mode.value === 'edit' && r.id === selectedId.value
    const marker = L.marker([r.lat, r.lng], {
      pane: 'res-poi',
      icon: markerIcon(r, isSelected),
      draggable: isSelected && isAdmin.value,
      autoPan: true,
      keyboard: false,
      zIndexOffset: isSelected ? 900 : 400,
    })
    marker.bindTooltip(`${tv(r.name)} · ${tv(r.type)}`, {
      className: 'res-tooltip',
      direction: 'top',
      offset: [0, -14],
    })
    marker.on('click', () => openResource(r.id, false))
    if (isSelected) marker.on('dragend', onMarkerDragEnd)
    marker.addTo(group)
    next.set(r.id, marker)
  })

  markerLayer = group
  markers = next
  group.addTo(mapInst)
  syncDraftMarker()
}

function applyDraftLatLng(ll: L.LatLng, syncCity = true) {
  draft.lng = Number(ll.lng.toFixed(4))
  draft.lat = Number(ll.lat.toFixed(4))
  if (syncCity) draft.city = nearestCity(draft.lng, draft.lat)
}

function onMarkerDragEnd(event: L.LeafletEvent) {
  const marker = event.target as L.Marker
  applyDraftLatLng(marker.getLatLng())
}

function removeDraftMarker() {
  if (draftMarker && mapInst) mapInst.removeLayer(draftMarker)
  draftMarker = null
}

function syncDraftMarker() {
  if (!mapInst) return
  if (mode.value !== 'add') {
    removeDraftMarker()
    return
  }
  if (!draftMarker) {
    draftMarker = L.marker([draft.lat, draft.lng], {
      pane: 'res-poi',
      icon: draftIcon(),
      draggable: true,
      autoPan: true,
      keyboard: false,
      zIndexOffset: 1200,
    })
    draftMarker.bindTooltip(t('新资源点 · 可拖动调整'), {
      className: 'res-tooltip',
      direction: 'top',
      offset: [0, -14],
    })
    draftMarker.on('dragend', (event: L.LeafletEvent) => {
      applyDraftLatLng((event.target as L.Marker).getLatLng())
    })
    draftMarker.addTo(mapInst)
  } else {
    draftMarker.setLatLng([draft.lat, draft.lng])
  }
}

function onMapClick(event: L.LeafletMouseEvent) {
  if (mode.value !== 'add') return
  applyDraftLatLng(event.latlng)
  syncDraftMarker()
}

function refreshCityLabels() {
  if (!mapInst || !shandongFc) return
  if (cityLabelLayer) mapInst.removeLayer(cityLabelLayer)
  const group = L.layerGroup()
  shandongFc.features.forEach((f) => {
    const [lng, lat] = f.properties.centroid
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return
    L.marker([lat, lng], {
      pane: 'res-base',
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: 'res-city-label',
        html: `<span>${t(f.properties.name.replace(/市$/, ''))}</span>`,
        iconSize: [0, 0],
      }),
    }).addTo(group)
  })
  cityLabelLayer = group
  group.addTo(mapInst)
}

async function setupAdminBase(m: L.Map) {
  try {
    const [, res] = await Promise.all([
      setupNationalBase(m),
      fetch(`${import.meta.env.BASE_URL}shandong.json`),
    ])
    if (mapInst !== m) return
    if (!res.ok) throw new Error(String(res.status))
    const fc = (await res.json()) as AdminCityFeatureCollection
    if (mapInst !== m) return
    shandongFc = fc

    const cityLayer = L.geoJSON(fc as unknown as GeoJsonObject, {
      pane: 'res-base',
      interactive: false,
      style: {
        color: themeAccentAlpha(0.45),
        weight: 1.1,
        opacity: 0.9,
        fillColor: themeAccent(),
        fillOpacity: 0.06,
      },
    }).addTo(m)

    refreshCityLabels()
    m.fitBounds(cityLayer.getBounds(), { padding: [14, 14], animate: false })
  } catch (err) {
    console.error(err)
  }
}

function onMapReady(m: L.Map) {
  mapInst = m
  m.createPane('res-base')
  m.createPane('res-poi')
  const basePane = m.getPane('res-base')
  const poiPane = m.getPane('res-poi')
  if (basePane) basePane.style.zIndex = '380'
  if (poiPane) poiPane.style.zIndex = '460'
  m.on('click', onMapClick)
  rebuildMarkers()
  void setupAdminBase(m)
}

function openResource(id: string, fly: boolean) {
  if (!isAdmin.value) return
  const r = resources.value.find((item) => item.id === id)
  if (!r) return
  selectedId.value = id
  mode.value = 'edit'
  draftNameCanonical.value = r.name
  draftNameLocalized.value = tv(r.name)
  Object.assign(draft, {
    name: draftNameLocalized.value,
    type: r.type,
    level: r.level,
    city: r.city,
    status: r.status,
    lng: r.lng,
    lat: r.lat,
  })
  draftError.value = ''
  removeDraftMarker()
  rebuildMarkers()
  if (fly && mapInst) {
    mapInst.flyTo([r.lat, r.lng], Math.max(mapInst.getZoom(), 9), { duration: 0.6 })
  }
}

function startAdd() {
  if (!isAdmin.value) return
  if (mode.value === 'add') {
    cancelEdit()
    return
  }
  mode.value = 'add'
  selectedId.value = ''
  draftNameCanonical.value = ''
  draftNameLocalized.value = ''
  const center = mapInst?.getCenter() ?? L.latLng(CITY_CENTERS.济南.lat, CITY_CENTERS.济南.lng)
  Object.assign(draft, {
    name: '',
    type: RESOURCE_TYPES[0],
    level: baseLevels(RESOURCE_TYPES[0])[0] ?? '5A',
    city: nearestCity(center.lng, center.lat),
    status: '正常' as ResourceItem['status'],
    lng: Number(center.lng.toFixed(4)),
    lat: Number(center.lat.toFixed(4)),
  })
  draftError.value = ''
  rebuildMarkers()
  syncDraftMarker()
  showToast(t('新增模式：请在地图上点击选择资源点位置'))
}

function cancelEdit() {
  mode.value = 'view'
  selectedId.value = ''
  draftError.value = ''
  removeDraftMarker()
  rebuildMarkers()
}

function onTypeChange() {
  const base = baseLevels(draft.type)
  if (!base.includes(draft.level)) draft.level = base[0] ?? draft.level
}

function saveDraft() {
  const typedName = draft.name.trim()
  if (!typedName) {
    draftError.value = t('请填写资源名称')
    return
  }
  const name =
    mode.value === 'edit' && typedName === draftNameLocalized.value
      ? draftNameCanonical.value
      : typedName
  const lng = Number(draft.lng)
  const lat = Number(draft.lat)
  if (!Number.isFinite(lng) || lng < -180 || lng > 180 || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    draftError.value = t('请在地图上选择有效的位置')
    return
  }
  const nextLng = Number(lng.toFixed(4))
  const nextLat = Number(lat.toFixed(4))

  if (mode.value === 'add') {
    const record: EditableResource = {
      id: `res-${Date.now().toString(36)}`,
      name,
      type: draft.type,
      level: draft.level,
      city: normCity(draft.city),
      status: draft.status,
      updateTime: today(),
      lng: nextLng,
      lat: nextLat,
    }
    resources.value = [record, ...resources.value]
    selectedId.value = record.id
    mode.value = 'edit'
    draftError.value = ''
    removeDraftMarker()
    persistResources()
    rebuildMarkers()
    showToast(t('已新增资源点【{name}】', { name }))
    return
  }

  const r = selected.value
  if (!r) return
  r.name = name
  r.type = draft.type
  r.level = draft.level
  r.city = normCity(draft.city)
  r.status = draft.status
  r.lng = nextLng
  r.lat = nextLat
  r.updateTime = today()
  draftNameCanonical.value = name
  draftNameLocalized.value = tv(name)
  draft.name = draftNameLocalized.value
  draftError.value = ''
  persistResources()
  rebuildMarkers()
  showToast(t('已保存资源点【{name}】', { name: draftNameLocalized.value }))
}

function deleteSelected() {
  const r = selected.value
  if (!r) return
  if (!window.confirm(t('确认删除资源【{name}】？此操作不可恢复。', { name: tv(r.name) }))) return
  resources.value = resources.value.filter((item) => item.id !== r.id)
  mode.value = 'view'
  selectedId.value = ''
  persistResources()
  rebuildMarkers()
  showToast(t('已删除资源点【{name}】', { name: tv(r.name) }))
}

function resetData() {
  if (!window.confirm(t('确认恢复演示资源数据？当前新增、编辑和删除的改动将丢失。'))) return
  resources.value = demoResources()
  mode.value = 'view'
  selectedId.value = ''
  keyword.value = ''
  filterType.value = 'all'
  filterCity.value = 'all'
  draftError.value = ''
  removeDraftMarker()
  persistResources()
  rebuildMarkers()
  showToast(t('已恢复演示资源数据'))
}

function persistResources() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, rows: resources.value }))
  } catch {
  }
}

function clearFilters() {
  keyword.value = ''
  filterType.value = 'all'
  filterCity.value = 'all'
}

function exportExcel() {
  showToast(t('正在导出资源清单 Excel（占位）...'))
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && mode.value !== 'view') cancelEdit()
}

watch([() => draft.lng, () => draft.lat], () => {
  if (mode.value === 'add') {
    syncDraftMarker()
  } else if (mode.value === 'edit' && selectedId.value) {
    markers.get(selectedId.value)?.setLatLng([draft.lat, draft.lng])
  }
})

watch(locale, () => {
  refreshCityLabels()
  rebuildMarkers()
  if (
    mode.value === 'edit' &&
    draftNameCanonical.value &&
    draft.name === draftNameLocalized.value
  ) {
    draftNameLocalized.value = tv(draftNameCanonical.value)
    draft.name = draftNameLocalized.value
  }
})

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  window.clearTimeout(toastTimer)
  mapInst = null
})
</script>

<style scoped>
.resource-admin {
  display: flex;
  flex-direction: column;
  gap: 12px;
  height: calc(100vh - var(--topbar-height) - 32px);
}

.admin-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 16px;
}
.head-main {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
}
.admin-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(var(--rgb-gold), 0.12);
  border: 1px solid rgba(var(--rgb-gold), 0.4);
  color: var(--text-gold);
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}
.head-title {
  font-size: 17px;
  font-weight: 700;
  color: var(--text-primary);
}
.head-sub {
  font-size: 12px;
  color: var(--text-muted);
}
.head-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.count-chip {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  font-size: 12px;
  white-space: nowrap;
}
.count-chip.danger {
  color: var(--status-danger);
  background: rgba(var(--rgb-red), 0.1);
  border-color: rgba(var(--rgb-red), 0.3);
}
.btn-primary.active {
  box-shadow: 0 0 0 3px rgba(var(--rgb-gold), 0.22);
}

.layout {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 12px;
}
.map-card {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--map-solid);
}
.side-panel {
  width: 380px;
  flex-shrink: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.side-card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 14px 16px;
}
.side-card .card-title {
  margin-bottom: 10px;
}

.filter-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.filter-search {
  grid-column: 1 / -1;
}
.filter-grid input,
.filter-grid select {
  width: 100%;
  min-width: 0;
  padding: 6px 8px;
  font-size: 12px;
}
.list-hint {
  margin: 8px 0 6px;
  font-size: 11px;
  color: var(--text-muted);
}
.res-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding-right: 2px;
}
.res-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}
.res-row:hover {
  background: var(--bg-card-hover);
  border-color: var(--border-color);
}
.res-row.conflict {
  background: rgba(var(--rgb-red), 0.05);
}
.res-row.conflict:hover {
  background: rgba(var(--rgb-red), 0.09);
}
.res-dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--status-success);
}
.res-dot.warn { background: var(--status-warning); }
.res-dot.off { background: var(--status-danger); }
.res-main {
  flex: 1;
  min-width: 0;
}
.res-name {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 13px;
  color: var(--text-primary);
}
.res-name-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.res-name .tag {
  flex-shrink: 0;
  padding: 1px 5px;
  font-size: 10px;
}
.res-meta {
  margin-top: 3px;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.res-row > .tag {
  flex-shrink: 0;
}
.empty {
  padding: 26px 0;
  text-align: center;
  color: var(--text-muted);
  font-size: 12px;
}
.mini-btn {
  padding: 0;
  border: none;
  background: none;
  color: var(--text-gold);
  font-size: 11px;
  cursor: pointer;
}
.mini-btn:hover { text-decoration: underline; }

.editor-card {
  overflow-y: auto;
}
.conflict-box {
  margin-bottom: 12px;
  padding: 9px 10px;
  border: 1px solid rgba(var(--rgb-red), 0.35);
  border-radius: 6px;
  background: rgba(var(--rgb-red), 0.07);
}
.conflict-title {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-bottom: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--status-danger);
}
.conflict-reason {
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-secondary);
}
.editor-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--border-color);
  font-size: 11px;
  color: var(--text-muted);
}
.editor-meta-hint { color: var(--text-gold); }
.form-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.form-row > span {
  flex-shrink: 0;
  width: 64px;
  text-align: right;
  font-size: 12px;
  color: var(--text-secondary);
}
.form-row input,
.form-row select {
  flex: 1;
  min-width: 0;
  padding: 6px 8px;
  font-size: 12px;
}
.coord-head {
  margin: 12px 0 8px;
  padding-left: 8px;
  border-left: 3px solid var(--color-gold);
  font-size: 12px;
  color: var(--text-secondary);
}
.coord-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.coord-grid label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-muted);
}
.coord-grid label span {
  flex-shrink: 0;
}
.coord-grid input {
  width: 100%;
  min-width: 0;
  padding: 6px 8px;
  font-size: 12px;
}
.form-error {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--status-danger);
}
.editor-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--border-color);
}
.foot-spacer { flex: 1; }
.btn-danger {
  background: var(--status-danger);
  color: #FFFFFF;
  border: none;
  font-weight: 600;
}
.btn-danger:hover {
  opacity: 0.9;
}
.close-btn {
  display: inline-flex;
  align-items: center;
  color: var(--text-muted);
  cursor: pointer;
}
.close-btn:hover { color: var(--text-gold); }

.map-headline {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1100;
  max-width: 62%;
  pointer-events: none;
  text-align: center;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 1px;
  color: var(--map-title);
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.9);
  white-space: nowrap;
}
.map-legend {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 1100;
  min-width: 172px;
  padding: 10px 12px;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.92);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
  box-shadow: 0 2px 10px rgba(94, 76, 48, 0.12);
  font-size: 12px;
  color: var(--text-secondary);
}
.legend-head {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 700;
  color: var(--text-gold);
}
.legend-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.legend-head-row .legend-head { margin-bottom: 0; }
.map-legend:not(.collapsed) .legend-head-row { margin-bottom: 6px; }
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
.map-legend.collapsed {
  min-width: 0;
  padding: 0;
  border-color: transparent;
  background: transparent;
  backdrop-filter: none;
  box-shadow: none;
}
.map-legend.collapsed .legend-head-row { gap: 0; }
.map-legend.collapsed .panel-toggle {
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
.legend-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  white-space: nowrap;
}
.legend-row b {
  margin-left: auto;
  color: var(--text-primary);
  font-weight: 600;
}
.legend-row .dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 2px solid #FFFFFF;
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12);
}
.dot.normal { background: #00A052; }
.dot.warn { background: #D9A13B; }
.dot.off { background: #D94F4F; }
.dot.conflict {
  background: #FFFFFF;
  border: 2px solid #D94F4F;
}
.legend-tip {
  margin-top: 7px;
  padding-top: 7px;
  border-top: 1px solid var(--border-color);
  max-width: 190px;
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-muted);
  white-space: normal;
}
.map-add-tip {
  position: absolute;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  z-index: 1100;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: calc(100% - 32px);
  padding: 7px 12px;
  border: 1px dashed var(--color-gold);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.95);
  color: var(--text-gold);
  font-size: 12px;
  white-space: nowrap;
  box-shadow: var(--shadow-card);
}

.page-toast {
  position: fixed;
  left: 50%;
  bottom: 34px;
  transform: translateX(-50%);
  z-index: 5000;
  max-width: min(90vw, 560px);
  padding: 9px 16px;
  border-radius: 999px;
  background: rgba(30, 36, 32, 0.92);
  color: #FFFFFF;
  font-size: 12.5px;
  line-height: 1.5;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
}
.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

:deep(.res-poi-wrap) {
  background: transparent;
  border: none;
}
:deep(.res-poi) {
  position: absolute;
  left: 0;
  top: 0;
  transform: translate(-50%, -50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 19px;
  height: 19px;
  border: 1.5px solid #FFFFFF;
  border-radius: 50%;
  background: var(--res-color, var(--color-gold));
  color: #FFFFFF;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.3);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
  cursor: pointer;
}
:deep(.res-poi:hover) {
  transform: translate(-50%, -50%) scale(1.14);
}
:deep(.res-poi.selected) {
  width: 30px;
  height: 30px;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.9), 0 0 0 6px rgba(var(--rgb-gold), 0.35), 0 2px 8px rgba(0, 0, 0, 0.35);
  animation: resPulse 1.6s ease-out infinite;
}
:deep(.res-poi.conflict) {
  border-color: #D94F4F;
  box-shadow: 0 0 0 2px #D94F4F, 0 1px 4px rgba(0, 0, 0, 0.3);
}
:deep(.res-poi.selected.conflict) {
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.9), 0 0 0 6px rgba(217, 79, 79, 0.5), 0 2px 8px rgba(0, 0, 0, 0.35);
}
:deep(.res-poi.draft) {
  width: 30px;
  height: 30px;
  border: 2px dashed #FFFFFF;
  background: var(--color-gold);
  box-shadow: 0 0 0 3px rgba(var(--rgb-gold), 0.35), 0 2px 8px rgba(0, 0, 0, 0.35);
  animation: resPulse 1.6s ease-out infinite;
}
@keyframes resPulse {
  0%, 100% { transform: translate(-50%, -50%) scale(1); }
  50% { transform: translate(-50%, -50%) scale(1.08); }
}

:deep(.res-city-label) {
  background: transparent;
  border: none;
}
:deep(.res-city-label span) {
  position: absolute;
  transform: translate(-50%, -50%);
  font-size: 11px;
  color: var(--map-label-name);
  text-shadow: 0 0 3px rgba(255, 255, 255, 0.95), 0 1px 2px rgba(255, 255, 255, 0.9);
  white-space: nowrap;
  pointer-events: none;
}

:deep(.leaflet-tooltip.res-tooltip) {
  padding: 6px 9px;
  border: 1px solid var(--border-light);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.96);
  box-shadow: var(--shadow-card);
  color: var(--text-primary);
  font-size: 12px;
}
:deep(.res-tooltip.leaflet-tooltip-top::before) {
  border-top-color: #FFFFFF;
}

@media (max-width: 1600px) {
  .map-headline {
    top: 14px;
    left: 242px;
    right: 12px;
    transform: none;
    max-width: none;
    font-size: 13px;
    line-height: 1.45;
    text-align: right;
    text-wrap: balance;
    white-space: normal;
  }
}
@media (max-width: 1200px) {
  .side-panel { width: 330px; }
  .head-sub { display: none; }
}
@media (max-width: 900px) {
  .resource-admin {
    height: auto;
    min-height: calc(100vh - var(--topbar-height) - 32px);
  }
  .layout { flex-direction: column; }
  .map-card {
    flex: none;
    height: 420px;
  }
  .side-panel { width: 100%; }
  .side-card { max-height: 560px; }
}
</style>
