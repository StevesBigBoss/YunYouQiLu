// 对应 data/analytics/city_analytics.json 与 data/analytics/qingdao_forecast.json

export type CityFeatureKey =
  | 'visitors_10k'
  | 'revenue_100m_cny'
  | 'visitors_yoy_pct'
  | 'revenue_yoy_pct'
  | 'inbound_visitors_10k'
  | 'inbound_foreign_visitors_10k'
  | 'inbound_fx_10k_usd'
  | 'revenue_per_visitor_cny'
  | 'inbound_share_pct'

export interface CityKMeansCluster {
  cluster: number
  cities: string[]
  mean_raw: Record<CityFeatureKey, number>
}

export interface CityKMeansCandidate {
  k: number
  silhouette: number
  inertia: number
}

export interface CityKMeansBlock {
  selected_k: number
  silhouette: number
  inertia: number
  iterations: number
  assignments: Record<string, number>
  clusters: CityKMeansCluster[]
  candidates: CityKMeansCandidate[]
}

export interface DownstreamKMeansBlock {
  k: number
  silhouette: number
  inertia: number
  assignments: Record<string, number>
  clusters: CityKMeansCluster[]
}

export interface SomNodeAssignment {
  node: number
  row: number
  column: number
}

export interface CitySomBlock {
  grid_rows: number
  grid_columns: number
  epochs: number
  learning_rate: number
  sigma: number
  quantization_error: number
  topographic_error: number
  assignments: Record<string, SomNodeAssignment>
  hit_counts: number[]
}

export interface SparseAutoencoderBlock {
  hidden_dim: number
  epochs: number
  sparsity_target: number
  sparsity_weight: number
  final_loss: number
  reconstruction_mse: number
  baseline_mse: number
  reconstruction_reduction_pct: number
  mean_hidden_activation: number
  active_fraction: number
  codes: Record<string, number[]>
  downstream_kmeans: DownstreamKMeansBlock
}

export interface CityAnalyticsSnapshot {
  source: string
  source_sha256: string
  seed: number
  features: CityFeatureKey[]
  cities: string[]
  kmeans: CityKMeansBlock
  som: CitySomBlock
  sparse_autoencoder: SparseAutoencoderBlock
}

export interface QingdaoForecastModel {
  name: string
  slope: number
  intercept: number
}

export interface QingdaoHoldoutPoint {
  year: number
  actual_100m_cny: number
  ols_forecast_100m_cny: number
  ols_error_pct: number
  naive_forecast_100m_cny: number
  naive_error_pct: number
}

export interface QingdaoErrorMetrics {
  mae_100m_cny: number
  rmse_100m_cny: number
  mape_pct: number
}

export interface QingdaoMetricsBlock {
  ols: QingdaoErrorMetrics
  naive: QingdaoErrorMetrics
}

export interface QingdaoForecastPoint {
  value_100m_cny: number
  pi95_low_100m_cny: number
  pi95_high_100m_cny: number
}

export interface QingdaoForecastSnapshot {
  csv: string
  excluded_years: number[]
  model: QingdaoForecastModel
  holdout: QingdaoHoldoutPoint[]
  metrics: QingdaoMetricsBlock
  forecasts: Record<string, QingdaoForecastPoint>
  // 2016/2017 年在年鉴中缺失，因此允许缺省
  visitors: Record<string, number | undefined>
}

// 由 data/real/qingdao_tourism_revenue.csv 解析得到的历史序列（含缺失年份）
export interface QingdaoRevenueYear {
  year: number
  visitors_10k: number | null
  revenue_100m_cny: number | null
  note: string
}