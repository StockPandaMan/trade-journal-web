import { useState, useEffect, useCallback, useRef } from 'react'
import { Button, ConfigProvider, message } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { SettingOutlined } from '@ant-design/icons'
import { supabase } from '@renderer/lib/supabase'
import { useAuth } from '@renderer/lib/AuthContext'
import type { Target, Trade, AccountDaily } from '@renderer/types'
import { calcTargetSummary } from '@renderer/hooks/useTradeCalc'
import LoginPage from './components/LoginPage'
import TargetRow from './components/TargetRow'
import AddTargetModal from './components/AddTargetModal'
import AddTradeModal from './components/AddTradeModal'
import RemarkModal from './components/RemarkModal'
import SettingsModal from './components/SettingsModal'
import TradeDetailModal from './components/TradeDetailModal'
import AccountPage from './components/AccountPage'
import ErrorBoundary from './components/ErrorBoundary'

const PAGE_SIZE = 20
const PRICE_REFRESH_INTERVAL = 15000

// 东方财富 push2 API 获取实时行情
async function fetchPrices(codes: string[]): Promise<Record<string, { price: number; changePct: number; marketCap: number | null }>> {
  if (codes.length === 0) return {}
  const secids = codes.map(c => {
    if (c.startsWith('6')) return `1.${c}`
    return `0.${c}`
  })
  const params = `fltt=2&invt=2&fields=f2,f3,f12,f14,f20&secids=${secids.join(',')}`

  // 走本地 Vite proxy（dev）或 Vercel rewrite（prod），避免 CORS
  const url = `/api/stock?${params}`
  const res = await fetch(url)
  const data = await res.json()
  const map: Record<string, { price: number; changePct: number; marketCap: number | null }> = {}
  if (data?.data?.diff) {
    for (const row of data.data.diff) {
      if (row.f2 != null) {
        map[row.f12] = { price: row.f2, changePct: row.f3 ?? 0, marketCap: row.f20 ?? null }
      }
    }
  }
  return map
}

export default function App() {
  const { user, loading: authLoading, signOut } = useAuth()

  if (authLoading) return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>加载中...</div>
  if (!user) return <LoginPage />

  return (
    <ConfigProvider locale={zhCN}>
      <AppContent user={user} onSignOut={signOut} />
    </ConfigProvider>
  )
}

