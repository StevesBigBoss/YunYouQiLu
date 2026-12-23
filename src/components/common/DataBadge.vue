<template>
  <div v-if="items.length" class="data-badge">
    <button
      type="button"
      class="data-badge-btn"
      :title="summaryTitle"
      @click.stop="open = !open"
    >
      <span
        v-for="level in levels"
        :key="level"
        class="data-pill"
        :class="`level-${level}`"
      >{{ t(LEVEL_LABELS[level]) }}</span>
      <AppIcon name="chevron" :size="10" class="data-badge-arrow" :class="{ open }" />
    </button>

    <div v-if="open" class="data-panel" @click.stop>
      <div class="data-panel-title">{{ t('本页数据说明') }}</div>
      <div v-for="item in items" :key="item.id" class="data-panel-item">
        <div class="data-panel-head">
          <span class="data-pill" :class="`level-${item.level}`">{{ t(LEVEL_LABELS[item.level]) }}</span>
          <b>{{ t(item.name) }}</b>
        </div>
        <div class="data-panel-row">{{ t('来源：{source}', { source: item.source || '—' }) }}</div>
        <div v-if="item.fetchedAt" class="data-panel-row">{{ t('采集/更新时间：{time}', { time: item.fetchedAt }) }}</div>
        <div v-if="item.license" class="data-panel-row">{{ t('许可：{license}', { license: item.license }) }}</div>
        <div v-if="item.method" class="data-panel-row">{{ t('方法：{method}', { method: item.method }) }}</div>
        <div v-if="item.notes" class="data-panel-row">{{ t('说明：{note}', { note: item.notes }) }}</div>
        <a
          v-if="item.sourceUrl"
          class="data-panel-link"
          :href="item.sourceUrl"
          target="_blank"
          rel="noopener noreferrer"
        >{{ item.sourceUrl }}</a>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { t } from '../../config/i18n'
import { LEVEL_LABELS, type DataLevel, type ProvenanceDataset } from '../../config/dataProvenance'

const props = withDefaults(defineProps<{
  items?: ProvenanceDataset[]
  inline?: boolean
}>(), {
  items: () => [],
  inline: false,
})

const open = ref(false)

const levels = computed<DataLevel[]>(() => {
  const order: DataLevel[] = ['official', 'public-api', 'derived', 'demo']
  const present = new Set(props.items.map((item) => item.level))
  return order.filter((level) => present.has(level))
})

const summaryTitle = computed(() =>
  props.items.map((item) => `${t(LEVEL_LABELS[item.level])} · ${t(item.name)}：${item.source}`).join('\n'))

function onDocClick() {
  if (open.value) open.value = false
}

onMounted(() => document.addEventListener('click', onDocClick))
onBeforeUnmount(() => document.removeEventListener('click', onDocClick))
</script>

<style scoped>
.data-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.data-badge-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 1px solid var(--border-light);
  border-radius: 999px;
  background: var(--bg-secondary);
  cursor: pointer;
}
.data-pill {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  line-height: 1.5;
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid transparent;
}
.level-official { color: #1B6E3C; background: #E3F6E9; border-color: #9EDDB3; }
.level-public-api { color: #1B4F8A; background: #E8F1FB; border-color: #A9C8EF; }
.level-derived { color: #7A5600; background: #FBF3DC; border-color: #E5CE8A; }
.level-demo { color: #9A3B16; background: #FCEDE5; border-color: #EFB59C; }
.data-badge-arrow {
  color: var(--text-muted);
  transition: transform 0.2s;
}
.data-badge-arrow.open { transform: rotate(180deg); }
.data-panel {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  z-index: 2000;
  width: 380px;
  max-width: 80vw;
  max-height: 60vh;
  overflow-y: auto;
  padding: 10px 12px;
  background: var(--bg-card, #fff);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  box-shadow: var(--shadow-card, 0 6px 18px rgba(0, 0, 0, 0.12));
  color: var(--text-primary);
}
.data-panel-title {
  font-size: 13px;
  font-weight: 700;
  margin-bottom: 8px;
}
.data-panel-item {
  padding: 8px 0;
  border-top: 1px solid var(--border-light);
  font-size: 12px;
  line-height: 1.6;
}
.data-panel-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 4px;
}
.data-panel-row { color: var(--text-secondary); }
.data-panel-link {
  display: block;
  margin-top: 2px;
  color: var(--color-gold, #8a6a1f);
  word-break: break-all;
  text-decoration: none;
}
.data-panel-link:hover { text-decoration: underline; }
</style>
