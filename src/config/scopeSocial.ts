import { computed, inject } from 'vue'
import {
  SOCIAL_COMMENTS,
  SOCIAL_TOPICS,
  type SocialComment,
  type SocialPlatform,
  type SocialTopic,
} from '../mock/socialOpinion'
import { scopeCities, scopeState } from './cityScope'
import { CITY_CENTERS, type ShandongCity } from './shandongRegions'
import { scopeLabel } from './scopeData'
import { t } from './i18n'
import type { FilterState } from '../types'

export interface SocialPlatformStat {
  platform: SocialPlatform
  count: number
  positive: number
  neutral: number
  negative: number
  percent: number
}

export interface SocialCityStat {
  city: string
  count: number
  likes: number
  topics: number
  lng: number
  lat: number
  comments: string[]
}

export interface SocialSummary {
  comments: number
  topics: number
  likes: number
  positive: number
  neutral: number
  negative: number
  positiveShare: number
  neutralShare: number
  negativeShare: number
}

export interface SocialKeywordStat {
  word: string
  count: number
}

export interface SocialWarning {
  level: 'blue' | 'yellow' | 'orange' | 'red'
  label: string
  reason: string
}

export interface SocialDayStat {
  date: string
  count: number
  topics: number
}

const ALL_CITY_SET = new Set<string>(scopeCities('all') as readonly string[])

function citySet(): Set<string> {
  return scopeState.current === 'all'
    ? ALL_CITY_SET
    : new Set<string>(scopeCities(scopeState.current) as readonly string[])
}

export const scopeSocialComments = computed<SocialComment[]>(() => {
  const cities = citySet()
  return SOCIAL_COMMENTS.filter((c) => cities.has(c.city))
})

export const scopeSocialTopics = computed<SocialTopic[]>(() => {
  const cities = citySet()
  const topicIds = new Set(
    scopeSocialComments.value.map((c) => c.topicId),
  )
  return SOCIAL_TOPICS.filter(
    (topic) => topic.cities.some((city) => cities.has(city)) || topicIds.has(topic.id),
  )
})

export const socialScopeCommentCount = computed(() => scopeSocialComments.value.length)

export function dateRangeOf(comments: SocialComment[]): { from: string; to: string } {
  const dates = comments.map((comment) => comment.date).sort()
  return { from: dates[0] ?? '', to: dates[dates.length - 1] ?? '' }
}

export const socialScopeDateRange = computed(() => dateRangeOf(scopeSocialComments.value))

function cutoffDate(timeRange: string, endDate: string): string {
  const end = new Date(`${endDate}T00:00:00Z`).getTime()
  const days = timeRange === '30d' ? 30 : timeRange === '90d' ? 90 : timeRange === 'year' ? 365 : 7
  return new Date(end - (days - 1) * 86400000).toISOString().slice(0, 10)
}

export function filterSocialComments(
  comments: SocialComment[],
  filter: Pick<FilterState, 'platform' | 'sentiment' | 'timeRange'>,
): SocialComment[] {
  const end = comments.map((c) => c.date).sort().pop() ?? ''
  const from = end ? cutoffDate(filter.timeRange, end) : ''
  return comments.filter((c) => {
    if (filter.platform !== 'all' && c.platform !== filter.platform) return false
    if (filter.sentiment !== 'all' && c.sentiment !== filter.sentiment) return false
    if (from && c.date < from) return false
    return true
  })
}

export function filterSocialTopics(
  topics: SocialTopic[],
  comments: SocialComment[],
  platform: string,
): SocialTopic[] {
  const ids = new Set(comments.map((c) => c.topicId))
  return topics.filter(
    (topic) => (platform === 'all' || topic.platform === platform) && ids.has(topic.id),
  )
}

export function summarizeComments(comments: SocialComment[], topicCount: number): SocialSummary {
  const total = comments.length
  const positive = comments.filter((c) => c.sentiment === 'positive').length
  const neutral = comments.filter((c) => c.sentiment === 'neutral').length
  const negative = comments.filter((c) => c.sentiment === 'negative').length
  const share = (n: number) => (total ? Math.round((n / total) * 100) : 0)
  return {
    comments: total,
    topics: topicCount,
    likes: comments.reduce((s, c) => s + c.likes, 0),
    positive,
    neutral,
    negative,
    positiveShare: share(positive),
    neutralShare: share(neutral),
    negativeShare: share(negative),
  }
}

export function platformBreakdown(comments: SocialComment[]): SocialPlatformStat[] {
  const total = comments.length || 1
  const platforms: SocialPlatform[] = ['抖音', '微博', '小红书', '快手', '哔哩哔哩']
  return platforms
    .map((platform) => {
      const rows = comments.filter((c) => c.platform === platform)
      return {
        platform,
        count: rows.length,
        positive: rows.filter((c) => c.sentiment === 'positive').length,
        neutral: rows.filter((c) => c.sentiment === 'neutral').length,
        negative: rows.filter((c) => c.sentiment === 'negative').length,
        percent: Math.round((rows.length / total) * 1000) / 10,
      }
    })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count)
}

