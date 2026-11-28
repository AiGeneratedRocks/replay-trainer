// Cloud store used to link the phone and the MacBook (a free Turso database, one small key/value table).
// Tests can inject window.RT_CLOUD_OVERRIDE before this file loads. An empty token = local-only mode.
window.RT_CLOUD = window.RT_CLOUD_OVERRIDE || {
  url: 'https://replay-trainer-bigboss4life.aws-us-west-2.turso.io',
  token: '',
  profile: 'caleb',
};
