import { useState, useCallback } from 'react'
import { Button, Popconfirm, Select } from 'antd'
import type { Target, Trade, TargetSummary } from '@renderer/types'
import TradeTable from './TradeTable'
import ErrorBoundary from './ErrorBoundary'

interface Props {
  target: Target
  summary: TargetSummary
  trades: Trade[]
  arches: string[]
  onToggle: () => void
  onAddTrade: () => void
  onViewDetail: () => void
  onEditTrade: (tid: string, trade: Trade) => void
  onUpdateTrade: (tid: string, tradeId: string, field: string, value: unknown) => void
  onDeleteTrade: (tid: string, tradeId: string) => void
  onOpenRemark: (tid: string, trade: Trade) => void
  onDeleteTarget: (id: string) => void
  onUpdateStatus: (id: string, status: string) => void
  onUpdateTarget: (id: string, field: string, value: unknown) => void
}

const STATUS_OPTIONS = [
  { value: 'hold',   label: '持仓', color: '#1677ff', bg: '#e6f4ff' },
  { value: 'track',  label: '跟踪', color: '#ad8b00', bg: '#fffbe6' },
  { value: 'profit', label: '止盈', color: '#cf1322', bg: '#fff2f0' },
  { value: 'loss',   label: '止损', color: '#389e0d', bg: '#f6ffed' },
]

const pnlClass = (v: number | null) => {
  if (v === null || v === undefined) return 'pnl-neutral'
  return v >= 0 ? 'pnl-profit' : 'pnl-loss'
}
const fmtPnl = (v: number | null) => {
  if (v === null || v === undefined) return '-'
  const sign = v > 0 ? '+' : v < 0 ? '-' : ''
  return <span className={pnlClass(v)}>{sign}{Math.abs(v).toFixed(2)}</span>
}

