// Cloud store used to link Caleb's devices (a free Turso database, one small key/value table).
// Visitors are LOCAL-ONLY by default: nothing is read from or written to the cloud.
// A device joins a cloud profile only by opening the site once with ?profile=<name> (saved on that device).
// ?profile=off turns it back off. Tests can inject window.RT_CLOUD_OVERRIDE before this file loads.
(function (root) {
  var CLOUD = {
    url: 'https://replay-trainer-bigboss4life.aws-us-west-2.turso.io',
    token: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTU5MTk4NTAsImlkIjoiMDFhMjIwMGItOTIwMS03ZmJjLTgyNjUtYjdkN2VlNDliMjUxIiwia2lkIjoiVzVITnpKdWhPMklfWUJhR1dxTzJlMDNJdElhRE9SR3JyQzF2ZG5FcWp1MCIsInJpZCI6ImJlZTI4YzNjLTE0MzgtNGRkMC05OTljLTFkYjk1ZjY1N2I3YSJ9.P95w_DzUjKGb8zthG7uzgbQzUppJN0deUaxZMlUdxC6Br2jWpNd2b_POeJPPWzMwwg8IpAJAzuyweSii4gK-Dg',
  };
  var KEY = 'rt.cloudProfile', OK = /^[A-Za-z0-9_-]{1,40}$/;
  // pure: (query string, storage-like {getItem,setItem,removeItem}) -> { cfg, changed }
  function pick(search, store) {
    var q = null, changed = false;
    try { q = new URLSearchParams(search || '').get('profile'); } catch (e) {}
    try {
      if (q !== null) {
        if (q === '' || q === 'off' || q === 'local') { store.removeItem(KEY); changed = true; }
        else if (OK.test(q)) { store.setItem(KEY, q); changed = true; }
      }
      var p = store.getItem(KEY);
      if (p && OK.test(p)) return { cfg: { url: CLOUD.url, token: CLOUD.token, profile: p }, changed: changed };
    } catch (e) {}
    return { cfg: { url: '', token: '', profile: 'local' }, changed: changed };
  }
  root.RT_CLOUD_PICK = pick;
  if (typeof window === 'undefined') return;
  if (window.RT_CLOUD_OVERRIDE) { window.RT_CLOUD = window.RT_CLOUD_OVERRIDE; return; }
  var r = pick(location.search, window.localStorage);
  window.RT_CLOUD = r.cfg;
  if (r.changed) try { var u = new URL(location.href); u.searchParams.delete('profile'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) {}
})(typeof window !== 'undefined' ? window : globalThis);
