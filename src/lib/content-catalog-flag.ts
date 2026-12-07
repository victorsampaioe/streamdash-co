/**
 * Content catalog (films, series, channels and their history) is switched off
 * to cut database load and hosting cost. Server syncs only run the light
 * "counts" probe, the catalog pages redirect to the dashboard and the Telegram
 * catalog search answers that the feature is off. Stored data is kept.
 */
export const CONTENT_CATALOG_ENABLED = false;
