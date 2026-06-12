import { useState, useEffect } from 'react'
import { Modal, Input, Button, Space, message, Popconfirm } from 'antd'
import { PlusOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons'
import { supabase } from '@renderer/lib/supabase'

interface Props {
  open: boolean
  user: { id: string }
  onClose: () => void
}

const DEFAULT_ARCHES = ['突破回踩均线', '突破回踩区间上沿', '区间底部']

export default function SettingsModal({ open, user, onClose }: Props) {
  const [arches, setArches] = useState<string[]>([])
  const [newArch, setNewArch] = useState('')
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const [loading, setLoading] = useState(true)

  // 从 Supabase 加载已有配置
  useEffect(() => {
    if (!open) return
    setLoading(true)
    ;(async () => {
      try {
        const res = await supabase
          .from('settings')
          .select('value')
          .eq('key', 'entry_arches')
          .eq('user_id', user.id)
          .single()
        if (res.data?.value) {
          try {
            setArches(JSON.parse(res.data.value))
          } catch {
            setArches(DEFAULT_ARCHES)
          }
        } else {
          setArches(DEFAULT_ARCHES)
        }
      } catch {
        setArches(DEFAULT_ARCHES)
      } finally {
        setLoading(false)
      }
    })()
  }, [open, user.id])

  // 保存到 Supabase (upsert)
  const save = async (newArches: string[]) => {
    const value = JSON.stringify(newArches)
    const { data: existing } = await supabase
      .from('settings')
      .select('id')
      .eq('key', 'entry_arches')
      .eq('user_id', user.id)
      .single()

    if (existing) {
      await supabase
        .from('settings')
        .update({ value, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
    } else {
      await supabase
        .from('settings')
        .insert({ key: 'entry_arches', value, user_id: user.id, updated_at: new Date().toISOString() })
    }
    setArches(newArches)
  }

  const handleAdd = async () => {
    if (!newArch.trim()) return
    if (arches.includes(newArch.trim())) {
      message.warning('该架构已存在')
      return
    }
    const updated = [...arches, newArch.trim()]
    await save(updated)
    setNewArch('')
  }

  const handleStartEdit = (index: number) => {
    setEditingIndex(index)
    setEditingValue(arches[index])
  }

  const handleSaveEdit = async () => {
    if (editingIndex === null || !editingValue.trim()) return
    const updated = [...arches]
    updated[editingIndex] = editingValue.trim()
    await save(updated)
    setEditingIndex(null)
    setEditingValue('')
  }

  const handleDelete = async (index: number) => {
    const updated = arches.filter((_, i) => i !== index)
    await save(updated)
  }

  const handleReset = async () => {
    await save(DEFAULT_ARCHES)
    message.success('已恢复默认')
  }

  return (
    <Modal
      open={open}
      title="设置"
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={520}
    >
      <div style={{ padding: '8px 0' }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12, color: 'rgba(0,0,0,0.88)' }}>
          入场架构选项
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 20, color: 'rgba(0,0,0,0.35)' }}>加载中...</div>
        ) : (
          <div style={{ display: 'grid', gap: 8, marginBottom: 16 }}>
            {arches.map((arch, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 8,
                padding: '6px 12px', background: '#fafafa', borderRadius: 6,
              }}>
                <span style={{ flex: 1, fontSize: 13, color: 'rgba(0,0,0,0.75)' }}>
                  {arch}
                </span>
                <Button
                  size="small" type="text" icon={<EditOutlined />}
                  onClick={() => handleStartEdit(i)}
                  disabled={editingIndex !== null}
                />
                <Popconfirm
                  title="确定删除？"
                  onConfirm={() => handleDelete(i)}
                  disabled={arches.length <= 1}
                >
                  <Button
                    size="small" type="text" danger icon={<DeleteOutlined />}
                    disabled={arches.length <= 1 || editingIndex !== null}
                  />
                </Popconfirm>
              </div>
            ))}

            {editingIndex !== null && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Input
                  size="small"
                  value={editingValue}
                  onChange={e => setEditingValue(e.target.value)}
                  onPressEnter={handleSaveEdit}
                  autoFocus
                  style={{ flex: 1 }}
                />
                <Button size="small" type="primary" onClick={handleSaveEdit}>保存</Button>
                <Button size="small" onClick={() => { setEditingIndex(null); setEditingValue('') }}>取消</Button>
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <Input
            size="small"
            placeholder="输入新架构名称"
            value={newArch}
            onChange={e => setNewArch(e.target.value)}
            onPressEnter={handleAdd}
            style={{ flex: 1 }}
          />
          <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={handleAdd}>
            添加
          </Button>
        </div>

        <div style={{ textAlign: 'right', borderTop: '1px solid #f0f0f0', paddingTop: 12 }}>
          <Space>
            <Button size="small" onClick={handleReset}>恢复默认</Button>
            <Button size="small" type="primary" onClick={onClose}>完成</Button>
          </Space>
        </div>
      </div>
    </Modal>
  )
}
