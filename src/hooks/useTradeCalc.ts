import type { Trade, TradeCalc, Target, TargetSummary, ExitLink } from '@renderer/types'

function isEntry(t: Trade): boolean {
  return t.trade_type === '建仓' || t.trade_type === '加仓'
}
function isExit(t: Trade): boolean {
  return t.trade_type === '减仓' || t.trade_type === '清仓'
}

/**
 * 计算单条交易记录的衍生字段
 */
export function calcTrade(trade: Trade, _currentPrice: number | null, linkedEntryPrice?: number): TradeCalc {
  const { trade_price, trade_shares, stop_price, target_price } = trade

  if (isEntry(trade)) {
    const expectedRisk = (stop_price != null && trade_price != null)
      ? (stop_price - trade_price) * trade_shares : null
    const expectedProfit = (target_price != null && trade_price != null)
      ? (target_price - trade_price) * trade_shares : null
    const risk = (stop_price != null && trade_price != null)
      ? Math.abs(stop_price - trade_price) * trade_shares : null
    const reward = (target_price != null && trade_price != null)
      ? (target_price - trade_price) * trade_shares : null
    const rr = (risk != null && reward != null && risk !== 0)
      ? Math.abs(reward / risk) : null
    const r1 = (stop_price != null && trade_price != null)
      ? (trade_price - stop_price) + trade_price : null
    const r2 = (stop_price != null && trade_price != null)
      ? (trade_price - stop_price) * 2 + trade_price : null
    return { expectedRisk, expectedProfit, risk, reward, rr, r1, r2, actualPnl: null }
  }

  let actualPnl: number | null = null
  if (linkedEntryPrice != null && trade_price != null) {
    actualPnl = (trade_price - linkedEntryPrice) * trade_shares
  }
  return { expectedRisk: null, expectedProfit: null, risk: null, reward: null, rr: null, r1: null, r2: null, actualPnl }
}

/**
 * 计算交易标的汇总信息
 */
export function calcTargetSummary(_target: Target, trades: Trade[], _currentPrice: number | null): TargetSummary {
  const entryTrades = trades.filter(isEntry)
  const exitTrades = trades.filter(isExit)
  const firstEntry = entryTrades[0]?.trade_date ?? ''
  const lastExit = exitTrades[exitTrades.length - 1]?.trade_date ?? ''

  let totalPnl = 0
  for (const t of exitTrades) {
    if (t.exit_links && t.exit_links.length > 0) {
      for (const link of t.exit_links) {
        const srcTrade = trades.find(tr => tr.id === link.trade_id)
        if (srcTrade && t.trade_price) {
          totalPnl += (t.trade_price - srcTrade.trade_price) * link.shares
        }
      }
    }
  }

  const totalRemaining = entryTrades.reduce((sum, t) => sum + (t.remaining_shares ?? 0), 0)

  return {
    entryDate: firstEntry,
    exitDate: lastExit,
    totalPnl,
    totalRemaining,
    currentPrice: null,
    currentChangePct: null,
    currentMarketCap: null,
  }
}

/**
 * 计算建仓/加仓交易的实时盈亏
 */
export function calcRealtimePnl(trade: Trade, currentPrice: number | null): number | null {
  if (!isEntry(trade) || currentPrice == null || trade.trade_price == null || trade.remaining_shares == null) return null
  return (currentPrice - trade.trade_price) * trade.remaining_shares
}

/**
 * FIFO 匹配：创建减仓/清仓时，自动匹配建仓/加仓扣减 remaining_shares
 */
export function matchExitFIFO(
  trades: Trade[],
  exitShares: number,
): { exitLinks: ExitLink[]; updatedEntries: Array<{ id: string; remaining_shares: number }>; success: boolean } {
  const entries = trades
    .filter(t => isEntry(t) && (t.remaining_shares ?? 0) > 0)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  let remaining = exitShares
  const exitLinks: ExitLink[] = []
  const updatedEntries: Array<{ id: string; remaining_shares: number }> = []

  for (const entry of entries) {
    if (remaining <= 0) break
    const available = entry.remaining_shares ?? 0
    if (available <= 0) continue

    const deduct = Math.min(available, remaining)
    exitLinks.push({ trade_id: entry.id, shares: deduct })
    updatedEntries.push({ id: entry.id, remaining_shares: available - deduct })
    remaining -= deduct
  }

  return {
    exitLinks,
    updatedEntries,
    success: remaining <= 0,
  }
}

export { isEntry, isExit }
