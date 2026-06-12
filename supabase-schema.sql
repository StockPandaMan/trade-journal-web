-- StockBuddy Supabase Schema
-- 在 Supabase SQL Editor 中运行此文件

-- 1. targets 表
CREATE TABLE IF NOT EXISTS targets (
  id TEXT PRIMARY KEY,
  trade_no TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'hold',
  expected_market_cap REAL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. trades 表
CREATE TABLE IF NOT EXISTS trades (
  id TEXT PRIMARY KEY,
  target_id TEXT NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
  trade_date TEXT NOT NULL,
  trade_type TEXT NOT NULL,
  trade_arch TEXT NOT NULL,
  trade_price REAL NOT NULL,
  trade_shares REAL NOT NULL,
  remaining_shares REAL,
  stop_price REAL,
  target_price REAL,
  exit_links TEXT,
  remark TEXT DEFAULT '',
  rating INTEGER DEFAULT 0,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. settings 表
CREATE TABLE IF NOT EXISTS settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  UNIQUE(key, user_id)
);

-- 4. account_daily 表
CREATE TABLE IF NOT EXISTS account_daily (
  id TEXT PRIMARY KEY,
  trade_date TEXT NOT NULL,
  account_asset REAL NOT NULL,
  position_amount REAL NOT NULL,
  daily_pnl REAL NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, trade_date)
);

-- ============= RLS Policies =============

-- 启用 RLS
ALTER TABLE targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE account_daily ENABLE ROW LEVEL SECURITY;

-- targets: 只能看自己的
CREATE POLICY "Users can view own targets" ON targets
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own targets" ON targets
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own targets" ON targets
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own targets" ON targets
  FOR DELETE USING (auth.uid() = user_id);

-- trades: 只能看自己的
CREATE POLICY "Users can view own trades" ON trades
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own trades" ON trades
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own trades" ON trades
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own trades" ON trades
  FOR DELETE USING (auth.uid() = user_id);

-- settings: 只能看自己的
CREATE POLICY "Users can view own settings" ON settings
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own settings" ON settings
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own settings" ON settings
  FOR UPDATE USING (auth.uid() = user_id);

-- account_daily: 只能看自己的
CREATE POLICY "Users can view own account" ON account_daily
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own account" ON account_daily
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own account" ON account_daily
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own account" ON account_daily
  FOR DELETE USING (auth.uid() = user_id);
