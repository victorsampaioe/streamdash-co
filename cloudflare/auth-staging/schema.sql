-- Stream Monitor Auth STAGING (D1). Separate from mirrored metadata tables.
CREATE TABLE IF NOT EXISTS auth_users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT, source TEXT NOT NULL DEFAULT 'local', parent_id TEXT, disabled INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS auth_user_roles (user_id TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','moderator','reseller','sub_reseller','customer','user')), PRIMARY KEY (user_id, role));
CREATE TABLE IF NOT EXISTS auth_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, family TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, rotated INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS auth_sessions_family ON auth_sessions(family);
CREATE TABLE IF NOT EXISTS auth_login_failures (email TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS auth_login_failures_email ON auth_login_failures(email, at);
CREATE TABLE IF NOT EXISTS auth_recovery_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);

-- Recovery delivery limits are independent of login lockouts.
CREATE TABLE IF NOT EXISTS auth_recovery_attempts(bucket_key TEXT NOT NULL, window_ms INTEGER NOT NULL, attempts INTEGER NOT NULL CHECK(attempts>0), PRIMARY KEY(bucket_key,window_ms));
CREATE INDEX IF NOT EXISTS auth_recovery_attempts_window ON auth_recovery_attempts(window_ms);

-- Verified signup only in a dedicated isolated test database, never a production account import.
CREATE TABLE IF NOT EXISTS auth_signup_tokens(id TEXT PRIMARY KEY,email TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER);
CREATE INDEX IF NOT EXISTS auth_signup_email ON auth_signup_tokens(email);

-- Native customer profile; isolated until subscription and account APIs are migrated.
CREATE TABLE IF NOT EXISTS auth_profiles (user_id TEXT PRIMARY KEY REFERENCES auth_users(id) ON DELETE CASCADE, username TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at INTEGER NOT NULL, credits INTEGER NOT NULL DEFAULT 0 CHECK(credits>=0));
