-- Staging-only native Vitrine data. Apply to the existing migration D1 database.
CREATE TABLE IF NOT EXISTS vitrine_brand_settings (
  owner_id TEXT PRIMARY KEY,
  brand_name TEXT NOT NULL DEFAULT 'Minha Revenda' CHECK(length(brand_name) BETWEEN 1 AND 100),
  logo_url TEXT,
  whatsapp TEXT,
  primary_color TEXT NOT NULL DEFAULT '#2563eb' CHECK(primary_color GLOB '#[0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F][0-9a-fA-F]'),
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS vitrine_ai_daily_quota (
  owner_id TEXT NOT NULL,
  quota_day TEXT NOT NULL,
  used_count INTEGER NOT NULL DEFAULT 0 CHECK(used_count BETWEEN 0 AND 5),
  PRIMARY KEY(owner_id, quota_day)
);
CREATE TABLE IF NOT EXISTS vitrine_generations (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
  template TEXT NOT NULL CHECK(template IN ('four','featured','series','grid')),
  format TEXT NOT NULL CHECK(format IN ('feed','story','landscape')),
  title TEXT NOT NULL CHECK(length(title)<=140),
  items_json TEXT NOT NULL CHECK(length(items_json)<=6000),
  caption TEXT NOT NULL CHECK(length(caption)<=1000),
  storage_key TEXT NOT NULL UNIQUE,
  bytes INTEGER NOT NULL CHECK(bytes BETWEEN 8 AND 12582912),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS vitrine_generations_owner_created ON vitrine_generations(owner_id, created_at DESC);
