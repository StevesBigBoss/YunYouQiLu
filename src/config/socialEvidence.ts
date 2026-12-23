import raw from '../data/socialEvidence.json'

export interface SocialEvidence {
  city: string
  title: string
  imageUrl: string
  imageType: 'real' | 'official' | 'news' | 'placeholder'
  sourceUrl: string
  publisher: string
  publishedAt: string
  credit: string
  license: string
  caption: string
}

const evidenceList = (raw.items ?? []) as SocialEvidence[]

export function allSocialEvidence(): SocialEvidence[] {
  return evidenceList
}

export function evidenceForCity(city: string): SocialEvidence[] {
  const normalized = city.replace(/市$/, '')
  return evidenceList.filter((item) => item.city.replace(/市$/, '') === normalized)
}

export function evidenceForCities(cities: string[]): SocialEvidence[] {
  const wanted = new Set(cities.map((city) => city.replace(/市$/, '')))
  return evidenceList.filter((item) => wanted.has(item.city.replace(/市$/, '')))
}

export function evidenceCoverage(): { cities: number; total: number; entries: number } {
  const cities = new Set(evidenceList.map((item) => item.city))
  return { cities: cities.size, total: 16, entries: evidenceList.length }
}
