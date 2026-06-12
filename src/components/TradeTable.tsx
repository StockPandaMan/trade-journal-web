import { useMemo } from 'react'
import { Popconfirm, Button, Select } from 'antd'
import type { Target, Trade, TargetSummary } from '@renderer/types'
import { calcTrade, calcRealtimePnl, isEntry, isExit } from '@renderer/hooks/useTradeCalc'

interface Props {
  target: Target
  trades: Trade[]
  summary: TargetSummary
  arches: string[]
  onUpdateTrade: (tid: string, tradeId: string, f: string, v: unknown) => void
  onDeleteTrade: (tid: string, tradeId: string) => void
  onOpenRemark: (tid: string, trade: Trade) => void
  onAddTrade: () => void
  onEditTrade: (tid: string, trade: Trade) => void
}

const TYPE_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  '建仓': { label: '建仓', color: '#1677ff', bg: '#e6f4ff' },
  '加仓': { label: '加仓', color: '#cf1322', bg: '#fff2f0' },
  '减仓': { label: '减仓', color: '#389e0d', bg: '#f6ffed' },
  '清仓': { label: '清仓', color: '#8c8c8c', bg: '#f5f5f5' },
}

function fmt(v: number | null, d = 3) { return v === null ? '-' : v.toFixed(d) }
function fmtPnl(v: number | null) {
  if (v === null) return '-'
  const sign = v > 0 ? '+' : v < 0 ? '-' : ''
  return <span className={v >= 0 ? 'pnl-profit' : 'pnl-loss'}>{sign}{Math.abs(v).toFixed(2)}</span>
}
function fmtSignedShares(t: Trade) {
  const s = t.trade_shares
  if (isEntry(t)) return <span style={{ color: '#cf1322', fontWeight: 600 }}>+ {s}</span>
  if (isExit(t)) return <span style={{ color: '#389e0d', fontWeight: 600 }}>- {s}</span>
  return <span>{s}</span>
}

