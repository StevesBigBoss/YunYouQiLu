<template>
  <div class="topic-list">
    <div class="common-card">
      <div class="card-title">
        <span>{{ t('热门话题榜（{n} 个）· {scope}', { n: sortedTopics.length, scope: scopeLabel }) }}</span>
        <div class="sort-btns">
          <button
            class="btn"
            :class="{ 'btn-primary': sortKey === 'heat' }"
            @click="sortKey = 'heat'"
          >{{ t('按搜索热度') }}</button>
          <button
            class="btn"
            :class="{ 'btn-primary': sortKey === 'posts' }"
            @click="sortKey = 'posts'"
          >{{ t('按讨论量') }}</button>
        </div>
      </div>

      <div class="topic-row topic-head">
        <span class="col-rank">{{ t('排名') }}</span>
        <span class="col-name">{{ t('话题') }}</span>
        <span class="col-platform">{{ t('平台') }}</span>
        <span class="col-num">{{ t('搜索热度') }}</span>
        <span class="col-num">{{ t('讨论量') }}</span>
        <span class="col-engage">{{ t('互动率') }}</span>
        <span class="col-sent">{{ t('情感构成') }}</span>
        <span class="col-cities">{{ t('相关城市') }}</span>
      </div>

      <div
        v-for="(topic, idx) in sortedTopics"
        :key="topic.id"
        class="topic-item"
        @click="toggle(topic.id)"
      >
        <div class="topic-row">
          <span class="col-rank">
            <span class="rank-badge" :class="rankClass(idx)">{{ idx + 1 }}</span>
          </span>
          <span class="col-name topic-name" :title="topic.title">{{ topic.title }}</span>
          <span class="col-platform">
            <span class="tag" :class="platformTag(topic.platform)">{{ t(topic.platform) }}</span>
          </span>
          <span class="col-num num-gold">{{ formatHeat(topic.heat) }}</span>
          <span class="col-num">{{ formatCount(topic.posts) }}</span>
          <span class="col-engage">{{ topic.engagement.toFixed(1) }}%</span>
          <span class="col-sent">
            <span
              class="sent-bar"
              :title="t('正面 {p}% / 中性 {n}% / 负面 {g}%', { p: sentOf(topic.id).positive, n: sentOf(topic.id).neutral, g: sentOf(topic.id).negative })"
            >
              <span class="sent-pos" :style="{ width: sentOf(topic.id).positive + '%' }"></span>
              <span class="sent-neu" :style="{ width: sentOf(topic.id).neutral + '%' }"></span>
              <span class="sent-neg" :style="{ width: sentOf(topic.id).negative + '%' }"></span>
            </span>
            <span class="sent-text">{{ sentOf(topic.id).positive }}% / {{ sentOf(topic.id).neutral }}% / {{ sentOf(topic.id).negative }}%</span>
          </span>
          <span class="col-cities">
            <span v-for="city in topic.cities.slice(0, 2)" :key="city" class="city-tag">{{ t('{city}市', { city }) }}</span>
          </span>
        </div>
        <div v-if="expanded === topic.id" class="topic-detail">
          <div class="detail-block">
            <span class="detail-label">{{ t('话题关键词') }}</span>
            <span class="detail-tags">
              <span v-for="k in topic.keywords" :key="k" class="tag tag-gold">{{ k }}</span>
            </span>
          </div>
          <div class="detail-block">
            <span class="detail-label">{{ t('相关城市') }}</span>
            <span class="detail-tags">
              <span v-for="c in topic.cities" :key="c" class="tag tag-green">{{ t('{city}市', { city: c }) }}</span>
            </span>
          </div>
          <div class="detail-block detail-comments">
            <span class="detail-label">{{ t('评论样本（{n} 条）', { n: topicComments(topic.id).length }) }}</span>
            <div class="comment-list">
              <div v-for="c in topicComments(topic.id)" :key="c.id" class="comment-item">
                <div class="comment-main">
                  <span class="comment-city">{{ t('{city}市', { city: c.city }) }}</span>
                  <span class="tag comment-sent" :class="sentTag(c.sentiment)">{{ sentLabel(c.sentiment) }}</span>
                  <span class="comment-likes">♥ {{ formatCount(c.likes) }}</span>
                </div>
                <div class="comment-text">{{ c.content }}</div>
              </div>
              <div v-if="!topicComments(topic.id).length" class="detail-none">{{ t('暂无符合筛选条件的评论') }}</div>
            </div>
          </div>
          <div class="detail-block detail-evidence">
            <span class="detail-label">{{ t('实景/案例核验') }}</span>
            <div v-if="topicEvidence(topic).length" class="evidence-list">
              <div v-for="ev in topicEvidence(topic)" :key="ev.city + ev.title" class="evidence-card">
                <img class="evidence-img" :src="ev.imageUrl" :alt="ev.title" loading="lazy" />
                <div class="evidence-body">
                  <div class="evidence-title">{{ t('{city}市 · {title}', { city: ev.city, title: ev.title }) }}</div>
                  <div class="evidence-caption">{{ ev.caption }}</div>
                  <div class="evidence-meta">{{ ev.credit }} · {{ t('许可：{license}', { license: ev.license }) }}</div>
                  <a class="evidence-link" :href="ev.sourceUrl" target="_blank" rel="noopener noreferrer">{{ t('查看公开来源') }}</a>
                </div>
              </div>
            </div>
            <div v-else class="detail-none">{{ t('暂无已核验实景证据') }}</div>
          </div>
        </div>
      </div>

      <div v-if="!sortedTopics.length" class="empty-tip">{{ t('当前筛选条件下暂无话题') }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { scopeLabel } from '../../config/scopeData'
import { t, locale } from '../../config/i18n'
import {
  commentsOfTopic,
  topicSentiment,
  useSocialOpinion,
} from '../../config/scopeSocial'
import type { SocialComment, SocialPlatform, SocialTopic } from '../../mock/socialOpinion'
import { evidenceForCities, type SocialEvidence } from '../../config/socialEvidence'

const { comments, topics } = useSocialOpinion()

type SortKey = 'heat' | 'posts'
const sortKey = ref<SortKey>('heat')
const expanded = ref<string | null>(null)

const sortedTopics = computed(() => {
  const list = [...topics.value]
  if (sortKey.value === 'posts') return list.sort((a, b) => b.posts - a.posts)
  return list.sort((a, b) => b.heat - a.heat)
})

function toggle(id: string) {
  expanded.value = expanded.value === id ? null : id
}

function rankClass(idx: number): string {
  return idx < 3 ? 'rank-top' : ''
}

function formatHeat(v: number): string {
  return new Intl.NumberFormat(locale.value, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(v * 10000)
}

function formatCount(v: number): string {
  return v.toLocaleString()
}

function topicComments(topicId: string): SocialComment[] {
  return commentsOfTopic(comments.value, topicId).sort((a, b) => b.likes - a.likes)
}

function sentOf(topicId: string) {
  return topicSentiment(commentsOfTopic(comments.value, topicId))
}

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

function topicEvidence(topic: SocialTopic): SocialEvidence[] {
  return evidenceForCities(topic.cities)
}
</script>

<style scoped>
.topic-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.filter-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.info-label {
  font-size: 13px;
  color: var(--text-secondary);
}
.info-note {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}
.sort-btns {
  display: flex;
  gap: 8px;
}
.topic-row {
  display: grid;
  grid-template-columns: 52px minmax(180px, 1fr) 92px 100px 92px 104px 132px 96px;
  align-items: center;
  gap: 8px;
  padding: 12px 14px;
}
.topic-head {
  border-bottom: 1px solid var(--border-color);
  color: var(--text-secondary);
  font-size: 13px;
}
.topic-item {
  border-bottom: 1px solid var(--border-color);
  cursor: pointer;
  transition: background 0.2s;
}
.topic-item:hover {
  background: var(--bg-card-hover);
}
.col-rank {
  text-align: center;
}
.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  font-size: 13px;
  color: var(--text-secondary);
  background: var(--bg-secondary);
}
.rank-badge.rank-top {
  background: var(--gradient-gold);
  color: #1B3A5C;
  font-weight: 700;
}
.topic-name {
  font-size: 14px;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.col-platform {
  text-align: center;
}
.col-num {
  text-align: right;
  font-family: 'DIN', 'Arial', sans-serif;
  font-size: 13px;
}
.num-gold {
  color: var(--text-gold);
  font-weight: 600;
}
.col-engage {
  text-align: right;
  font-size: 12px;
  font-family: 'DIN', 'Arial', sans-serif;
  color: var(--text-gold);
}
.col-sent {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.sent-bar {
  display: flex;
  height: 7px;
  border-radius: 4px;
  overflow: hidden;
  background: var(--bg-secondary);
}
.sent-pos {
  background: #00A052;
}
.sent-neu {
  background: #3A7BD5;
}
.sent-neg {
  background: #D94F4F;
}
.sent-text {
  font-size: 10px;
  color: var(--text-muted);
  font-family: 'DIN', 'Arial', sans-serif;
}
.col-cities {
  display: flex;
  gap: 4px;
  flex-wrap: nowrap;
  overflow: hidden;
}
.city-tag {
  font-size: 11px;
  color: var(--text-secondary);
  background: var(--bg-secondary);
  border-radius: 3px;
  padding: 1px 5px;
  white-space: nowrap;
}
.topic-detail {
  padding: 10px 14px 14px 66px;
  background: rgba(0, 0, 0, 0.15);
}
.detail-block {
  display: flex;
  gap: 10px;
  margin-bottom: 8px;
}
.detail-label {
  flex: 0 0 106px;
  font-size: 12px;
  color: var(--text-muted);
  line-height: 20px;
}
.detail-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.detail-none {
  font-size: 12px;
  color: var(--text-muted);
  line-height: 20px;
}
.detail-comments {
  align-items: flex-start;
}
.comment-list {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.comment-item {
  padding: 7px 10px;
  border-radius: 4px;
  background: var(--bg-secondary);
}
.comment-main {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 3px;
}
.comment-city {
  font-size: 11px;
  color: var(--text-secondary);
}
.comment-sent {
  font-size: 10px;
  padding: 0 5px;
}
.comment-likes {
  margin-left: auto;
  font-size: 11px;
  color: var(--text-muted);
  font-family: 'DIN', 'Arial', sans-serif;
}
.comment-text {
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-primary);
}
.empty-tip {
  padding: 30px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted);
}
.evidence-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 10px;
  margin-top: 6px;
}
.evidence-card {
  display: flex;
  gap: 10px;
  padding: 8px;
  border: 1px solid var(--border-light);
  border-radius: 5px;
  background: var(--bg-secondary);
}
.evidence-img {
  width: 110px;
  height: 78px;
  object-fit: cover;
  border-radius: 4px;
  flex-shrink: 0;
}
.evidence-body {
  min-width: 0;
  font-size: 11px;
  line-height: 1.55;
  color: var(--text-secondary);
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
</style>
