import type {
  SocialDataMeta,
  SocialDataset,
  SocialPlatform,
} from './socialOpinion.types'
import bilibiliDataset from './socialOpinion.real.json'
import douyinDataset from './socialOpinion.douyin.json'
import weiboDataset from './socialOpinion.weibo.json'
import kuaishouDataset from './socialOpinion.kuaishou.json'

export type {
  SocialComment,
  SocialDataMeta,
  SocialPlatform,
  SocialSentiment,
  SocialTopic,
} from './socialOpinion.types'

/**
 * 数据来源：
 * - 哔哩哔哩：scripts/fetch-bilibili-social.mjs 抓取公开搜索结果与公开评论。
 * - 抖音：scripts/import-douyin-social.mjs 导入公开搜索页/视频评论区的人工抽样结果。
 * - 微博：scripts/import-weibo-social.mjs 导入公开搜索页帖子正文样本。
 * - 快手：scripts/import-kuaishou-social.mjs 导入公开搜索页/视频评论区的人工抽样结果。
 * 每日刷新：node scripts/refresh-social-daily.mjs
 */
const datasets = [bilibiliDataset, douyinDataset, weiboDataset, kuaishouDataset] as unknown as SocialDataset[]

const fetchedAt = datasets
  .map((dataset) => dataset.meta.fetchedAt)
  .filter(Boolean)
  .sort()
  .slice(-1)[0] || ''

export const SOCIAL_DATA_META: SocialDataMeta = {
  source: [...new Set(datasets.map((dataset) => dataset.meta.source))].join('、'),
  fetchedAt,
  keywords: [...new Set(datasets.flatMap((dataset) => dataset.meta.keywords || []))],
  note: datasets.map((dataset) => dataset.meta.note).filter(Boolean).join(' '),
}
export const SOCIAL_TOPICS = datasets.flatMap((dataset) => dataset.topics)
export const SOCIAL_COMMENTS = datasets.flatMap((dataset) => dataset.comments)

export const SOCIAL_PLATFORMS = [
  ...new Set(SOCIAL_TOPICS.map((topic) => topic.platform)),
] as SocialPlatform[]
