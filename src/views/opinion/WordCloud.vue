<template>
  <div class="word-cloud-page">
    <div class="common-card">
      <div class="card-title">{{ t('评论高频词云 · {scope}', { scope: scopeLabel }) }}</div>
      <div class="card-note">
        {{ t('来自当前范围「{scope}」{n} 个话题下的 {comments} 条公开平台评论样本（{from} ~ {to}）；词语按本地旅游词表匹配，按评论条数统计。', { scope: scopeLabel, n: summary.topics, comments: summary.comments, from: dateRange.from || '—', to: dateRange.to || '—' }) }}
      </div>
      <div class="cloud-wrap">
        <span
          v-for="(w, i) in sortedWords"
          :key="w.word"
          class="cloud-word"
          :style="wordStyle(w.count, i)"
        >{{ w.word }}</span>
        <span v-if="!sortedWords.length" class="empty-tip">{{ t('当前筛选条件下暂无评论关键词') }}</span>
      </div>
    </div>

    <div class="common-card">
      <div class="card-title">{{ t('评论词频统计 · {scope}', { scope: scopeLabel }) }}</div>
      <div class="card-note">{{ t('出现次数 = 提及该词的评论条数（同一条评论内重复出现只计一次）') }}</div>
      <table class="common-table">
        <thead>
          <tr>
            <th>{{ t('词语') }}</th>
            <th>{{ t('提及评论数') }}</th>
            <th style="width: 40%">{{ t('占评论样本比例') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="w in sortedWords" :key="w.word">
            <td>{{ w.word }}</td>
            <td class="num">{{ w.count.toLocaleString() }}</td>
            <td>
              <div class="freq-bar">
                <div class="freq-fill" :style="{ width: (w.count / maxCount) * 100 + '%' }"></div>
                <span class="freq-num">{{ ((w.count / totalComments) * 100).toFixed(1) }}%</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { scopeLabel } from '../../config/scopeData'
import { dateRangeOf, useSocialOpinion } from '../../config/scopeSocial'
import { themeColors } from '../../config/theme'
import { t } from '../../config/i18n'

const { summary, keywords, comments } = useSocialOpinion(50)
const dateRange = computed(() => dateRangeOf(comments.value))

const sortedWords = computed(() => [...keywords.value].sort((a, b) => b.count - a.count))
const maxCount = computed(() => sortedWords.value[0]?.count || 1)
const totalComments = computed(() => summary.value.comments || 1)

function wordStyle(count: number, index: number) {
  const size = 12 + (count / maxCount.value) * 22
  const palette = themeColors()
  const color = palette[index % palette.length]
  return {
    fontSize: size + 'px',
    color,
  }
}
</script>

<style scoped>
.word-cloud-page {
  display: flex;
  flex-direction: column;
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
  font-size: 13px;
  color: var(--text-muted);
}
.num {
  font-family: 'DIN', 'Arial', sans-serif;
}
.freq-bar {
  position: relative;
  height: 18px;
  background: var(--bg-secondary);
  border-radius: 9px;
  overflow: hidden;
}
.freq-fill {
  height: 100%;
  background: var(--gradient-gold);
  border-radius: 9px;
}
.freq-num {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 12px;
  color: var(--text-primary);
}
</style>
