import { useState } from 'react'
import { Modal, Input, Select, Button, message } from 'antd'

interface Props {
  open: boolean
  onClose: () => void
  onSubmit: (name: string, code: string, status: string) => void
}

export default function AddTargetModal({ open, onClose, onSubmit }: Props) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [status, setStatus] = useState<'hold'|'profit'|'loss'|'track'>('hold')
  const [syncing, setSyncing] = useState(false)

  const handleSyncName = async () => {
    if (!code.trim()) { message.warning('请先输入股票代码'); return }
    setSyncing(true)
    try {
      // 东方财富行情 API: 获取股票名称
      const secid = code.trim().startsWith('6') ? '1.' + code.trim() : '0.' + code.trim()
      const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?fltt=2&invt=2&fields=f2,f12,f14&secids=${secid}`
      const res = await fetch(url)
      const data = await res.json()
      if (data?.data?.diff && data.data.diff.length > 0) {
        const item = data.data.diff[0]
        if (item.f14) {
          setName(item.f14)
          message.success(`已同步: ${item.f14}`)
        } else {
          message.error('未找到该股票信息')
        }
      } else {
        message.error('未找到该股票信息')
      }
    } catch { message.error('同步失败，请检查网络')
    } finally { setSyncing(false) }
  }

  const handleOk = () => {
    if (!name.trim() || !code.trim()) { message.warning('请填写股票名称和代码'); return }
    onSubmit(name.trim(), code.trim(), status)
    setName(''); setCode(''); setStatus('hold')
  }

  return (
    <Modal open={open} title="新建交易标的" onCancel={onClose} onOk={handleOk} okText="创建" cancelText="取消" destroyOnClose>
      <div style={{ display: 'grid', gap: 12, padding: '12px 0' }}>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>股票代码</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input placeholder="如：600519" value={code} onChange={e => setCode(e.target.value)} style={{ flex: 1 }} />
            <Button type="primary" ghost loading={syncing} onClick={handleSyncName}>同步名称</Button>
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>股票名称</div>
          <Input placeholder="如：贵州茅台" value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginBottom: 4 }}>持仓状态</div>
          <Select value={status} onChange={setStatus} style={{ width: '100%' }} options={[
            { label: '持仓', value: 'hold' },
            { label: '跟踪', value: 'track' },
            { label: '止盈', value: 'profit' },
            { label: '止损', value: 'loss' },
          ]} />
        </div>
      </div>
    </Modal>
  )
}
