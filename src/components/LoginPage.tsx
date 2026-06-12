import { useState } from 'react'
import { Button, Input, Card, message } from 'antd'
import { supabase } from '@renderer/lib/supabase'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')

  const handleSubmit = async () => {
    if (!email || !password) { message.warning('请输入邮箱和密码'); return }
    setLoading(true)
    try {
      if (mode === 'register') {
        const { error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        message.success('注册成功，请查看邮箱验证链接')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (e: any) {
      message.error(e.message || '操作失败')
    } finally { setLoading(false) }
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: '#f5f5f5' }}>
      <Card style={{ width: 380, boxShadow: '0 2px 12px rgba(0,0,0,0.1)' }}>
        <h2 style={{ textAlign: 'center', marginBottom: 24 }}>StockBuddy</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Input
            placeholder="邮箱"
            value={email}
            onChange={e => setEmail(e.target.value)}
            onPressEnter={handleSubmit}
          />
          <Input.Password
            placeholder="密码"
            value={password}
            onChange={e => setPassword(e.target.value)}
            onPressEnter={handleSubmit}
          />
          <Button type="primary" loading={loading} onClick={handleSubmit} block>
            {mode === 'login' ? '登录' : '注册'}
          </Button>
          <Button type="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? '没有账号？注册' : '已有账号？登录'}
          </Button>
        </div>
      </Card>
    </div>
  )
}
