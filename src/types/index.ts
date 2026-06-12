/** 交易标的 */
export interface Target {
  id: string
  trade_no: string
  name: string
  code: string
  status: 'hold' | 'profit' | 'loss' | 'track'
  expected_market_cap: number | null
  user_id: string
  created_at: string
}

export interface Trade {
  id: string
  target_id: string
  trade_date: string
  trade_type: '建仓' | '加仓' | '减仓' | '清仓'
  trade_arch: string
  trade_price: number
  trade_shares: number
  remaining_shares: number | null
  stop_price: number | null
  target_price: number | null
  exit_links: ExitLink[] | null
  remark: string
  rating: number
  user_id: string
  created_at: string
}

export interface ExitLink {
  trade_id: string
  shares: number
}

export interface TargetSummary {
  entryDate: string
  exitDate: string
  totalPnl: number
  totalRemaining: number
  currentPrice: number | null
  currentChangePct: number | null
  currentMarketCap: number | null
}

export interface TradeCalc {
  expectedRisk: number | null
  expectedProfit: number | null
  risk: number | null
  reward: number | null
  rr: number | null
  r1: number | null
  r2: number | null
  actualPnl: number | null
}

export interface AccountDaily {
  id: string
  trade_date: string
  account_asset: number
  position_amount: number
  daily_pnl: number
  user_id: string
  created_at: string
}
