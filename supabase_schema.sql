-- CA AI Database Schema for Supabase
-- Run this in Supabase SQL Editor

-- Users table (CAs, Tax Consultants, Finance Professionals)
CREATE TABLE IF NOT EXISTS users (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  phone TEXT UNIQUE NOT NULL,
  name TEXT,
  profession TEXT,
  language TEXT DEFAULT 'en',
  onboarding_step INTEGER DEFAULT 1,
  is_active BOOLEAN DEFAULT true,
  subscription_plan TEXT DEFAULT 'solo',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- User topic preferences
CREATE TABLE IF NOT EXISTS user_topics (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  topic_name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Messages log
CREATE TABLE IF NOT EXISTS messages_log (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  message_type TEXT NOT NULL,
  content TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Compliance updates cache
CREATE TABLE IF NOT EXISTS compliance_cache (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  topic TEXT NOT NULL,
  title TEXT,
  summary TEXT,
  source_url TEXT,
  data JSONB,
  fetched_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(is_active);
CREATE INDEX IF NOT EXISTS idx_user_topics_user ON user_topics(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_user ON messages_log(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages_log(created_at);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
