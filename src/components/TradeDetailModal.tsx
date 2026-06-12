import { useRef, useEffect, useState, useMemo, useCallback } from 'react'
import { Modal, Switch } from 'antd'
import {
  createChart,
  ColorType,
  CandlestickSeries,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
  type IPriceLine,
} from 'lightweight-charts'
import type { Target, Trade } from '@renderer/types'
import { calcTrade, isEntry, isExit } from '@renderer/hooks/useTradeCalc'
import StarRating from './StarRating'

interface Props {
  open: boolean
  target: Target
  trades: Trade[]
  onClose: () => void
}

interface KlineItem {
  time: string
  open: number
  close: number
  high: number
  low: number
  volume: number
}

const TYPE_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  '建仓': { label: '建仓', color: '#1677ff', bg: '#e6f4ff' },
  '加仓': { label: '加仓', color: '#cf1322', bg: '#fff2f0' },
  '减仓': { label: '减仓', color: '#389e0d', bg: '#f6ffed' },
  '清仓': { label: '清仓', color: '#8c8c8c', bg: '#f5f5f5' },
}

const REMARK_TITLES: Record<string, string> = {
  '建仓': '建仓理由',
  '加仓': '加仓理由',
  '减仓': '减仓理由',
  '清仓': '清仓理由',
}

function fmt(v: number | null, d = 3) { return v === null ? '-' : v.toFixed(d) }

/**
 * 从腾讯 K 线 API 提取数据并转换为 KlineItem[]
 * 腾讯 API 返回格式: data[market+code][qfqday] = [[date, open, close, high, low, volume], ...]
 */
function parseTencentKline(raw: any): KlineItem[] {
  const data = raw?.data
  if (!data) return []
  const key = Object.keys(data)[0]
  if (!key) return []
  const dayData = data[key]?.qfqday || data[key]?.day
  if (!Array.isArray(dayData)) return []

  return dayData.map((row: (string | number)[]) => ({
    time: String(row[0]),
    open: Number(row[1]),
    close: Number(row[2]),
    high: Number(row[3]),
    low: Number(row[4]),
    volume: Number(row[5]),
  }))
}

