// Where the market data lives. Default: the static files next to the app (docs/data/), so GitHub Pages keeps working.
// Set base to an R2 / S3 / any static bucket URL ending in "/" to read a bigger multi-year archive from there
// (same layout: <base>index.json, <base>manifest.json, <base><SYM>/<YYYY-MM-DD>.json.gz). ?data=<url> overrides it for one visit.
// ONLINE_MODE stays false: the app never needs a server; the bucket is plain static files.
window.RT_DATA = window.RT_DATA_OVERRIDE || {
  ONLINE_MODE: false,
  DATA_BASE_URL: 'https://data.steadwellsupply.com/',
};
// Beta feedback button. Leave empty to download the report as JSON instead (no network).
// Discord: a channel webhook URL. Telegram: 'https://api.telegram.org/bot<TOKEN>/sendMessage' + TELEGRAM_CHAT_ID.
// Anything in this file is public on a static site, so use a throwaway webhook, never a personal token.
window.RT_FEEDBACK = window.RT_FEEDBACK_OVERRIDE || {
  FEEDBACK_WEBHOOK_URL: '',
  TELEGRAM_CHAT_ID: '',
};
