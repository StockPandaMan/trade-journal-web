import { useRef, useEffect, useState, useMemo, useCallback } from 'react'
import { Button, Popconfirm, message } from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import {
  createChart,
  ColorType,
  LineSeries,
  HistogramSeries,
  type IChartApi,
  type Time,
} from 'lightweight-charts'
import type { AccountDaily } from '@renderer/types'
import { supabase } from '@renderer/lib/supabase'
import AddAccountModal from './AddAccountModal'

const INITIAL_CAPITAL = 150389.31
const PAGE_SIZE = 50

interface AlarmResult {
  level: 'green' | 'yellow' | 'red'
  reason: string
}

function calcAlarm(records: AccountDaily[], idx: number): AlarmResult {
  const rec = records[idx]
  const posRatio = rec.position_amount / rec.account_asset

  const lookback = records.slice(Math.max(0, idx - 29), idx + 1)
  let maxNav = -Infinity
  for (const r of lookback) {
    const nav = r.account_asset / INITIAL_CAPITAL
    if (nav > maxNav) maxNav = nav
  }
  const curNav = rec.account_asset / INITIAL_CAPITAL
  const drawdown = maxNav - curNav

  if (drawdown > 0.15 && posRatio > 0.5) {
    return { level: 'red', reason: `30天回撤${(drawdown * 100).toFixed(1)}%` }
  }
  if (idx >= 4 && posRatio > 0.5) {
    let consecutive = true
    for (let i = idx; i > idx - 5; i--) {
      if (records[i].daily_pnl >= 0) { consecutive = false; break }
    }
    if (consecutive) return { level: 'red', reason: '连续5日亏损' }
  }
  if (drawdown > 0.08 && posRatio > 0.5) {
    return { level: 'yellow', reason: `30天回撤${(drawdown * 100).toFixed(1)}%` }
  }
  return { level: 'green', reason: '' }
}

const ALARM_STYLES: Record<string, { dot: string; bg: string; label: string }> = {
  green:  { dot: '#52c41a', bg: '#f6ffed', label: '正常' },
  yellow: { dot: '#faad14', bg: '#fffbe6', label: '警告' },
  red:    { dot: '#cf1322', bg: '#fff2f0', label: '危险' },
}

function AlarmDot({ level, reason }: AlarmResult) {
  const s = ALARM_STYLES[level]
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600, background: s.bg }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.dot, display: 'inline-block' }} />
      <span style={{ color: s.dot }}>{s.label}</span>
      {reason && <span style={{ color: 'rgba(0,0,0,0.45)', fontWeight: 400, marginLeft: 2 }}>({reason})</span>}
    </span>
  )
}

function fmt(v: number | null | undefined, d = 2) { return v == null ? '-' : v.toFixed(d) }
function pct(v: number | null | undefined, d = 2) { return v == null ? '-' : (v * 100).toFixed(d) + '%' }

interface Props {
  user: { id: string }
  records: AccountDaily[]
  onLoad: () => void
}

