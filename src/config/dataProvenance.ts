import raw from '../data/provenance.json'

export type DataLevel = 'official' | 'public-api' | 'derived' | 'demo'

export interface ProvenanceDataset {
  id: string
  name: string
  level: DataLevel
  source: string
  sourceUrl: string
  license: string
  fetchedAt: string
  method: string
  pages: string[]
  notes: string
}

export const LEVEL_LABELS: Record<DataLevel, string> = {
  official: '官方统计',
  'public-api': '公开数据',
  derived: '推算数据',
  demo: '演示数据',
}

const datasets: ProvenanceDataset[] = Object.entries(raw.datasets).map(([id, item]) => ({
  id,
  ...(item as Omit<ProvenanceDataset, 'id'>),
}))

export function allProvenance(): ProvenanceDataset[] {
  return datasets
}

export function provenanceById(id: string): ProvenanceDataset | undefined {
  return datasets.find((item) => item.id === id)
}

export function datasetsForRoute(routePath: string): ProvenanceDataset[] {
  const path = routePath === '/' ? '/' : routePath.replace(/\/+$/, '')
  return datasets.filter((item) =>
    item.pages.some((page) => path === page || (page !== '/' && path.startsWith(`${page}/`))))
}
