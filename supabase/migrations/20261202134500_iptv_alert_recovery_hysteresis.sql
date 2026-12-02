-- Preserve incident history; track the first healthy observation separately.
ALTER TABLE public.iptv_alert_state
  ADD COLUMN IF NOT EXISTS recovery_since_at timestamptz;
