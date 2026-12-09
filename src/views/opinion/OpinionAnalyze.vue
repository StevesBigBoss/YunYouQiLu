<template>
  <div class="opinion-analyze">
    <div class="common-card warning-card">
      <div class="warning-main">
        <span class="warning-label">{{ t('当前范围「{scope}」评论舆情预警等级：', { scope: scopeLabel }) }}</span>
        <span class="tag warning-tag" :class="warningTag">{{ t(warning.label) }}</span>
      </div>
      <div class="warning-reason">{{ warning.reason }}</div>
    </div>

    <div class="chart-grid">
      <ChartCard :title="t('评论情感分析 · {scope}', { scope: scopeLabel })" :option="sentimentPieOption" height="300px" />
      <ChartCard :title="t('平台与评论情感流向 · {scope}', { scope: scopeLabel })" :option="sankeyOption" height="300px" />
    </div>

    <div class="common-card">
      <div class="card-title">{{ t('各平台评论分布 · {scope}', { scope: scopeLabel }) }}</div>
      <div class="card-note">
        {{ t('统计全部 {n} 个话题下的 {comments} 条评论样本；平台分布与情感构成随上方平台、情感筛选联动。', { n: summary.topics, comments: summary.comments }) }}
      </div>
      <table class="common-table">
        <thead>
          <tr>
            <th>{{ t('平台') }}</th>
            <th>{{ t('评论条数') }}</th>
            <th>{{ t('正 / 中 / 负') }}</th>
            <th style="width: 32%">{{ t('占比') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in byPlatform" :key="row.platform">
            <td>
              <span class="tag" :class="platformTag(row.platform)">{{ t(row.platform) }}</span>
            </td>
            <td class="num">{{ row.count }}</td>
            <td class="num">{{ row.positive }} / {{ row.neutral }} / {{ row.negative }}</td>
            <td>
              <div class="share-bar">
                <div class="share-fill" :style="{ width: (row.count / maxPlatformCount) * 100 + '%' }"></div>
                <span class="share-num">{{ row.percent }}%</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="common-card">
      <div class="card-title">{{ t('高赞评论样本 · {scope}', { scope: scopeLabel }) }}</div>
      <div class="card-note">{{ t('按点赞数排序，展示全部话题下的代表性公开评论。') }}</div>
      <div class="hot-comments">
        <div v-for="c in hotComments" :key="c.id" class="hot-comment">
          <div class="hot-meta">
            <span class="tag" :class="platformTag(c.platform)">{{ t(c.platform) }}</span>
            <span class="hot-city">{{ t('{city}市', { city: c.city }) }}</span>
            <span class="tag" :class="sentTag(c.sentiment)">{{ sentLabel(c.sentiment) }}</span>
            <span class="hot-likes">♥ {{ c.likes.toLocaleString() }}</span>
          </div>
          <div class="hot-text">{{ c.content }}</div>
          <div class="hot-keywords">
            <span v-for="k in c.keywords" :key="k" class="keyword-tag">{{ k }}</span>
          </div>
        </div>
        <div v-if="!hotComments.length" class="empty-tip">{{ t('当前筛选条件下暂无评论') }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import ChartCard from '../../components/common/ChartCard.vue'
import { scopeLabel } from '../../config/scopeData'
import { useSocialOpinion } from '../../config/scopeSocial'
import { themeLegend, themeTitle } from '../../config/theme'
import { t } from '../../config/i18n'
import type { SocialComment, SocialPlatform } from '../../mock/socialOpinion'

const { summary, byPlatform, warning, hotComments } = useSocialOpinion()

const maxPlatformCount = computed(() => Math.max(...byPlatform.value.map((r) => r.count), 1))

const warningTag = computed(() => {
  const map: Record<string, string> = {
    blue: 'tag-blue', yellow: 'tag-gold', orange: 'tag-orange', red: 'tag-red',
  }
  return map[warning.value.level] ?? 'tag-blue'
})

const sentimentPieOption = computed<Record<string, unknown>>(() => ({
  tooltip: { trigger: 'item', formatter: '{b}: {c}%' },
  legend: { bottom: 0, textStyle: { color: themeLegend() } },
  series: [
    {
      type: 'pie',
      radius: ['38%', '60%'],
      center: ['50%', '44%'],
      label: { color: themeTitle(), fontSize: 11, formatter: '{c}%' },
      data: [
        { name: t('正面（{n} 条）', { n: summary.value.positive }), value: summary.value.positiveShare, itemStyle: { color: '#00A052' } },
        { name: t('中性（{n} 条）', { n: summary.value.neutral }), value: summary.value.neutralShare, itemStyle: { color: '#3A7BD5' } },
        { name: t('负面（{n} 条）', { n: summary.value.negative }), value: summary.value.negativeShare, itemStyle: { color: '#D94F4F' } },
      ],
    },
  ],
}))

const sankeyOption = computed<Record<string, unknown>>(() => {
  const rows = byPlatform.value
  const colorOf: Record<string, string> = { 正面: '#00A052', 中性: '#3A7BD5', 负面: '#D94F4F' }
  const nodes: { name: string; key: string }[] = [
    ...rows.map((r) => ({ name: t(r.platform), key: r.platform })),
    { name: t('正面'), key: '正面' },
    { name: t('中性'), key: '中性' },
    { name: t('负面'), key: '负面' },
  ]
  const links: { source: string; target: string; value: number }[] = []
  rows.forEach((r) => {
    if (r.positive) links.push({ source: t(r.platform), target: t('正面'), value: r.positive })
    if (r.neutral) links.push({ source: t(r.platform), target: t('中性'), value: r.neutral })
    if (r.negative) links.push({ source: t(r.platform), target: t('负面'), value: r.negative })
  })
  return {
    tooltip: { trigger: 'item', triggerOn: 'mousemove' },
    series: [
      {
        type: 'sankey',
        layout: 'none',
        emphasis: { focus: 'adjacency' },
        nodeWidth: 76,
        nodeGap: 12,
        data: nodes.map((n) => ({
          name: n.name,
          itemStyle: colorOf[n.key] ? { color: colorOf[n.key] } : undefined,
        })),
        links,
        label: { position: 'inside', align: 'center', verticalAlign: 'middle', color: '#fff', fontSize: 10 },
        lineStyle: { color: 'gradient', curveness: 0.5, opacity: 0.5 },
      },
    ],
  }
})

function platformTag(platform: SocialPlatform): string {
  const map: Record<SocialPlatform, string> = {
    抖音: 'tag-red',
    微博: 'tag-orange',
    小红书: 'tag-green',
    快手: 'tag-gold',
    哔哩哔哩: 'tag-blue',
  }
  return map[platform]
}

function sentLabel(s: SocialComment['sentiment']): string {
  return s === 'positive' ? t('正面') : s === 'negative' ? t('负面') : t('中性')
}
function sentTag(s: SocialComment['sentiment']): string {
  return s === 'positive' ? 'tag-green' : s === 'negative' ? 'tag-red' : 'tag-blue'
}
</script>

<style scoped>
.opinion-analyze {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.warning-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.warning-main {
  display: flex;
  align-items: center;
  gap: 12px;
}
.warning-label {
  font-size: 14px;
  color: var(--text-secondary);
}
.warning-tag {
  font-size: 18px;
  padding: 6px 20px;
}
.warning-reason {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}
.chart-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.card-note {
  margin: -4px 0 8px;
  font-size: 11px;
  line-height: 1.6;
  color: var(--text-muted);
}
.num {
  font-family: 'DIN', 'Arial', sans-serif;
}
.share-bar {
  position: relative;
  height: 18px;
  background: var(--bg-secondary);
  border-radius: 9px;
  overflow: hidden;
}
.share-fill {
  height: 100%;
  background: var(--gradient-gold);
  border-radius: 9px;
}
.share-num {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--text-primary);
}
.hot-comments {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.hot-comment {
  padding: 10px 12px;
  border-radius: 4px;
  background: var(--bg-secondary);
}
.hot-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
}
.hot-city {
  font-size: 11px;
  color: var(--text-secondary);
}
.hot-likes {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-muted);
  font-family: 'DIN', 'Arial', sans-serif;
}
.hot-text {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-primary);
}
.hot-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}
.keyword-tag {
  font-size: 10px;
  color: var(--text-gold);
  background: rgba(var(--rgb-gold), 0.1);
  border-radius: 3px;
  padding: 1px 5px;
}
.empty-tip {
  grid-column: 1 / -1;
  padding: 20px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}
</style>
