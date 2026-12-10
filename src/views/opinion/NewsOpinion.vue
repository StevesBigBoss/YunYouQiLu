<template>
  <div class="news-opinion">
    <div class="common-card source-card">
      <div class="card-title">{{ t('新闻标题舆情 · 数据口径') }}</div>
      <p class="source-main">{{ t('数据口径：基于新闻标题；情感分母 = 标题数，不含点赞、评论、播放量') }}</p>
      <p class="source-note">
        {{ t('统计区间：{from} 至 {to}，共 {n} 条新闻标题，覆盖 {c} 个频道', {
          from: dateFrom,
          to: dateTo,
          n: newsTotal,
          c: newsByChannel.length,
        }) }}
      </p>
    </div>

    <div class="stat-row">
      <StatCard :title="t('新闻标题总数')" :value="newsTotal" :unit="t('条标题')" icon="news" />
      <StatCard
        :title="t('正面标题（{p}%）', { p: positivePct })"
        :value="newsSentimentCount.positive"
        :unit="t('条标题')"
        icon="happy"
      />
      <StatCard :title="t('中性标题')" :value="newsSentimentCount.neutral" :unit="t('条标题')" />
      <StatCard
        :title="t('负面标题（{p}%）', { p: negativePct })"
        :value="newsSentimentCount.negative"
        :unit="t('条标题')"
        icon="sad"
      />
    </div>

    <div class="chart-grid">
      <ChartCard :title="t('新闻标题情感分布')" :option="sentimentPieOption" height="300px" />
      <ChartCard
        :title="t('各市新闻标题数量 TOP {n}', { n: cityRows.length })"
        :option="cityBarOption"
        height="300px"
      />
    </div>

    <ChartCard
      :title="t('新闻标题关键词 TOP 20')"
      :option="keywordBarOption"
      height="420px"
    />

    <div class="common-card">
      <div class="card-title">{{ t('新闻标题高频词云（TOP 40）') }}</div>
      <div class="card-note">{{ t('字号与颜色按词频缩放，仅统计新闻标题中出现的关键词') }}</div>
      <div class="cloud-wrap">
        <span
          v-for="(w, i) in cloudWords"
          :key="w.word"
          class="cloud-word"
          :style="wordStyle(w.count, i)"
        >{{ w.word }}</span>
        <span v-if="!cloudWords.length" class="empty-tip">{{ t('暂无关键词数据') }}</span>
      </div>
    </div>

    <div class="common-card">
      <div class="card-title">{{ t('负面标题列表（最多 12 条）') }}</div>
      <div class="negative-list">
        <div v-for="(item, idx) in negativeRows" :key="item.url || idx" class="negative-item">
          <span class="negative-rank">{{ idx + 1 }}</span>
          <div class="negative-main">
            <a
              class="negative-title"
              :href="item.url"
              :title="item.title"
              target="_blank"
              rel="noopener noreferrer"
            >{{ item.title }}</a>
            <div class="negative-meta">
              <span>{{ item.date || '—' }}</span>
              <span class="tag tag-blue">{{ item.channel }}</span>
              <span v-for="city in item.cities" :key="city" class="tag tag-green">{{ t('{city}市', { city }) }}</span>
            </div>
          </div>
        </div>
        <div v-if="!negativeRows.length" class="empty-tip">{{ t('暂无负面标题') }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import StatCard from '../../components/common/StatCard.vue'
import ChartCard from '../../components/common/ChartCard.vue'
import {
  newsByChannel,
  newsByCity,
  newsDateRange,
  newsKeywords,
  newsNegativeItems,
  newsSentimentCount,
  newsTotal,
} from '../../api/crawled'
import { themeAccent, themeColors, themeLegend, themeTitle } from '../../config/theme'
import { t } from '../../config/i18n'

const dateFrom = newsDateRange.from || '—'
const dateTo = newsDateRange.to || '—'

const positivePct = Math.round((newsSentimentCount.positive / (newsTotal || 1)) * 100)
const negativePct = Math.round((newsSentimentCount.negative / (newsTotal || 1)) * 100)

const keywordRows = computed(() => newsKeywords.slice(0, 20).reverse())
const cityRows = computed(() => newsByCity.filter((c) => c.count > 0).slice(0, 10))
const cloudWords = computed(() => newsKeywords.slice(0, 40))
const cloudMax = computed(() => cloudWords.value[0]?.count ?? 1)
const negativeRows = computed(() => newsNegativeItems.slice(0, 12))

function wordStyle(count: number, index: number) {
  const ratio = count / cloudMax.value
  const palette = themeColors()
  return {
    fontSize: `${(12 + ratio * 26).toFixed(1)}px`,
    color: palette[index % palette.length],
    opacity: 0.75 + ratio * 0.25,
  }
}

const sentimentPieOption = computed<Record<string, unknown>>(() => ({
  tooltip: {
    trigger: 'item',
    formatter: (p: { name: string; value: number; percent: number }) =>
      `${p.name}：${p.value} ${t('条标题')}（${p.percent}%）`,
  },
  legend: { bottom: 0, textStyle: { color: themeLegend() } },
  series: [
    {
      type: 'pie',
      radius: ['42%', '66%'],
      center: ['50%', '45%'],
      avoidLabelOverlap: true,
      label: { color: themeTitle(), fontSize: 11, formatter: '{b}\n{d}%' },
      data: [
        { name: t('正面'), value: newsSentimentCount.positive, itemStyle: { color: '#00A052' } },
        { name: t('中性'), value: newsSentimentCount.neutral, itemStyle: { color: '#3A7BD5' } },
        { name: t('负面'), value: newsSentimentCount.negative, itemStyle: { color: '#D94F4F' } },
      ],
    },
  ],
}))

const keywordBarOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 100, right: 44, top: 16, bottom: 24 },
  xAxis: { type: 'value', name: t('标题数'), minInterval: 1 },
  yAxis: {
    type: 'category',
    data: keywordRows.value.map((w) => w.word),
    axisLabel: { fontSize: 11 },
  },
  series: [
    {
      type: 'bar',
      barWidth: '58%',
      data: keywordRows.value.map((w) => w.count),
      itemStyle: { color: themeAccent() },
      label: { show: true, position: 'right', fontSize: 10, color: themeTitle() },
    },
  ],
}))

const cityBarOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 48, right: 20, top: 32, bottom: 54 },
  xAxis: {
    type: 'category',
    data: cityRows.value.map((c) => t('{city}市', { city: c.city })),
    axisLabel: { fontSize: 10, interval: 0, rotate: 20 },
  },
  yAxis: { type: 'value', name: t('标题数'), minInterval: 1 },
  series: [
    {
      type: 'bar',
      barWidth: '45%',
      data: cityRows.value.map((c) => c.count),
      itemStyle: { color: themeAccent() },
      label: { show: true, position: 'top', fontSize: 10, color: themeTitle() },
    },
  ],
}))
</script>

<style scoped>
.news-opinion {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.source-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.source-main {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.7;
  color: var(--text-primary);
}
.source-note {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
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
.card-note {
  margin: -2px 0 8px;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-muted);
}
.cloud-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 14px 18px;
  padding: 24px 10px;
  min-height: 220px;
}
.cloud-word {
  font-weight: 600;
  line-height: 1.2;
  cursor: default;
  transition: transform 0.2s;
}
.cloud-word:hover {
  transform: scale(1.15);
}
.empty-tip {
  width: 100%;
  padding: 24px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}
.negative-list {
  display: flex;
  flex-direction: column;
}
.negative-item {
  display: flex;
  gap: 12px;
  padding: 10px 4px;
  border-bottom: 1px solid var(--border-color);
}
.negative-item:last-child {
  border-bottom: none;
}
.negative-rank {
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--bg-secondary);
  color: var(--text-secondary);
  font-size: 12px;
}
.negative-main {
  flex: 1;
  min-width: 0;
}
.negative-title {
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-primary);
}
.negative-title:hover {
  color: var(--text-gold);
}
.negative-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 11px;
  color: var(--text-muted);
  font-family: 'DIN', 'Arial', sans-serif;
}
</style>