function AppContent({ user, onSignOut }: { user: any; onSignOut: () => void }) {
  const [targets, setTargets] = useState<Target[]>([])
  const [tradesMap, setTradesMap] = useState<Record<string, Trade[]>>({})
  const [prices, setPrices] = useState<Record<string, { price: number; changePct: number; marketCap: number | null }>>({})
  const [page, setPage] = useState(1)
  const [filterStatus, setFilterStatus] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'trades' | 'account'>('trades')
  const [accountRecords, setAccountRecords] = useState<AccountDaily[]>([])
  const [priceLoading, setPriceLoading] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [arches, _setArches] = useState<string[]>(['突破回踩均线', '突破回踩区间上沿', '区间底部'])
  const [targetModalOpen, setTargetModalOpen] = useState(false)
  const [tradeModalOpen, setTradeModalOpen] = useState(false)
  const [remarkModalOpen, setRemarkModalOpen] = useState(false)
  const [currentTargetId, setCurrentTargetId] = useState('')
  const [currentTargetCode, setCurrentTargetCode] = useState('')
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null)
  const [editingTradeForModal, setEditingTradeForModal] = useState<Trade | null>(null)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [detailTarget, setDetailTarget] = useState<Target | null>(null)
  const priceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // 加载标的和交易记录
  const loadTargets = useCallback(async () => {
    const { data } = await supabase.from('targets').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
    const list = (data || []) as Target[]
    setTargets(list)
    const map: Record<string, Trade[]> = {}
    await Promise.all(list.map(async t => {
      const { data: trades } = await supabase.from('trades').select('*').eq('target_id', t.id).order('trade_date', { ascending: true })
      map[t.id] = (trades || []).map(tr => ({
        ...tr,
        exit_links: tr.exit_links ? JSON.parse(tr.exit_links as string) : null,
      })) as Trade[]
    }))
    setTradesMap(map)
    return list
  }, [user.id])

  const loadTrades = useCallback(async (targetId: string) => {
    const { data } = await supabase.from('trades').select('*').eq('target_id', targetId).order('trade_date', { ascending: true })
    setTradesMap(m => ({
      ...m, [targetId]: (data || []).map(tr => ({
        ...tr,
        exit_links: tr.exit_links ? JSON.parse(tr.exit_links as string) : null,
      })) as Trade[]
    }))
  }, [])

  // 加载账户数据
  const loadAccountData = useCallback(async () => {
    const { data } = await supabase.from('account_daily').select('*').eq('user_id', user.id).order('trade_date', { ascending: true })
    setAccountRecords((data || []) as AccountDaily[])
  }, [user.id])

  // 批量拉取股价
  const refreshPrices = useCallback(async (targetList: Target[]) => {
    const active = targetList.filter(t => (t.status === 'hold' || t.status === 'track') && t.code)
    if (active.length === 0) return
    setPriceLoading(true)
    try {
      const map = await fetchPrices(active.map(t => t.code))
      setPrices(m => ({ ...m, ...map }))
    } finally { setPriceLoading(false) }
  }, [])

  // 定时刷新
  useEffect(() => {
    if (priceTimerRef.current) clearInterval(priceTimerRef.current)
    priceTimerRef.current = setInterval(() => refreshPrices(targets), PRICE_REFRESH_INTERVAL)
    return () => { if (priceTimerRef.current) clearInterval(priceTimerRef.current) }
  }, [refreshPrices, targets])

  // 初始加载
  useEffect(() => {
    loadTargets().then(list => refreshPrices(list))
    loadAccountData()
  }, [])

  // 生成交易编号
  const genTradeNo = useCallback(async () => {
    const { data } = await supabase.from('targets').select('trade_no').eq('user_id', user.id)
      .order('trade_no', { ascending: false }).limit(1)
    const maxNo = data?.[0]?.trade_no
    if (maxNo) {
      const num = parseInt(maxNo.replace('T', ''), 10)
      return `T${String(num + 1).padStart(3, '0')}`
    }
    return 'T001'
  }, [user.id])

  // 添加标的
  const handleAddTarget = useCallback(async (name: string, code: string, status: string) => {
    const no = await genTradeNo()
    const id = `${no}-${Date.now()}`
    await supabase.from('targets').insert({
      id, trade_no: no, name, code, status, expected_market_cap: null,
      user_id: user.id, created_at: new Date().toISOString(),
    })
    setTargetModalOpen(false)
    loadTargets().then(list => refreshPrices(list))
  }, [genTradeNo, loadTargets, refreshPrices, user.id])

  // 删除标的
  const handleDeleteTarget = useCallback(async (id: string) => {
    await supabase.from('trades').delete().eq('target_id', id)
    await supabase.from('targets').delete().eq('id', id)
    message.success('已删除')
    loadTargets().then(list => refreshPrices(list))
  }, [loadTargets, refreshPrices])

  // 更新标的状态
  const handleUpdateTargetStatus = useCallback(async (id: string, status: string) => {
    await supabase.from('targets').update({ status }).eq('id', id)
    loadTargets().then(list => refreshPrices(list))
  }, [loadTargets, refreshPrices])

  // 更新标的字段
  const handleUpdateTarget = useCallback(async (id: string, field: string, value: unknown) => {
    await supabase.from('targets').update({ [field]: value }).eq('id', id)
    loadTargets()
  }, [loadTargets])

  // 打开交易弹窗
  const openTradeForTarget = useCallback((t: Target) => {
    setCurrentTargetId(t.id)
    setCurrentTargetCode(t.code)
    setEditingTradeForModal(null)
    setTradeModalOpen(true)
  }, [])

  // 编辑交易
  const handleEditTrade = useCallback((tid: string, trade: Trade) => {
    setCurrentTargetId(tid)
    setCurrentTargetCode(targets.find(tg => tg.id === tid)?.code ?? '')
    setEditingTradeForModal(trade)
    setTradeModalOpen(true)
  }, [targets])

  // 添加交易记录
  const handleAddTrade = useCallback(async (targetId: string, values: any, arch: string) => {
    const id = `${targets.find(t => t.id === targetId)?.code || 'UNKNOWN'}-${Date.now()}`
    await supabase.from('trades').insert({
      id, target_id: targetId, ...values, trade_arch: arch,
      user_id: user.id, created_at: new Date().toISOString(),
    })
    message.success('已添加')
    await loadTrades(targetId)
    await loadTargets()
  }, [loadTrades, loadTargets, targets, user.id])

  // 更新交易
  const handleUpdateTrade = useCallback(async (tid: string, tradeId: string, field: string, value: unknown) => {
    await supabase.from('trades').update({ [field]: value }).eq('id', tradeId)
    loadTrades(tid)
  }, [loadTrades])

  // 删除交易
  const handleDeleteTrade = useCallback(async (tid: string, tradeId: string) => {
    await supabase.from('trades').delete().eq('id', tradeId)
    message.success('已删除')
    loadTrades(tid)
    loadTargets()
  }, [loadTrades, loadTargets])

  const handleViewDetail = useCallback((t: Target) => {
    setDetailTarget(t)
    setDetailModalOpen(true)
  }, [])

  const handleFilter = (status: string | null) => {
    setFilterStatus(status)
    setPage(1)
  }

  // 分页
  const filtered = filterStatus ? targets.filter(t => t.status === filterStatus) : targets
  const total = filtered.length
  const pages = Math.ceil(total / PAGE_SIZE)
  const pageTargets = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  return (
    <div className="app-shell">
      <div className="app-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>StockBuddy</h1>
          {activeTab === 'trades' && (
            <>
              <span className="subtitle">共 {total} 个标的</span>
              {priceLoading && <span className="price-refresh-hint">⏳ 刷新行情中...</span>}
            </>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="tab-bar">
            <button className={`tab-item ${activeTab === 'trades' ? 'active' : ''}`} onClick={() => setActiveTab('trades')}>交易记录</button>
            <button className={`tab-item ${activeTab === 'account' ? 'active' : ''}`} onClick={() => setActiveTab('account')}>账户数据</button>
          </div>
          <Button size="small" onClick={onSignOut}>退出</Button>
        </div>
      </div>

      {/* 交易记录 Tab */}
      {activeTab === 'trades' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div className="filter-tabs">
                <button className={`filter-tab ${filterStatus === null ? 'active' : ''}`} onClick={() => handleFilter(null)}>全部</button>
                <button className={`filter-tab hold ${filterStatus === 'hold' ? 'active' : ''}`} onClick={() => handleFilter('hold')}>持仓</button>
                <button className={`filter-tab track ${filterStatus === 'track' ? 'active' : ''}`} onClick={() => handleFilter('track')}>跟踪</button>
                <button className={`filter-tab profit ${filterStatus === 'profit' ? 'active' : ''}`} onClick={() => handleFilter('profit')}>止盈</button>
                <button className={`filter-tab loss ${filterStatus === 'loss' ? 'active' : ''}`} onClick={() => handleFilter('loss')}>止损</button>
              </div>
              <Button type="primary" size="small" onClick={() => setTargetModalOpen(true)}>+ 新建交易标的</Button>
            </div>
            <Button icon={<SettingOutlined />} size="small" onClick={() => setSettingsOpen(true)} />
          </div>

          {pageTargets.map(t => {
            const trades = tradesMap[t.id] || []
            const isActive = t.status === 'hold' || t.status === 'track'
            const currentPrice = isActive ? (prices[t.code]?.price ?? null) : null
            const summary = calcTargetSummary(t, trades, currentPrice)
            const priceData = prices[t.code]
            summary.currentPrice = isActive ? (priceData?.price ?? null) : null
            summary.currentChangePct = isActive ? (priceData?.changePct ?? null) : null
            summary.currentMarketCap = isActive ? (priceData?.marketCap ?? null) : null

            return (
              <ErrorBoundary key={`${filterStatus ?? 'all'}-${t.id}`}>
                <TargetRow
                  key={t.id}
                  target={t}
                  summary={summary}
                  trades={trades}
                  arches={arches}
                  onToggle={() => loadTrades(t.id)}
                  onAddTrade={() => openTradeForTarget(t)}
                  onViewDetail={() => handleViewDetail(t)}
                  onUpdateTrade={handleUpdateTrade}
                  onDeleteTrade={handleDeleteTrade}
                  onEditTrade={handleEditTrade}
                  onOpenRemark={(tid, trade) => { setCurrentTargetId(tid); setEditingTrade(trade); setRemarkModalOpen(true) }}
                  onUpdateTarget={handleUpdateTarget}
                  onDeleteTarget={handleDeleteTarget}
                  onUpdateStatus={handleUpdateTargetStatus}
                />
              </ErrorBoundary>
            )
          })}

          {pages > 1 && (
            <div className="pagination">
              <span>第 {page}/{pages} 页，共 {total} 条</span>
              <Button size="small" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>‹</Button>
              {Array.from({ length: pages }, (_, i) => i + 1).map(p => (
                <Button key={p} size="small" type={p === page ? 'primary' : 'default'} onClick={() => setPage(p)}>{p}</Button>
              ))}
              <Button size="small" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>›</Button>
            </div>
          )}

          <AddTargetModal open={targetModalOpen} onClose={() => setTargetModalOpen(false)} onSubmit={handleAddTarget} />
          <AddTradeModal
            open={tradeModalOpen} targetCode={currentTargetCode} arches={arches}
            editingTrade={editingTradeForModal}
            onClose={() => { setTradeModalOpen(false); setCurrentTargetId(''); setEditingTradeForModal(null) }}
            onSubmit={(v) => handleAddTrade(currentTargetId, v, v.trade_arch as string)}
          />
          <RemarkModal
            open={remarkModalOpen} trade={editingTrade}
            onClose={() => { setRemarkModalOpen(false); setEditingTrade(null) }}
            onSave={async ({ rating, remark }: { rating: number; remark: string }) => {
              if (editingTrade) {
                await supabase.from('trades').update({ remark, rating }).eq('id', editingTrade.id)
                await loadTrades(currentTargetId)
                setRemarkModalOpen(false)
                setEditingTrade(null)
              }
            }}
          />
          <SettingsModal open={settingsOpen} user={user} onClose={() => setSettingsOpen(false)} />
          <TradeDetailModal
            open={detailModalOpen}
            target={detailTarget!}
            trades={detailTarget ? (tradesMap[detailTarget.id] || []) : []}
            onClose={() => { setDetailModalOpen(false); setDetailTarget(null) }}
          />
        </>
      )}

      {/* 账户数据 Tab */}
      {activeTab === 'account' && (
        <AccountPage records={accountRecords} user={user} onLoad={loadAccountData} />
      )}
    </div>
  )
}