export function cityBreakdown(comments: SocialComment[]): SocialCityStat[] {
  const cities = scopeCities(scopeState.current) as readonly ShandongCity[]
  return [...cities]
    .map((city) => {
      const rows = comments.filter((c) => c.city === city)
      const center = CITY_CENTERS[city]
      return {
        city,
        count: rows.length,
        likes: rows.reduce((s, c) => s + c.likes, 0),
        topics: new Set(rows.map((c) => c.topicId)).size,
        lng: center.lng,
        lat: center.lat,
        comments: rows.map((c) => c.content),
      }
    })
    .sort((a, b) => b.count - a.count || b.likes - a.likes)
}

export function keywordBreakdown(comments: SocialComment[], limit = 40): SocialKeywordStat[] {
  const counter = new Map<string, number>()
  comments.forEach((comment) => {
    new Set(comment.keywords).forEach((word) => {
      counter.set(word, (counter.get(word) || 0) + 1)
    })
  })
  return [...counter.entries()]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, 'zh-CN'))
    .slice(0, limit)
}

export function dailyCommentTrend(comments: SocialComment[], days = 7): SocialDayStat[] {
  const dates = comments.map((c) => c.date).sort()
  const end = dates[dates.length - 1]
  if (!end) return []
  const endTime = new Date(`${end}T00:00:00Z`).getTime()
  const firstTime = new Date(`${dates[0]}T00:00:00Z`).getTime()
  const startTime = Math.max(endTime - (days - 1) * 86400000, firstTime)
  const out: SocialDayStat[] = []
  for (let time = startTime; time <= endTime; time += 86400000) {
    const date = new Date(time).toISOString().slice(0, 10)
    const rows = comments.filter((c) => c.date === date)
    out.push({
      date,
      count: rows.length,
      topics: new Set(rows.map((c) => c.topicId)).size,
    })
  }
  return out
}

export function warningOf(summary: SocialSummary): SocialWarning {
  const share = summary.comments ? (summary.negative / summary.comments) * 100 : 0
  const vars = {
    scope: scopeLabel.value,
    n: summary.comments,
    negative: summary.negative,
    share: share.toFixed(1),
  }
  if (share >= 12 || summary.negative >= 10) {
    return { level: 'red', label: '红色 · 高', reason: t('范围内（{scope}）{n} 条评论中，负面 {negative} 条（{share}%），达到高等级阈值（≥12% 或 ≥10 条）', vars) }
  }
  if (share >= 8 || summary.negative >= 6) {
    return { level: 'orange', label: '橙色 · 中', reason: t('范围内（{scope}）{n} 条评论中，负面 {negative} 条（{share}%），达到中等级阈值（≥8% 或 ≥6 条）', vars) }
  }
  if (share >= 4 || summary.negative >= 3) {
    return { level: 'yellow', label: '黄色 · 偏低', reason: t('范围内（{scope}）{n} 条评论中，负面 {negative} 条（{share}%），达到偏低阈值（≥4% 或 ≥3 条）', vars) }
  }
  return { level: 'blue', label: '蓝色 · 平稳', reason: t('范围内（{scope}）{n} 条评论中，负面 {negative} 条（{share}%），未达到分级阈值（<4% 且 <3 条）', vars) }
}

export function commentsOfTopic(comments: SocialComment[], topicId: string): SocialComment[] {
  return comments.filter((c) => c.topicId === topicId)
}

export function topicSentiment(comments: SocialComment[]): { positive: number; neutral: number; negative: number } {
  const total = comments.length || 1
  const positive = Math.round((comments.filter((c) => c.sentiment === 'positive').length / total) * 100)
  const neutral = Math.round((comments.filter((c) => c.sentiment === 'neutral').length / total) * 100)
  return { positive, neutral, negative: Math.max(0, 100 - positive - neutral) }
}

export function useSocialOpinion(limitKeywords = 40, filterOverride?: FilterState) {
  const filter = filterOverride ?? inject<FilterState>('filterState', {
    timeRange: '7d',
    region: 'all',
    platform: 'all',
    sentiment: 'all',
  })

  const comments = computed(() => filterSocialComments(scopeSocialComments.value, filter))
  const topics = computed(() => filterSocialTopics(scopeSocialTopics.value, comments.value, filter.platform))
  const summary = computed(() => summarizeComments(comments.value, topics.value.length))
  const byPlatform = computed(() => platformBreakdown(comments.value))
  const byCity = computed(() => cityBreakdown(comments.value))
  const keywords = computed(() => keywordBreakdown(comments.value, limitKeywords))
  const trend = computed(() => dailyCommentTrend(comments.value, 30))
  const warning = computed(() => warningOf(summary.value))
  const hotComments = computed(() =>
    [...comments.value].sort((a, b) => b.likes - a.likes).slice(0, 8),
  )

  return {
    filter,
    comments,
    topics,
    summary,
    byPlatform,
    byCity,
    keywords,
    trend,
    warning,
    hotComments,
  }
}
