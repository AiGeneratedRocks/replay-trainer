// Cloud store used to link the phone and the MacBook (a free Turso database, one small key/value table).
// Tests can inject window.RT_CLOUD_OVERRIDE before this file loads. An empty token = local-only mode.
window.RT_CLOUD = window.RT_CLOUD_OVERRIDE || {
  url: 'https://replay-trainer-bigboss4life.aws-us-west-2.turso.io',
  token: 'eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTU5MTk4NTAsImlkIjoiMDFhMjIwMGItOTIwMS03ZmJjLTgyNjUtYjdkN2VlNDliMjUxIiwia2lkIjoiVzVITnpKdWhPMklfWUJhR1dxTzJlMDNJdElhRE9SR3JyQzF2ZG5FcWp1MCIsInJpZCI6ImJlZTI4YzNjLTE0MzgtNGRkMC05OTljLTFkYjk1ZjY1N2I3YSJ9.P95w_DzUjKGb8zthG7uzgbQzUppJN0deUaxZMlUdxC6Br2jWpNd2b_POeJPPWzMwwg8IpAJAzuyweSii4gK-Dg',
  profile: 'caleb',
};
