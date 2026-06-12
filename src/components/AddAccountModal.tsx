import { useState, useEffect } from 'react'
import { Modal, DatePicker, InputNumber, message } from 'antd'
import type { AccountDaily } from '@renderer/types'
import dayjs, { type Dayjs } from 'dayjs'

interface Props {
  open: boolean
  editing?: AccountDaily | null
  allRecords: AccountDaily[]
  onClose: () => void
  onSubmit: (values: { trade_date: string; account_asset: number; position_amount: number; daily_pnl: number }) => void
}

export default function AddAccountModal({ open, editing, allRecords, onClose, onSubmit }: Props) {
  const [date, setDate] = useState<Dayjs | null>(null)
  const [asset, setAsset] = useState<number | null>(null)
  const [position, setPosition] = useState<number | null>(null)
  const [pnl, setPnl] = useState<number | null>(null)
  const [pnlManual, setPnlManual] = useState(false)

  useEffect(() => {
    if (editing) {
      setDate(dayjs(editing.trade_date))
      setAsset(editing.account_asset)
      setPosition(editing.position_amount)
      setPnl(editing.daily_pnl)
      setPnlManual(true)
    } else {
      setDate(dayjs())
      setAsset(null)
      setPosition(null)
      setPnl(null)
      setPnlManual(false)
    }
  }, [editing, open])

  const prevAsset = (() => {
    if (!date) return null
    const dateStr = date.format('YYYY-MM-DD')
    const sorted = [...allRecords].sort((a, b) => a.trade_date.localeCompare(b.trade_date))
    let prev: AccountDaily | null = null
    for (const r of sorted) {
      if (r.trade_date >= dateStr) break
      prev = r
    }
    return prev ? prev.account_asset : null
  })()

  const autoPnl = (!pnlManual && asset != null && prevAsset != null) ? asset - prevAsset : null
  const displayPnl = pnlManual ? pnl : autoPnl

  const handleOk = () => {
    if (!date) { message.warning('请选择交易日期'); return }
    if (asset == null) { message.warning('请输入账户资产'); return }
    if (position == null) { message.warning('请输入持仓金额'); return }
    const finalPnl = pnlManual ? (pnl ?? 0) : (autoPnl ?? 0)
    onSubmit({
      trade_date: date.format('YYYY-MM-DD'),
      account_asset: asset,
      position_amount: position,
      daily_pnl: finalPnl,
    })
    onClose()
  }

  return (
    <Modal open={open} title={editing ? '编辑账户数据' : '新增账户数据'} onCancel={onClose} onOk={handleOk}
      okText="保存" cancelText="取消" destroyOnClose>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 100, color: 'rgba(0,0,0,0.65)' }}>交易日期</span>
          <DatePicker
            value={date}
            onChange={setDate}
            style={{ width: 200 }}
            disabled={!!editing}
            disabledDate={(d) => d.day() === 0 || d.day() === 6}
            allowClear={false}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 100, color: 'rgba(0,0,0,0.65)' }}>账户资产</span>
          <InputNumber
            value={asset}
            onChange={v => setAsset(v)}
            precision={2}
            min={0}
            style={{ width: 200 }}
            placeholder="元"
            addonAfter="元"
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 100, color: 'rgba(0,0,0,0.65)' }}>持仓金额</span>
          <InputNumber
            value={position}
            onChange={v => setPosition(v)}
            precision={2}
            min={0}
            style={{ width: 200 }}
            placeholder="元"
            addonAfter="元"
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 100, color: 'rgba(0,0,0,0.65)' }}>当日盈亏金额</span>
          <InputNumber
            value={displayPnl}
            onChange={v => { setPnl(v); setPnlManual(true) }}
            precision={2}
            style={{ width: 200 }}
            placeholder="留空自动计算"
            addonAfter="元"
          />
        </div>
      </div>
    </Modal>
  )
}