export default function TargetRow({ target, summary, trades, arches, onToggle, onAddTrade, onViewDetail, onEditTrade, onUpdateTrade, onDeleteTrade, onOpenRemark, onDeleteTarget, onUpdateStatus, onUpdateTarget }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [editExpect, setEditExpect] = useState(false)
  const [expectVal, setExpectVal] = useState('')

  const toggle = useCallback(() => {
    setExpanded(e => !e)
    onToggle()
  }, [onToggle])

  return (
    <div className="target-card">
      <div className="target-col-headers">
        <span></span>
        <span>标的名称</span>
        <span>交易编号</span>
        <span>入场日期</span>
        <span>当前股价</span>
        <span>持仓状态</span>
        <span>当前市值</span>
        <span>预期市值</span>
        <span>预期空间</span>
        <span>离场日期</span>
        <span>剩余股数</span>
        <span>盈利汇总</span>
        <span>操作</span>
      </div>

      <div className="target-header" onClick={toggle}>
        <span className={`expand-icon ${expanded ? 'open' : ''}`}>&#9654;</span>
        <span>
          <span className="target-name">{target.name}</span>
          <span className="target-code">{target.code}</span>
        </span>
        <span className="pnl-neutral">{target.trade_no}</span>
        <span className="pnl-neutral">{summary.entryDate || '-'}</span>
        <span className="pnl-neutral">
          {summary.currentPrice != null ? (
            <>
              <span>{summary.currentPrice.toFixed(3)}</span>
              {summary.currentChangePct != null && (() => {
                const pct = summary.currentChangePct
                const sign = pct > 0 ? '+' : pct < 0 ? '-' : ''
                return (
                  <span className={pct >= 0 ? 'pnl-profit' : 'pnl-loss'} style={{ marginLeft: 6, fontSize: '0.85em' }}>
                    {sign}{Math.abs(pct).toFixed(2)}%
                  </span>
                )
              })()}
            </>
          ) : '-'}
        </span>
        <span onClick={e => e.stopPropagation()}>
          <Select
            className="status-select"
            size="small"
            value={target.status}
            onChange={val => onUpdateStatus(target.id, val)}
            style={{ width: 72 }}
            suffixIcon={null}
            popupMatchSelectWidth={false}
            options={STATUS_OPTIONS.map(o => ({
              value: o.value,
              label: <span style={{ color: o.color, fontWeight: 500 }}>{o.label}</span>,
            }))}
            optionRender={({ data }) => (
              <span style={{ color: STATUS_OPTIONS.find(o => o.value === data.value)?.color, fontWeight: 500, fontSize: 13 }}>
                {data.label}
              </span>
            )}
            labelRender={({ label }) => {
              const opt = STATUS_OPTIONS.find(o => o.value === target.status)
              return (
                <span style={{
                  display: 'inline-block', padding: '2px 10px', borderRadius: 12,
                  fontSize: 13, fontWeight: 600, color: opt?.color ?? '#1677ff',
                  background: opt?.bg ?? '#e6f4ff', letterSpacing: '0.3px',
                }}>{label}</span>
              )
            }}
            variant="borderless"
          />
        </span>
        {/* 当前市值 */}
        <span className="pnl-neutral">
          {summary.currentMarketCap != null
            ? (summary.currentMarketCap / 1e8).toFixed(2) + '亿'
            : '-'}
        </span>
        {/* 预期市值（可编辑，单位：亿） */}
        <span onClick={e => e.stopPropagation()} className="pnl-neutral">
          {editExpect ? (
            <input
              className="inline-input"
              type="number"
              autoFocus
              value={expectVal}
              onChange={e => setExpectVal(e.target.value)}
              onBlur={() => {
                setEditExpect(false)
                const v = parseFloat(expectVal)
                if (!isNaN(v) && v > 0) onUpdateTarget(target.id, 'expected_market_cap', v)
              }}
              onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
              style={{ width: 70 }}
              placeholder="亿"
            />
          ) : (
            <span
              style={{ cursor: 'pointer', borderBottom: '1px dashed rgba(0,0,0,0.2)' }}
              onClick={() => { setExpectVal(target.expected_market_cap != null ? String(target.expected_market_cap) : ''); setEditExpect(true) }}
            >
              {target.expected_market_cap != null
                ? target.expected_market_cap.toFixed(2) + '亿'
                : <span style={{ color: 'rgba(0,0,0,0.25)' }}>点击填写</span>}
            </span>
          )}
        </span>
        {/* 预期空间 */}
        <span className={(() => {
          if (summary.currentMarketCap == null || target.expected_market_cap == null) return 'pnl-neutral'
          const expYuan = target.expected_market_cap * 1e8
          const space = expYuan / summary.currentMarketCap - 1
          return space >= 0 ? 'pnl-profit' : 'pnl-loss'
        })()}>
          {summary.currentMarketCap != null && target.expected_market_cap != null
            ? (() => {
              const expYuan = target.expected_market_cap * 1e8
              const space = (expYuan / summary.currentMarketCap - 1) * 100
              const sign = space > 0 ? '+' : ''
              return sign + space.toFixed(2) + '%'
            })()
            : '-'}
        </span>
        <span className="pnl-neutral">{(target.status === 'hold' || target.status === 'track') ? '-' : (summary.exitDate || '-')}</span>
        <span className="pnl-neutral">{summary.totalRemaining}</span>
        <span>{fmtPnl(summary.totalPnl)}</span>
        <span className="target-actions" onClick={e => e.stopPropagation()}>
          <Button size="small" type="primary" ghost onClick={() => onAddTrade()}>+ 记录</Button>
          <Button size="small" type="link" onClick={e => { e.stopPropagation(); onViewDetail() }}>详情</Button>
          <Popconfirm title="确定删除该标的及所有交易记录？" onConfirm={() => onDeleteTarget(target.id)}>
            <Button size="small" danger type="text">删除</Button>
          </Popconfirm>
        </span>
      </div>

      {expanded && (
        <ErrorBoundary>
          <TradeTable
            target={target}
            trades={trades}
            summary={summary}
            arches={arches}
            onUpdateTrade={onUpdateTrade}
            onDeleteTrade={onDeleteTrade}
            onOpenRemark={onOpenRemark}
            onAddTrade={onAddTrade}
            onEditTrade={onEditTrade}
          />
        </ErrorBoundary>
      )}
    </div>
  )
}
