-- Radar Inteligente DNS: source catalog metadata ONLY.
-- These rows do not establish authorized API access or enable ingestion.
-- Every provider starts disabled. Commercial usage/attribution must be
-- reviewed before entering approved rights and supplying credentials in
-- Cloudflare Secrets; vendor names remain admin-only.
INSERT OR IGNORE INTO radar_sources
 (id,source_label,homepage,feed_url,feed_format,usage_rights,approved,enabled,created_ms,modified_ms)
VALUES
 ('candidate-ancine','ANCINE',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-ooni','OONI',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-globalping','Globalping',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-ripe-atlas','RIPE Atlas',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-cloudflare','Cloudflare',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-diario-oficial','Diário Oficial da União',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-lumen','Lumen Database',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-google-transparency','Google Transparency Report',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000),
 ('candidate-censored-planet','Censored Planet',NULL,NULL,'not_configured','review_required',0,0,unixepoch('now')*1000,unixepoch('now')*1000);