export default function TradeTable({ target, trades, summary, arches, onUpdateTrade, onDeleteTrade, onOpenRemark, onAddTrade, onEditTrade }: Props) {
  const calcs = useMemo(
    () => trades.map(t => {
      let totalActualPnl: number | null = null
      if (isExit(t) && t.exit_links && t.exit_links.length > 0) {
        let sum = 0
        for (const link of t.exit_links) {
          const src = trades.find(tr => tr.id === link.trade_id)
          if (src) sum += (t.trade_price - src.trade_price) * link.shares
        }
        totalActualPnl = sum
      }
      const base = calcTrade(t, summary.currentPrice, totalActualPnl != null ? t.trade_price : undefined)
      return { ...base, _actualPnl: totalActualPnl }
    }),
    [trades, summary.currentPrice]
  )

  return (
    <div className="trade-table-wrap">
      <table className="trade-table">
        <thead>
          <tr>
            <th style={{ minWidth: 120 }}>记录编号</th>
            <th style={{ minWidth: 100 }}>交易日期</th>
            <th style={{ minWidth: 70 }}>交易类型</th>
            <th style={{ minWidth: 140 }}>交易架构</th>
            <th style={{ minWidth: 80 }}>交易价格</th>
            <th style={{ minWidth: 80 }}>交易股数</th>
            <th style={{ minWidth: 70 }}>止损</th>
            <th style={{ minWidth: 70 }}>目标</th>
            <th style={{ minWidth: 80 }}>预期风险</th>
            <th style={{ minWidth: 80 }}>预期盈利</th>
            <th style={{ minWidth: 70 }}>盈亏比</th>
            <th style={{ minWidth: 80 }}>1R目标价</th>
            <th style={{ minWidth: 80 }}>2R目标价</th>
            <th style={{ minWidth: 90 }}>实时盈亏</th>
            <th style={{ minWidth: 80 }}>剩余股数</th>
            <th style={{ minWidth: 90 }}>实际盈亏</th>
            <th style={{ minWidth: 110 }}>操作</th>
          </tr>
        </thead>
        <tbody>
          {trades.length === 0 ? (
            <tr><td colSpan={17} style={{ textAlign: 'center', color: 'rgba(0,0,0,0.35)', padding: 24, fontSize: 13 }}>
              暂无交易记录 — <Button type="link" size="small" onClick={onAddTrade}>新增交易记录</Button>
            </td></tr>
          ) : (
            trades.map((t, i) => {
              const c = calcs[i] as Record<string, unknown>
              const entry = isEntry(t)
              const exit = isExit(t)
              const rp = isEntry(t) ? calcRealtimePnl(t, summary.currentPrice) : null
              const typeBadge = TYPE_BADGES[t.trade_type]

              return (
                <tr key={t.id}>
                  <td style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>{t.id}</td>
                  <td>{t.trade_date}</td>
                  <td>
                    <span style={{
                      display: 'inline-block', padding: '2px 8px', borderRadius: 12,
                      fontSize: 12, fontWeight: 600, color: typeBadge.color, background: typeBadge.bg,
                    }}>{typeBadge.label}</span>
                  </td>
                  <td>
                    <Select
                      size="small"
                      value={t.trade_arch}
                      onChange={val => onUpdateTrade(target.id, t.id, 'trade_arch', val)}
                      style={{ minWidth: 130 }}
                      popupMatchSelectWidth={false}
                      variant="borderless"
                      options={arches.map(a => ({ value: a, label: a }))}
                    />
                  </td>
                  <td>{fmt(t.trade_price, 3)}</td>
                  <td>{fmtSignedShares(t)}</td>
                  <td className="pnl-neutral">{entry ? fmt(t.stop_price, 3) : '-'}</td>
                  <td className="pnl-neutral">{entry ? fmt(t.target_price, 3) : '-'}</td>
                  <td>
                    {entry && c.expectedRisk != null ? (
                      <span className="pnl-loss">{(c.expectedRisk as number).toFixed(2)}</span>
                    ) : '-'}
                  </td>
                  <td>
                    {entry && c.expectedProfit != null ? (
                      <span className="pnl-profit">{(c.expectedProfit as number).toFixed(2)}</span>
                    ) : '-'}
                  </td>
                  <td>
                    {entry && c.rr != null ? (() => {
                      const rr = c.rr as number
                      let cl: string, bg: string
                      if (rr < 1)      { cl = '#cf1322'; bg = '#fff2f0' }
                      else if (rr < 2) { cl = '#d48806'; bg = '#fffbe6' }
                      else             { cl = '#389e0d'; bg = '#f6ffed' }
                      return <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 12, fontSize: 12, fontWeight: 600, color: cl, background: bg }}>{rr.toFixed(2)}</span>
                    })() : '-'}
                  </td>
                  <td className="pnl-neutral">{entry ? fmt(c.r1 as number | null, 3) : '-'}</td>
                  <td className="pnl-neutral">{entry ? fmt(c.r2 as number | null, 3) : '-'}</td>
                  <td>
                    {entry && target.status === 'hold' && rp != null ? fmtPnl(rp) : '-'}
                  </td>
                  <td className="pnl-neutral">{entry ? fmt(t.remaining_shares, 0) : '-'}</td>
                  <td>{exit && c._actualPnl != null ? fmtPnl(c._actualPnl as number) : '-'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <Button size="small" type="link" onClick={() => onEditTrade(target.id, t)}>编辑</Button>
                      <Button size="small" type="link" onClick={() => onOpenRemark(target.id, t)}>备注</Button>
                      <Popconfirm title="确定删除？" onConfirm={() => onDeleteTrade(target.id, t.id)}>
                        <Button size="small" danger type="text">删除</Button>
                      </Popconfirm>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
      <div className="add-trade-row" style={{ borderTop: '1px solid #f5f5f5' }}>
        <Button size="small" type="dashed" onClick={onAddTrade}>+ 新增交易记录</Button>
      </div>
    </div>
  )
}