export default function TradeDetailModal({ open, target, trades, onClose }: Props) {
  const chartRef = useRef<HTMLDivElement>(null)
  const chartApi = useRef<IChartApi | null>(null)
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null)
  const priceLinesRef = useRef<IPriceLine[]>([])
  const totalLenRef = useRef(300)
  const loadingRef = useRef(false)
  const MAX_TOTAL = 600

  const [klines, setKlines] = useState<KlineItem[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null)
  const [show1R, setShow1R] = useState(false)
  const [show2R, setShow2R] = useState(false)

  const mergedMarkers = useMemo(() => {
    const dayMap = new Map<string, Trade[]>()
    for (const t of trades) {
      const list = dayMap.get(t.trade_date) || []
      list.push(t)
      dayMap.set(t.trade_date, list)
    }
    const markers: { time: Time; text: string; color: string; shape: 'arrowUp' | 'arrowDown' | 'square'; position: 'belowBar' | 'aboveBar' }[] = []
    for (const [date, dayTrades] of dayMap) {
      const hasBuild = dayTrades.some(t => t.trade_type === '建仓')
      const hasAdd = dayTrades.some(t => t.trade_type === '加仓')
      const hasReduce = dayTrades.some(t => t.trade_type === '减仓')
      const hasClean = dayTrades.some(t => t.trade_type === '清仓')
      const texts: string[] = []
      if (hasBuild) texts.push('建')
      if (hasAdd) texts.push('加')
      if (hasReduce) texts.push('减')
      if (hasClean) texts.push('清')

      if (hasBuild || hasAdd) {
        markers.push({ time: date as Time, position: 'belowBar', color: hasAdd ? '#cf1322' : '#1677ff', shape: 'arrowUp', text: texts.filter(x => x === '建' || x === '加').join('') })
      }
      if (hasReduce || hasClean) {
        markers.push({ time: date as Time, position: 'aboveBar', color: hasReduce ? '#389e0d' : '#8c8c8c', shape: hasReduce ? 'arrowDown' : 'square', text: texts.filter(x => x === '减' || x === '清').join('') })
      }
    }
    return markers
  }, [trades])

  const loadMoreKlines = useCallback(async (datalen: number) => {
    if (loadingRef.current || !target?.code) return
    loadingRef.current = true
    try {
      const market = target.code.startsWith('6') ? 'sh' : 'sz'
      const param = `${market}${target.code},day,,,${datalen},qfq`
      const url = `https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=${param}`
      const res = await fetch(url)
      const raw = await res.json()
      const items = parseTencentKline(raw)
      if (items.length === 0) return

      setKlines(prev => {
        const existing = new Set(prev.map(k => k.time))
        const merged = [...prev]
        for (const k of items) {
          if (!existing.has(k.time)) merged.push(k)
        }
        merged.sort((a, b) => a.time.localeCompare(b.time))
        return merged
      })
    } finally { loadingRef.current = false }
  }, [target?.code])

  useEffect(() => {
    if (!open || !target?.code) return
    totalLenRef.current = 300
    setKlines([])
    setLoading(true)
    setError(null)
    setSelectedTradeId(null)
    loadMoreKlines(300).then(() => setLoading(false))
  }, [open, target?.code, loadMoreKlines])

  // 渲染 K 线图
  useEffect(() => {
    if (!open || !chartRef.current || klines.length === 0) return
    if (chartApi.current) { try { chartApi.current.remove() } catch {}; chartApi.current = null }

    try {
      const chart = createChart(chartRef.current, {
        width: chartRef.current.clientWidth || 900,
        height: 400,
        layout: { background: { type: ColorType.Solid, color: '#fff' }, textColor: 'rgba(0,0,0,0.55)' },
        grid: { vertLines: { color: '#f0f0f0' }, horzLines: { color: '#f0f0f0' } },
        crosshair: { mode: 0 },
        timeScale: { borderColor: '#e0e0e0' },
        rightPriceScale: { borderColor: '#e0e0e0' },
      })
      chartApi.current = chart

      const series = chart.addSeries(CandlestickSeries, {
        upColor: '#cf1322', downColor: '#389e0d',
        borderDownColor: '#389e0d', borderUpColor: '#cf1322',
        wickDownColor: '#389e0d', wickUpColor: '#cf1322',
      }) as any
      seriesRef.current = series

      series.setData(klines.map(k => ({
        time: k.time as Time, open: k.open, high: k.high, low: k.low, close: k.close,
      })))

      const markersPlugin = createSeriesMarkers(series, mergedMarkers)
      markersRef.current = markersPlugin

      chart.timeScale().fitContent()
      const total = klines.length
      if (total > 200) {
        const fromIdx = Math.max(0, total - 200)
        chart.timeScale().setVisibleRange({
          from: klines[fromIdx].time as Time,
          to: klines[total - 1].time as Time,
        })
      }

      const handleResize = () => { if (chartRef.current) chart.applyOptions({ width: chartRef.current.clientWidth || 900 }) }
      window.addEventListener('resize', handleResize)

      const ts = chart.timeScale()
      const onRangeChange = (range: { from: Time; to: Time } | null) => {
        if (!range || totalLenRef.current >= MAX_TOTAL || loadingRef.current) return
        const data = (seriesRef.current?.data() as any[]) || []
        if (data.length === 0) return
        const firstTime = String(data[0]?.time ?? '')
        const lastTime = String(data[data.length - 1]?.time ?? '')
        const fromStr = String(range.from)
        const toStr = String(range.to)
        if (fromStr <= firstTime || toStr >= lastTime) {
          totalLenRef.current = Math.min(totalLenRef.current + 200, MAX_TOTAL)
          loadMoreKlines(totalLenRef.current)
        }
      }
      ts.subscribeVisibleTimeRangeChange(onRangeChange)

      return () => {
        window.removeEventListener('resize', handleResize)
        try { ts.unsubscribeVisibleTimeRangeChange(onRangeChange) } catch {}
        try { chart.remove() } catch {}
        chartApi.current = null
      }
    } catch (e) { console.error('Chart error:', e); setError(`图表渲染失败: ${String(e)}`) }
  }, [klines, mergedMarkers, open])

  // 高亮选中交易 + 水平虚线
  useEffect(() => {
    const series = seriesRef.current as any
    const markersPlugin = markersRef.current
    if (!series || !markersPlugin) return

    for (const pl of priceLinesRef.current) {
      try { series.removePriceLine(pl) } catch {}
    }
    priceLinesRef.current = []

    if (!selectedTradeId) {
      markersPlugin.setMarkers(mergedMarkers as any)
      return
    }

    const trade = trades.find(t => t.id === selectedTradeId)
    if (!trade) { markersPlugin.setMarkers(mergedMarkers as any); return }

    const hlMarkers = mergedMarkers.map(m => {
      const date = m.time as string
      const sameDay = trades.filter(t => t.trade_date === date)
      const hasSelected = sameDay.some(t => t.id === selectedTradeId)
      if (hasSelected) {
        return { ...m, color: '#faad14' }
      }
      return m
    })
    markersPlugin.setMarkers(hlMarkers as any)

    if (isEntry(trade)) {
      const { trade_price, stop_price, target_price } = trade

      const plCost = series.createPriceLine({
        price: trade_price, color: '#8c8c8c', lineWidth: 2, lineStyle: 2,
        axisLabelVisible: true, title: '成本',
      })
      priceLinesRef.current.push(plCost)

      if (stop_price != null) {
        const pl = series.createPriceLine({
          price: stop_price, color: '#262626', lineWidth: 2, lineStyle: 2,
          axisLabelVisible: true, title: '止损',
        })
        priceLinesRef.current.push(pl)
      }

      if (target_price != null) {
        const pl = series.createPriceLine({
          price: target_price, color: '#1677ff', lineWidth: 2, lineStyle: 2,
          axisLabelVisible: true, title: '目标',
        })
        priceLinesRef.current.push(pl)
      }

      if (stop_price != null && show1R) {
        const r1Price = (trade_price - stop_price) + trade_price
        const pl = series.createPriceLine({
          price: r1Price, color: '#fa8c16', lineWidth: 2, lineStyle: 2,
          axisLabelVisible: true, title: '1R',
        })
        priceLinesRef.current.push(pl)
      }

      if (stop_price != null && show2R) {
        const r2Price = (trade_price - stop_price) * 2 + trade_price
        const pl = series.createPriceLine({
          price: r2Price, color: '#eb2f96', lineWidth: 2, lineStyle: 2,
          axisLabelVisible: true, title: '2R',
        })
        priceLinesRef.current.push(pl)
      }
    }
  }, [selectedTradeId, trades, mergedMarkers, show1R, show2R])

  const tradeCalcs = useMemo(() => trades.map(t => {
    if (isExit(t) && t.exit_links) {
      let pnl = 0
      for (const link of t.exit_links) {
        const src = trades.find(tr => tr.id === link.trade_id)
        if (src) pnl += (t.trade_price - src.trade_price) * link.shares
      }
      return { pnl, calc: calcTrade(t, null, t.trade_price) }
    }
    return { pnl: null, calc: calcTrade(t, null) }
  }), [trades])

  const selectedTrade = trades.find(t => t.id === selectedTradeId) || null
  const showRemark = selectedTrade && (selectedTrade.remark || selectedTrade.rating > 0)

  return (
    <Modal open={open} title={`${target?.name ?? ''} (${target?.code ?? ''}) — K 线走势`} onCancel={onClose} footer={null} width={1100} destroyOnClose>
      <div style={{ padding: '8px 0' }}>
        {loading && <div style={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(0,0,0,0.35)' }}>正在加载 K 线数据...</div>}
        {error && <div style={{ height: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#cf1322', fontSize: 14 }}>{error}</div>}
        <div style={{ position: 'relative', display: klines.length > 0 ? 'block' : 'none' }}>
          <div ref={chartRef} />

          {showRemark && selectedTrade && (
            <div style={{
              position: 'absolute', top: 8, left: 8, zIndex: 4,
              maxWidth: 260, padding: '10px 14px', borderRadius: 8,
              background: 'linear-gradient(135deg, rgba(255,247,230,0.95), rgba(255,237,204,0.95))',
              border: '1.5px solid #fa8c16',
              boxShadow: '0 2px 8px rgba(250,140,22,0.15)',
              fontSize: 12,
            }}>
              <div style={{ marginBottom: 4 }}>
                <StarRating value={selectedTrade.rating ?? 0} readonly size={16} />
              </div>
              <div style={{ fontWeight: 600, color: '#d46b08', marginBottom: 4, fontSize: 13 }}>
                {REMARK_TITLES[selectedTrade.trade_type] || '备注'}
              </div>
              {selectedTrade.remark && (
                <div style={{ color: 'rgba(0,0,0,0.75)', lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {selectedTrade.remark}
                </div>
              )}
              {!selectedTrade.remark && (
                <div style={{ color: 'rgba(0,0,0,0.35)', fontStyle: 'italic' }}>暂无备注内容</div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 16, padding: '6px 0', fontSize: 12, color: 'rgba(0,0,0,0.45)', flexWrap: 'wrap' }}>
          <span>▲绿 建仓</span> <span>▲红 加仓</span> <span>▼绿 减仓</span> <span>■灰 清仓</span>
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 16 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Switch size="small" checked={show1R} onChange={setShow1R} />
              <span style={{ color: '#fa8c16' }}>1R</span>
            </span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Switch size="small" checked={show2R} onChange={setShow2R} />
              <span style={{ color: '#eb2f96' }}>2R</span>
            </span>
            <span>选中交易记录可查看备注内容 + 止损/目标线</span>
          </span>
        </div>

        <div className="trade-table-wrap">
          <table className="trade-table" style={{ minWidth: 1400 }}>
            <thead>
              <tr>
                <th>交易日期</th>
                <th>交易类型</th>
                <th>交易架构</th>
                <th>交易价格</th>
                <th>交易股数</th>
                <th>止损</th>
                <th>目标</th>
                <th>预期风险</th>
                <th>预期盈利</th>
                <th>盈亏比</th>
                <th>1R目标价</th>
                <th>2R目标价</th>
                <th>剩余股数</th>
                <th>实际盈亏</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((t, i) => {
                const { pnl, calc } = tradeCalcs[i]
                const selected = t.id === selectedTradeId
                const badge = TYPE_BADGES[t.trade_type]
                const entry = isEntry(t)
                const exit = isExit(t)

                return (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedTradeId(selected ? null : t.id)}
                    style={{ cursor: 'pointer', background: selected ? '#e6f4ff' : 'transparent', transition: 'background 0.15s' }}
                    onMouseEnter={e => { if (!selected) e.currentTarget.style.background = '#f5f5f5' }}
                    onMouseLeave={e => { if (!selected) e.currentTarget.style.background = 'transparent' }}
                  >
                    <td>{t.trade_date}</td>
                    <td>
                      <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 12, fontSize: 12, fontWeight: 600, color: badge.color, background: badge.bg }}>
                        {badge.label}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>{t.trade_arch}</td>
                    <td>{fmt(t.trade_price, 3)}</td>
                    <td>
                      {entry
                        ? <span style={{ color: '#cf1322', fontWeight: 600 }}>+ {t.trade_shares}</span>
                        : <span style={{ color: '#389e0d', fontWeight: 600 }}>- {t.trade_shares}</span>
                      }
                    </td>
                    <td className="pnl-neutral">{entry ? fmt(t.stop_price, 3) : '-'}</td>
                    <td className="pnl-neutral">{entry ? fmt(t.target_price, 3) : '-'}</td>
                    <td>{entry && calc.expectedRisk != null ? <span className="pnl-loss">{calc.expectedRisk.toFixed(2)}</span> : '-'}</td>
                    <td>{entry && calc.expectedProfit != null ? <span className="pnl-profit">{calc.expectedProfit.toFixed(2)}</span> : '-'}</td>
                    <td>{entry && calc.rr != null ? (() => {
                      const rr = calc.rr
                      let cl: string, bg: string
                      if (rr < 1) { cl = '#cf1322'; bg = '#fff2f0' }
                      else if (rr < 2) { cl = '#d48806'; bg = '#fffbe6' }
                      else { cl = '#389e0d'; bg = '#f6ffed' }
                      return <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 12, fontSize: 12, fontWeight: 600, color: cl, background: bg }}>{rr.toFixed(2)}</span>
                    })() : '-'}</td>
                    <td className="pnl-neutral">{entry ? fmt(calc.r1, 3) : '-'}</td>
                    <td className="pnl-neutral">{entry ? fmt(calc.r2, 3) : '-'}</td>
                    <td className="pnl-neutral">{entry ? fmt(t.remaining_shares, 0) : '-'}</td>
                    <td>{exit && pnl !== null
                      ? <span className={pnl >= 0 ? 'pnl-profit' : 'pnl-loss'}>{pnl >= 0 ? '+' : ''}{pnl.toFixed(2)}</span>
                      : '-'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}
