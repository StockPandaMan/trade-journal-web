import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('请配置 VITE_SUPABASE_URL 和 VITE_SUPABASE_ANON_KEY 环境变量（.env 文件）')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
