export type SocialPlatform = '抖音' | '微博' | '小红书' | '快手' | '哔哩哔哩'
export type SocialSentiment = 'positive' | 'neutral' | 'negative'

export interface SocialTopic {
  id: string
  title: string
  platform: SocialPlatform
  /** 话题相关视频播放量合计（万） */
  heat: number
  /** 话题相关视频评论/回复数合计（条） */
  posts: number
  /** 话题相关视频播放量合计（次） */
  views: number
  /** 互动率：（点赞 + 评论 + 分享）/ 播放量（%） */
  engagement: number
  /** 近 7 日抓取评论样本量 */
  trend: number[]
  cities: string[]
  keywords: string[]
  /** 公开来源页面（可选，便于核对样本） */
  sourceUrl?: string
}

export interface SocialComment {
  id: string
  topicId: string
  platform: SocialPlatform
  city: string
  sentiment: SocialSentiment
  content: string
  keywords: string[]
  likes: number
  date: string
}

export interface SocialDataMeta {
  source: string
  fetchedAt: string
  keywords: string[]
  note: string
}

export interface SocialDataset {
  meta: SocialDataMeta
  topics: SocialTopic[]
  comments: SocialComment[]
}
