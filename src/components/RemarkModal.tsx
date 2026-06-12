import { useState, useEffect } from 'react'
import { Modal, Input, message } from 'antd'
import type { Trade } from '@renderer/types'
import StarRating from './StarRating'

interface Props {
  open: boolean
  trade: Trade | null
  onClose: () => void
  onSave: (data: { rating: number; remark: string }) => void
}

const REMARK_TITLES: Record<string, string> = {
  '建仓': '建仓理由',
  '加仓': '加仓理由',
  '减仓': '减仓理由',
  '清仓': '清仓理由',
}

export default function RemarkModal({ open, trade, onClose, onSave }: Props) {
  const [text, setText] = useState('')
  const [rating, setRating] = useState(0)

  useEffect(() => {
    if (trade) {
      setText(trade.remark || '')
      setRating(trade.rating ?? 0)
    } else {
      setText('')
      setRating(0)
    }
  }, [trade, open])

  const title = trade ? REMARK_TITLES[trade.trade_type] || '备注' : '备注'

  const handleOk = () => {
    onSave({ rating, remark: text })
    message.success('备注已保存')
  }

  return (
    <Modal open={open} title={`编辑${title}`} onCancel={onClose} onOk={handleOk}
      okText="保存" cancelText="取消" destroyOnClose>
      <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ color: 'rgba(0,0,0,0.65)' }}>评级：</span>
        <StarRating value={rating} onChange={setRating} size={28} />
        <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.35)', marginLeft: 4 }}>
          {rating === 0 ? '未评级' : `${rating} 星`}
        </span>
      </div>
      <div style={{ marginBottom: 6, color: 'rgba(0,0,0,0.65)', fontSize: 13 }}>
        {title}：
      </div>
      <Input.TextArea rows={5} placeholder={`请输入${title}...`} value={text} onChange={e => setText(e.target.value)} />
    </Modal>
  )
}