export default function AccountPage({ user, records, onLoad }: Props) {
  const chartRef = useRef<HTMLDivElement>(null)
  const chartApi = useRef<IChartApi | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AccountDaily | null>(null)
  const [page, setPage] = useState(1)

  const sortedRecords = useMemo(() => [...records].sort((a, b) => b.trade_date.localeCompare(a.trade_date)), [records])
  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / PAGE_SIZE))
  const pageRecords = sortedRecords.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const alarmMap = useMemo(() => {
    const map = new Map<string, AlarmResult>()
    const sorted = [...records].sort((a, b) => a.trade_date.localeCompare(b.trade_date))
    sorted.forEach((r, i) => map.set(r.id, calcAlarm(sorted, i)))
    return map
  }, [records])

  const chartRecords = useMemo(() => [...records].sort((a, b) => a.trade_date.localeCompare(b.trade_date)), [records])
  const navData = useMemo(() => chartRecords.map(r => ({
    time: r.trade_date as Time,
    value: r.account_asset / INITIAL_CAPITAL,
  })), [chartRecords])
  const posData = useMemo(() => chartRecords.map(r => ({
    time: r.trade_date as Time,
    value: (r.position_amount / r.account_asset) * 100,
  })), [chartRecords])

  useEffect(() => {
    if (!chartRef.current || navData.length === 0) return
    if (chartApi.current) { try { chartApi.current.remove() } catch {}; chartApi.current = null }

    try {
      const chart = createChart(chartRef.current, {
        width: chartRef.current.clientWidth || 900,
        height: 320,
        layout: { background: { type: ColorType.Solid, color: '#fff' }, textColor: 'rgba(0,0,0,0.55)' },
        grid: { vertLines: { color: '#f0f0f0' }, horzLines: { color: '#f0f0f0' } },
        crosshair: { mode: 0 },
        timeScale: { borderColor: '#e0e0e0', timeVisible: true },
        leftPriceScale: { visible: true, borderColor: '#e0e0e0' },
        rightPriceScale: { borderColor: '#e0e0e0' },
      })
      chartApi.current = chart

      const navSeries = chart.addSeries(LineSeries, {
        color: '#1677ff', lineWidth: 2,
        priceScaleId: 'left',
        priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(4) },
      }) as any
      navSeries.setData(navData)

      const posSeries = chart.addSeries(HistogramSeries, {
        color: 'rgba(250,140,22,0.35)',
        priceScaleId: 'right',
        priceFormat: { type: 'custom', formatter: (v: number) => v.toFixed(1) + '%' },
      }) as any
      posSeries.setData(posData)

      chart.timeScale().fitContent()

      const handleResize = () => {
        if (chartRef.current) chart.applyOptions({ width: chartRef.current.clientWidth || 900 })
      }
      window.addEventListener('resize', handleResize)

      return () => {
        window.removeEventListener('resize', handleResize)
        try { chart.remove() } catch {}
        chartApi.current = null
      }
    } catch (e) { console.error('Account chart error:', e) }
  }, [navData, posData])

  const handleAdd = useCallback(async (values: { trade_date: string; account_asset: number; position_amount: number; daily_pnl: number }) => {
    const id = `acc-${Date.now()}`
    await supabase.from('account_daily').insert({
      id,
      ...values,
      user_id: user.id,
      created_at: new Date().toISOString(),
    })
    message.success('已添加')
    setPage(1)
    onLoad()
  }, [user.id, onLoad])

  const handleEdit = useCallback(async (values: { trade_date: string; account_asset: number; position_amount: number; daily_pnl: number }) => {
    if (!editing) return
    await supabase.from('account_daily').update({
      account_asset: values.account_asset,
      position_amount: values.position_amount,
      daily_pnl: values.daily_pnl,
    }).eq('id', editing.id)
    message.success('已更新')
    setEditing(null)
    onLoad()
  }, [editing, onLoad])

  const handleDelete = useCallback(async (id: string) => {
    await supabase.from('account_daily').delete().eq('id', id)
    message.success('已删除')
    onLoad()
  }, [onLoad])

  return (
    <div style={{ padding: '8px 0' }}>
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.65)' }}>
            账户净值曲线（初始本金 ¥{INITIAL_CAPITAL.toLocaleString()}）
          </h3>
          <div style={{ display: 'flex', gap: 16, fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>
            <span><span style={{ display: 'inline-block', width: 12, height: 3, background: '#1677ff', borderRadius: 1, marginRight: 4, verticalAlign: 'middle' }} />净值（左轴）</span>
            <span><span style={{ display: 'inline-block', width: 12, height: 12, background: 'rgba(250,140,22,0.35)', borderRadius: 1, marginRight: 4, verticalAlign: 'middle' }} />持仓比例%（右轴）</span>
          </div>
        </div>
        <div ref={chartRef} style={{ width: '100%' }} />
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 14, color: 'rgba(0,0,0,0.65)' }}>每日记录（共 {records.length} 条）</h3>
        <Button type="primary" size="small" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>新增记录</Button>
      </div>

      <div className="trade-table-wrap">
        <table className="trade-table" style={{ minWidth: 1200 }}>
          <thead>
            <tr>
              <th>交易日期</th>
              <th>账户资产</th>
              <th>持仓金额</th>
              <th>仓位比例</th>
              <th>当日盈亏金额</th>
              <th>当日盈亏比例</th>
              <th>累计收益率</th>
              <th>累计盈利</th>
              <th>告警状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {pageRecords.map((r) => {
              const prevIdx = sortedRecords.findIndex(s => s.id === r.id)
              const prevRecord = prevIdx < sortedRecords.length - 1 ? sortedRecords[prevIdx + 1] : null
              const prevAsset = prevRecord ? prevRecord.account_asset : INITIAL_CAPITAL
              const posRatio = r.account_asset > 0 ? r.position_amount / r.account_asset : 0
              const pnlRatio = prevAsset > 0 ? r.daily_pnl / prevAsset : 0
              const cumReturn = r.account_asset / INITIAL_CAPITAL - 1
              const cumPnl = r.account_asset - INITIAL_CAPITAL
              const alarm = alarmMap.get(r.id) || { level: 'green' as const, reason: '' }

              return (
                <tr key={r.id}>
                  <td>{r.trade_date}</td>
                  <td className="pnl-neutral">{fmt(r.account_asset, 2)}</td>
                  <td className="pnl-neutral">{fmt(r.position_amount, 2)}</td>
                  <td className="pnl-neutral">{pct(posRatio, 2)}</td>
                  <td className={r.daily_pnl >= 0 ? 'pnl-profit' : 'pnl-loss'}>
                    {r.daily_pnl >= 0 ? '+' : ''}{fmt(r.daily_pnl, 2)}
                  </td>
                  <td className={pnlRatio >= 0 ? 'pnl-profit' : 'pnl-loss'}>
                    {pnlRatio >= 0 ? '+' : ''}{pct(pnlRatio, 2)}
                  </td>
                  <td className={cumReturn >= 0 ? 'pnl-profit' : 'pnl-loss'}>
                    {cumReturn >= 0 ? '+' : ''}{pct(cumReturn, 2)}
                  </td>
                  <td className={cumPnl >= 0 ? 'pnl-profit' : 'pnl-loss'}>
                    {cumPnl >= 0 ? '+' : ''}{fmt(cumPnl, 2)}
                  </td>
                  <td><AlarmDot level={alarm.level} reason={alarm.reason} /></td>
                  <td>
                    <span style={{ display: 'flex', gap: 8 }}>
                      <Button type="link" size="small" icon={<EditOutlined />}
                        onClick={() => { setEditing(r); setModalOpen(true) }} />
                      <Popconfirm title="确定删除？" onConfirm={() => handleDelete(r.id)} okText="确定" cancelText="取消">
                        <Button type="link" size="small" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </span>
                  </td>
                </tr>
              )
            })}
            {pageRecords.length === 0 && (
              <tr><td colSpan={10} style={{ textAlign: 'center', color: 'rgba(0,0,0,0.35)', padding: 32 }}>暂无账户数据，点击"新增记录"开始</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="pagination">
          <span>第 {page}/{totalPages} 页</span>
          <Button size="small" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>‹</Button>
          {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
            const start = Math.max(1, Math.min(page - 3, totalPages - 6))
            const p = start + i
            if (p > totalPages) return null
            return <Button key={p} size="small" type={p === page ? 'primary' : 'default'} onClick={() => setPage(p)}>{p}</Button>
          })}
          <Button size="small" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>›</Button>
        </div>
      )}

      <AddAccountModal
        open={modalOpen}
        editing={editing}
        allRecords={records}
        onClose={() => { setModalOpen(false); setEditing(null) }}
        onSubmit={editing ? handleEdit : handleAdd}
      />
    </div>
  )
}
