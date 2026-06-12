import { useState, useEffect } from 'react'
import { Modal, Input, Select, DatePicker, message } from 'antd'
import dayjs from 'dayjs'
import type { Trade } from '@renderer/types'

interface Props {
  open: boolean
  targetCode: string
  arches: string[]
  editingTrade?: Trade | null
  onClose: () => void
  onSubmit: (values: Record<string, unknown>, tradeId?: string) => void
}

const TRADE_TYPES = [
  { label: '建仓', value: '建仓' },
  { label: '加仓', value: '加仓' },
  { label: '减仓', value: '减仓' },
  { label: '清仓', value: '清仓' },
]

const TYPE_BADGES: Record<string, { label: string; color: string; bg: string }> = {
  '建仓': { label: '建仓', color: '#1677ff', bg: '#e6f4ff' },
  '加仓': { label: '加仓', color: '#cf1322', bg: '#fff2f0' },
  '减仓': { label: '减仓', color: '#389e0d', bg: '#f6ffed' },
  '清仓': { label: '清仓', color: '#8c8c8c', bg: '#f5f5f5' },
}

export default function AddTradeModal({ open, targetCode, arches, editingTrade, onClose, onSubmit }: Props) {
  const isEdit = !!editingTrade

  const [date, setDate] = useState<dayjs.Dayjs | null>(dayjs())
  const [tradeType, setTradeType] = useState<'建仓'|'加仓'|'减仓'|'清仓'>('建仓')
  const [arch, setArch] = useState(arches[0] || '')
  const [price, setPrice] = useState('')
  const [shares, setShares] = useState('')
  const [stop, setStop] = useState('')
  const [target, setTarget] = useState('')

  const isEntry = tradeType === '建仓' || tradeType === '加仓'

  useEffect(() => {
    if (editingTrade && open) {
      setDate(editingTrade.trade_date ? dayjs(editingTrade.trade_date) : dayjs())
      setTradeType(editingTrade.trade_type)
      setArch(editingTrade.trade_arch)
      setPrice(String(editingTrade.trade_price))
      setShares(String(editingTrade.trade_shares))
      setStop(editingTrade.stop_price != null ? String(editingTrade.stop_price) : '')
      setTarget(editingTrade.target_price != null ? String(editingTrade.target_price) : '')
    } else if (!editingTrade && open) {
      setDate(dayjs()); setTradeType('建仓'); setArch(arches[0] || '')
      setPrice(''); setShares(''); setStop(''); setTarget('')
    }
  }, [editingTrade, open, arches])

  const handleOk = () => {
    if (!date || !price) {
      message.warning('请填写交易日期和交易价格')
      return
    }
    if (!isEdit && !shares) {
      message.warning('请填写交易股数')
      return
    }
    if (isEntry && !stop) {
      message.warning('请填写止损价格')
      return
    }
    const vals: Record<string, unknown> = {
      trade_date: date.format('YYYY-MM-DD'),
      trade_type: tradeType,
      trade_arch: arch,
      trade_price: parseFloat(price),
      stop_price: isEntry && stop ? parseFloat(stop) : null,
      target_price: isEntry && target ? parseFloat(target) : null,
    }
    if (!isEdit) {
      vals.trade_shares = parseFloat(shares)
    }
    onSubmit(vals, editingTrade?.id)
  }

  const badge = TYPE_BADGES[tradeType] ?? TYPE_BADGES['建仓']

  return (
    <Modal
      open={open}
      title={isEdit ? `编辑交易记录 — ${targetCode}` : `新建交易记录 — ${targetCode}`}
      onCancel={onClose} onOk={handleOk}
      okText={isEdit ? '保存' : '添加'} cancelText="取消"
      destroyOnClose width={520}
    >
      <div style={{ display: 'grid', gap: 12, padding: '12px 0' }}>

        {isEdit && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易类型</div>
              <span style={{
                display: 'inline-block', padding: '4px 14px', borderRadius: 12,
                fontSize: 13, fontWeight: 600, color: badge.color, background: badge.bg,
              }}>{badge.label}</span>
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易股数</div>
              <span style={{ fontSize: 15, fontWeight: 600, color: 'rgba(0,0,0,0.75)' }}>{editingTrade?.trade_shares ?? '-'}</span>
            </div>
          </div>
        )}

        {!isEdit && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易日期</div>
              <DatePicker value={date} onChange={setDate} style={{ width: '100%' }} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易类型</div>
              <Select value={tradeType} onChange={setTradeType} style={{ width: '100%' }} options={TRADE_TYPES} />
            </div>
          </div>
        )}

        {isEdit && (
          <div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易日期</div>
            <DatePicker value={date} onChange={setDate} style={{ width: '100%' }} />
          </div>
        )}

        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易架构</div>
          <Select value={arch} onChange={setArch} style={{ width: '100%' }}
            options={arches.map(a => ({ label: a, value: a }))} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易价格</div>
            <Input placeholder="0.000" value={price} onChange={e => setPrice(e.target.value)} suffix="元" />
          </div>
          {!isEdit && (
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>交易股数</div>
              <Input placeholder="0" value={shares} onChange={e => setShares(e.target.value)} suffix="股" />
            </div>
          )}
        </div>

        {isEntry && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>止损价格</div>
              <Input placeholder="0.000" value={stop} onChange={e => setStop(e.target.value)} suffix="元" />
            </div>
            <div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>目标价格</div>
              <Input placeholder="0.000" value={target} onChange={e => setTarget(e.target.value)} suffix="元" />
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
